const OPENING_SECONDS = 12;
const MIN_INTERVAL = .50;
const MAX_INTERVAL = 1.65;
const CADENCE_TOLERANCE = .065;

// Rescue a measured, clearly pitched attack vetoed only by the single-band
// broadband-rise gate. Four attacks must bracket an actual missing beat;
// a vacant slot alone never becomes a note.
export function recoverOpeningAttacks(peaks, rejected) {
  const anchors = peaks.filter(p => p.t <= OPENING_SECONDS + 2 * MAX_INTERVAL && p.s >= 1.05 &&
    (p.band <= 1 || p.bands[0] >= 1 || p.bands[1] >= 1));
  const recovered = [];
  for (let i=1;i+2<anchors.length;i++) {
    const [prev,left,right,next] = anchors.slice(i-1,i+3);
    const before = left.t - prev.t, after = next.t - right.t;
    const span = Math.round(after/before);
    if (span < 1 || span > 2 || Math.abs(after-span*before)>CADENCE_TOLERANCE) continue;
    const following = after/span;
    const step = (before+following)/2;
    if (step < MIN_INTERVAL || step > MAX_INTERVAL || Math.abs(before-following) > CADENCE_TOLERANCE ||
        Math.abs(right.t-left.t-2*step) > CADENCE_TOLERANCE*1.5) continue;
    const midpoint = (left.t+right.t)/2;
    if (midpoint > OPENING_SECONDS) continue;
    // Do not replace an accepted detector event, even if its later chart tier skips it.
    if (peaks.some(p=>Math.abs(p.t-midpoint)<.125)) continue;
    const match = rejected.filter(p=>Math.abs(p.t-midpoint)<=CADENCE_TOLERANCE &&
      p.s>=2.15 && p.relativeRise>=.12 && p.absoluteRise>=.0007)
      .sort((a,b)=>b.s-a.s || a.t-b.t)[0];
    if (match) {
      const {relativeRise,absoluteRise,...peak}=match;
      recovered.push(peak);
    }
  }
  return recovered;
}

// Insert only the recovered head after shaping. Re-running the lane arranger
// would otherwise give a one-note fix permission to remap the entire run.
export function addRecoveredOpeningTaps(chart, opening) {
  if (!opening.length) return chart;
  const laneGap = .12, rowGap = chart.difficulty === "hard" ? .126 : .082;
  const added = [];
  for (const peak of opening) {
    const t = Math.round(peak.t*1000)/1000;
    const notes = [...chart.notes,...added];
    if (notes.some(note=>Math.abs(note.t-t)<rowGap-1e-8)) continue;
    const anchor = [0,1,2,1,3][peak.band];
    const previous = notes.reduce((best,n)=>n.t<t && (!best || n.t>best.t) ? n : best, null);
    const next = notes.reduce((best,n)=>n.t>t && (!best || n.t<best.t) ? n : best, null);
    const cost = lane => .30*Math.abs(anchor-lane) + (previous?.lane===lane ? .62 : 0) +
      (next?.lane===lane ? .62 : 0);
    const free = [0,1,2,3].filter(lane=>!notes.some(n=>n.lane===lane &&
      t > n.t-laneGap+1e-8 && t < (n.end??n.t)+laneGap-1e-8)).sort((a,b)=>cost(a)-cost(b)||a-b);
    if (free.length) added.push({t,lane:free[0]});
  }
  return added.length ? {...chart,notes:[...chart.notes,...added].sort((a,b)=>a.t-b.t||a.lane-b.lane)} : chart;
}
