"""Generate self-owned test audio and a tiny playable chart."""
import io
import json
import math
import struct
import wave
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

buf = io.BytesIO()
with wave.open(buf, "wb") as audio:
    audio.setparams((1, 2, 22050, 0, "NONE", "not compressed"))
    audio.writeframes(b"".join(struct.pack("<h", int(math.sin(i * 2 * math.pi * 330 / 22050) * 4500))
                               for i in range(22050 * 5)))

pack = {"format":"pulsefour-map-pack","version":1,"mode":"4k","title":"Android Alpha Fixture","artist":"",
        "audio":{"path":"audio.wav","name":"Fixture.wav","type":"audio/wav"},"artwork":None,
        "charts":{"hard":{"label":"Alpha test","bpm":120,"duration":5,
                           "notes":[{"t":0.55,"lane":1},{"t":1,"lane":3,"end":2.1}]}}}
target = Path(__file__).with_name("Alpha-Import.pfmap")
with ZipFile(target, "w", ZIP_DEFLATED) as file:
    file.writestr("manifest.json", json.dumps(pack))
    file.writestr("audio.wav", buf.getvalue())
