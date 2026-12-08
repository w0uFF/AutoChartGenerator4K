"""Report built-in tracks with at least three seconds of removable outro silence."""

import argparse
import json
import math
from pathlib import Path
import re
import subprocess

ROOT = Path(__file__).resolve().parents[1]
MANIFESTS = ("tracks-starter-673.json", "tracks-dog-campaign.json",
             "tracks-empire-gaming.json", "tracks-campaign-boss.json")
SILENCE = re.compile(r"silence_start: (-?[\d.]+)|silence_end: ([\d.]+)")
OUT_TIME = re.compile(r"^out_time_us=(\d+)$", re.M)


def inspect(track):
    result = subprocess.run(
        ["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", track["audio"],
         "-af", "silencedetect=n=-60dB:d=3", "-progress", "pipe:1", "-f", "null", "-"],
        cwd=ROOT, capture_output=True, text=True, check=True,
    )
    stamps = OUT_TIME.findall(result.stdout)
    events = SILENCE.findall(result.stderr)
    if not stamps or len(events) < 2:
        return None
    duration = int(stamps[-1]) / 1_000_000
    start, end = events[-2][0], events[-1][1]
    if not start or not end or abs(float(end) - duration) > .08:
        return None
    start = float(start)
    charts = json.loads((ROOT / track["chart"]).read_text())
    last = max(max(note["t"], note.get("end", 0) or 0)
               for chart in charts.values() for note in chart["notes"])
    playback_end = math.ceil(max(start + .55, last + 1) * 100) / 100
    if duration - playback_end < 3 or playback_end <= 1:
        return None
    return {"id": track["id"], "terminalSilence": {"from": round(start, 5), "duration": round(duration, 5)},
            "lastNoteOrHoldEnd": last, "recommendedEnd": playback_end}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--track", help="Limit analysis to one official track ID")
    args = parser.parse_args()
    tracks = [track for name in MANIFESTS for track in json.loads((ROOT / "assets" / name).read_text())]
    print(json.dumps([row for track in tracks
                      if (not args.track or track["id"] == args.track) and (row := inspect(track))],
                     ensure_ascii=False, indent=2))
