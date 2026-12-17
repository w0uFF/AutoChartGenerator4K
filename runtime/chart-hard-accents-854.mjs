const LANE_GAP = .12;
const EPS = 1e-8;
const ROW_GAP = .32;
const TRIPLE_GAP = .8;
const LANE_ANCHORS = [0, 1, 2, 1, 3];
const NO_DIRECT_ATTACK = .000501;

function lowerBound(sorted, t, key = x => x) {
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (key(sorted[mid]) < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function addHardAccents(chart, peaks, expert) {
  if (chart?.difficulty !== 'hard' || chart.notes.length < 8) return chart;
  const rows = new Map(), lanes = [[], [], [], []];
  for (const note of chart.notes) {
    if (!rows.has(note.t)) rows.set(note.t, []);
    rows.get(note.t).push(note);
    lanes[note.lane].push(note);
  }
  const eligible = [], chordTimes = [], added = [];
  let i = 0;
  for (const [t, notes] of rows) {
    if (notes.length > 1) chordTimes.push(t);
    while (i < peaks.length && peaks[i].t < t - NO_DIRECT_ATTACK) i++;
    const peak = peaks[i];
    if (!peak || Math.abs(peak.t - t) > NO_DIRECT_ATTACK || peak.sustainContrast !== undefined) continue;
    const bands = peak.bands.map((s, band) => ({s, band})).sort((a,b) => b.s - a.s);
    const [main, second] = bands;
    // Adjacent bands alone are often spill from the same partial.
    const distinct = bands.find(b => Math.abs(b.band - main.band) >= 2 && b.s >= Math.max(2.6, main.s * .26));
    if (peak.s < 6 || !distinct || second.s < Math.max(3, main.s * .38)) continue;
    eligible.push({t, notes, strength: peak.s, main, second, distinct, bands, priority: Math.log1p(peak.s) + .55 * distinct.s / main.s});
  }
  const budget = Math.min(Math.floor(rows.size * .18), expert ? Math.max(0, Math.floor(expert.notes.length * .955) - chart.notes.length) : Infinity);
  let tripleBudget = Math.floor(rows.size * .032);
  const addedChordTimes = [], tripleTimes = [];
  const near = (times, t, gap, excludeSelf = false) => {
    let i = lowerBound(times,t-gap+EPS);
    if (excludeSelf && times[i] === t) i++;
    return times[i] < t+gap-EPS;
  };
  const time = note => note.t;
  const place = (r, remaining, desiredBands) => {
    const picked = [];
    for (const band of desiredBands) {
      const anchor = LANE_ANCHORS[band];
      const free = lanes.map((notes,lane) => ({notes,lane})).filter(({notes,lane}) =>
        !picked.some(note=>note.lane===lane) && (() => {
          const i = lowerBound(notes,r.t,time);
          const previous = notes[i-1], next = notes[i];
          return (!previous || r.t - (previous.end ?? previous.t) >= LANE_GAP-EPS) &&
            (!next || next.t - r.t >= LANE_GAP-EPS);
        })());
      free.sort(({lane:a},{lane:b}) => {
        const cost = lane => .23 * Math.abs(anchor-lane) + (r.notes.length===1 && !picked.length && lane>>1 === r.notes[0].lane>>1 ? 1 : 0);
        return cost(a) - cost(b) || a - b;
      });
      if (!free.length || picked.length >= remaining) break;
      picked.push({t:r.t,lane:free[0].lane});
    }
    return picked;
  };
  for (const r of eligible.sort((a,b)=>b.priority-a.priority || a.t-b.t)) {
    const remaining = budget - added.length;
    if (!remaining) break;
    const width = r.notes.length;
    if (width > 2 || near(addedChordTimes,r.t,ROW_GAP)) continue;
    const otherChord = near(chordTimes,r.t,ROW_GAP,true);
    if (otherChord) continue;
    const third = r.bands.find(b=>b!==r.main && b!==r.distinct && b.s>=Math.max(3.2,r.main.s*.32));
    const triple = tripleBudget > 0 && remaining >= 3-width && r.strength >= 11 && third && !near(tripleTimes,r.t,TRIPLE_GAP);
    const desired = triple ? (width === 1 ? [r.distinct.band,third.band] : [third.band])
      : width === 1 ? [r.distinct.band] : [];
    const picked = place(r,remaining,desired);
    if (!picked.length) continue;
    if (width + picked.length === 3) { tripleBudget--; tripleTimes.splice(lowerBound(tripleTimes,r.t),0,r.t); }
    for (const note of picked) lanes[note.lane].splice(lowerBound(lanes[note.lane],note.t,time),0,note);
    added.push(...picked);
    addedChordTimes.splice(lowerBound(addedChordTimes,r.t),0,r.t);
  }
  return added.length ? {...chart,notes:[...chart.notes,...added].sort((a,b)=>a.t-b.t || a.lane-b.lane)} : chart;
}
