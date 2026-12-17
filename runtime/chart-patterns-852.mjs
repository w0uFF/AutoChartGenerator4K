const LANE_GAP = .12;
const EPS = 1e-8;
const ranges = {
  easy: [.40, .68],
  normal: [.22, .45],
  hard: [.125, .32],
  expert: [.082, .28],
};
const rolls = [[0, 1, 2, 3], [3, 2, 1, 0]];
const trills = [[1, 2, 1, 2], [2, 1, 2, 1], [0, 3, 0, 3], [3, 0, 3, 0]];

function motif(rows, i, range, difficulty) {
  const part = rows.slice(i, i + 4);
  if (part.length !== 4 || part.some(row => row.first !== row.last || row.band === undefined)) return null;
  const step = (part[3].t - part[0].t) / 3;
  if (step < range[0] - .001 || step > range[1] ||
      part.slice(1).some((row, j) => Math.abs(row.t - part[j].t - step) > Math.min(.031, .16 * step))) return null;

  const bands = part.map(row => row.band);
  const alternating = bands[0] === bands[2] && bands[1] === bands[3] && bands[0] !== bands[1];
  if (alternating) return difficulty === "easy" ? trills.slice(0, 2) : trills;
  const repeated = bands.some(band => bands.filter(value => value === band).length >= 3);
  const distinct = new Set(bands).size;
  const rising = distinct >= 3 && bands.every((band, j) => !j || band >= bands[j - 1]);
  const falling = distinct >= 3 && bands.every((band, j) => !j || band <= bands[j - 1]);
  const accentBoundary = !rows[i - 1] || !rows[i + 4] ||
    part[0].t - rows[i - 1].t > step * 1.55 || rows[i + 4].t - part[3].t > step * 1.55;
  if (difficulty === "easy") return accentBoundary && repeated ? trills.slice(0, 2) : null;
  if (difficulty === "normal") return accentBoundary && repeated ? trills : null;
  return rising || falling ? [rolls[Number(falling)]] : repeated && accentBoundary ? rolls : null;
}

function safePattern(notes, from, to, pattern) {
  const firstTime = notes[from].t, lastTime = notes[to].t;
  const recent = [-Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = from - 1; k >= 0 && firstTime - notes[k].t < LANE_GAP - EPS; k--) {
    recent[notes[k].lane] = Math.max(recent[notes[k].lane], notes[k].t);
  }
  for (let k = from; k <= to; k++) {
    const lane = pattern[k - from];
    if (notes[k].t - recent[lane] < LANE_GAP - EPS) return false;
    recent[lane] = notes[k].t;
  }
  for (let k = to + 1; k < notes.length && notes[k].t - lastTime < LANE_GAP - EPS; k++) {
    if (notes[k].t - recent[notes[k].lane] < LANE_GAP - EPS) return false;
  }
  return true;
}

export function phraseChart(chart, peaks) {
  const range = ranges[chart.difficulty];
  if (!range || chart.notes.length < 4) return chart;
  const rows = [], holds = [], notes = chart.notes;
  for (let n = 0, p = 0; n < notes.length; n++) {
    const note = notes[n], {t} = note;
    if (Number.isFinite(note.end) && note.end > t) holds.push(note);
    if (rows.at(-1)?.t === t) {
      rows.at(-1).last = n;
      continue;
    }
    while (p < peaks.length && peaks[p].t < t - .000501) p++;
    const peak = peaks[p];
    const band = peak && Math.abs(peak.t - t) <= .000501 && Number.isInteger(peak.band) ? peak.band : undefined;
    rows.push({t, first:n, last:n, band});
  }

  const repeatedPatterns = new Map();
  let output, holdIndex = 0, lastHoldEnd = -Infinity;
  for (let i = 0; i + 3 < rows.length; i++) {
    const patterns = motif(rows, i, range, chart.difficulty);
    if (!patterns) continue;
    const start = rows[i].t - LANE_GAP, end = rows[i + 3].t + LANE_GAP;
    while (holdIndex < holds.length && holds[holdIndex].t <= start) {
      lastHoldEnd = Math.max(lastHoldEnd, holds[holdIndex++].end);
    }
    if (lastHoldEnd >= start || holds[holdIndex]?.t <= end) continue;

    const from = rows[i].first, to = rows[i + 3].last, current = output ?? notes;
    // A repeating audible sequence should feel familiar. Reuse its first
    // fingering when it still fits the neighbouring notes and holds.
    const part = rows.slice(i, i + 4);
    const signature = part.map(row=>row.band).join(":") + "@" + Math.round((part[3].t - part[0].t) / .12);
    const remembered = repeatedPatterns.get(signature);
    const reuse = remembered && patterns.includes(remembered) && safePattern(current, from, to, remembered);
    let best, cost = Infinity;
    for (const pattern of reuse ? [remembered] : patterns) {
      if (!safePattern(current, from, to, pattern)) continue;
      const change = pattern.reduce((sum, lane, j) => {
        const original = current[from + j].lane;
        return sum + (lane === original ? 0 : 1 + .2 * Math.abs(lane - original));
      }, 0);
      if (change < cost) { cost = change; best = pattern; }
    }
    if (!best) continue;
    if (!remembered) repeatedPatterns.set(signature, best);
    if (cost) {
      output ??= notes.slice();
      for (let j = 0; j < best.length; j++) if (notes[from + j].lane !== best[j]) output[from + j] = {...notes[from + j], lane:best[j]};
    }
    i += 4; // One untouched transition row between phrases.
  }
  return output ? {...chart, notes:output} : chart;
}

export function phraseCharts(charts, peaks) {
  return Object.fromEntries(Object.entries(charts).map(([id, chart]) => [id, phraseChart(chart, peaks)]));
}
