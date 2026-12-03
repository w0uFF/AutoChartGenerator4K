var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/chart-exp2.js
var chart_exp2_exports = {};
__export(chart_exp2_exports, {
  DIFFICULTIES: () => DIFFICULTIES,
  VERSION: () => VERSION,
  allCharts: () => allCharts,
  analyze: () => analyze,
  makeChart: () => makeChart
});

// src/onsets-exp2.js
var BAND_EDGES = [45, 170, 600, 2400, 6200, 11e3];
var BAND_COUNT = BAND_EDGES.length - 1;
function fftPlan(n) {
  const rev = new Uint16Array(n);
  for (let i = 1; i < n; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1) * (n >> 1);
  const sin = Float64Array.from({ length: n / 2 }, (_, k) => Math.sin(-2 * Math.PI * k / n));
  const cos = Float64Array.from({ length: n / 2 }, (_, k) => Math.cos(-2 * Math.PI * k / n));
  return (re, im) => {
    for (let i = 0; i < n; i++) if (i < rev[i]) {
      const t = re[i];
      re[i] = re[rev[i]];
      re[rev[i]] = t;
    }
    for (let len = 2; len <= n; len *= 2) {
      const half = len / 2, step = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, c = cos[j * step], s = sin[j * step];
        const r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c;
        re[b] = re[a] - r;
        im[b] = im[a] - m;
        re[a] += r;
        im[a] += m;
      }
    }
  };
}
function spectralFlux(pcm, rate, hop, n, frames) {
  const re = new Float64Array(n), im = new Float64Array(n), fft = fftPlan(n);
  const win = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  const lag = Math.max(1, Math.round(0.01 * rate / hop));
  const history = Array.from({ length: lag }, () => new Float64Array(n / 2));
  const now = new Float64Array(n / 2);
  const out = Array.from({ length: BAND_COUNT }, () => new Float32Array(frames));
  const band = new Int8Array(n / 2).fill(-1), size = new Float64Array(BAND_COUNT);
  for (let k = 1; k < n / 2; k++) {
    const b = BAND_EDGES.findIndex((edge) => edge > k * rate / n) - 1;
    if (b >= 0) {
      band[k] = b;
      size[b]++;
    }
  }
  for (let f = 0; f < frames; f++) {
    const start = f * hop - n / 2;
    for (let i = 0; i < n; i++) re[i] = (pcm[start + i] || 0) * win[i];
    im.fill(0);
    fft(re, im);
    const prev = history[f % lag];
    for (let k = 0; k < now.length; k++) now[k] = Math.log1p(40 * Math.sqrt(re[k] * re[k] + im[k] * im[k]) / n);
    for (let k = 1; k < now.length; k++) {
      const b = band[k];
      if (b < 0) continue;
      const base = Math.max(prev[k], prev[k - 1], prev[k + 1] || 0);
      if (now[k] > base) out[b][f] += (now[k] - base) / Math.sqrt(size[b]);
    }
    prev.set(now);
  }
  return out;
}
function envelope(pcm, hop, frames) {
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = 0; i < hop; i++) {
      const v = pcm[f * hop + i] || 0;
      sum += v * v;
    }
    out[f] = Math.sqrt(sum / hop);
  }
  return out;
}
function quantile(values, q) {
  const step = Math.max(1, Math.floor(values.length / 3e4)), copy = [];
  for (let i = 0; i < values.length; i += step) copy.push(values[i]);
  copy.sort((a, b) => a - b);
  return copy[Math.floor((copy.length - 1) * q)] || 0;
}
function salience(signal, dt) {
  const prefix = new Float64Array(signal.length + 1);
  for (let i = 0; i < signal.length; i++) prefix[i + 1] = prefix[i] + signal[i];
  const floor = Math.max(14e-4, quantile(signal, 0.98) * 0.075);
  const window4 = Math.round(0.18 / dt);
  return Float32Array.from(signal, (x, i) => {
    const a = Math.max(0, i - window4), b = Math.min(signal.length, i + window4 + 1);
    const local = (prefix[b] - prefix[a] - x) / Math.max(1, b - a - 1);
    return Math.max(0, x - Math.max(floor, 1.65 * local)) / (floor + 0.8 * local);
  });
}
function refine(f, rms, dt, window4) {
  const lo = Math.max(0, f - Math.round(window4[0] / dt)), hi = Math.min(rms.length - 1, f + Math.round(window4[1] / dt));
  let best = f, rise = 0;
  for (let i = lo; i <= hi; i++) {
    const v = rms[i] - (rms[i - 1] || 0);
    const score = v * Math.exp(-0.5 * ((i - f) * dt / 0.019) ** 2);
    if (score > rise) {
      rise = score;
      best = i;
    }
  }
  if (rise < (rms[best] || 0) * 0.075) return f * dt;
  const before = rms[best - 1] || 0;
  return Math.max(0, (best + (before < rms[best] * 0.18 ? 0.45 : 0)) * dt);
}
function detectOnsets(pcm, rate) {
  if (!Number.isFinite(rate) || rate < 8e3 || !pcm?.length) throw Error("Invalid PCM or sample rate");
  const hop = Math.round(rate * 4e-3), dt = hop / rate, frames = Math.ceil(pcm.length / hop);
  const small = rate < 35e3 ? 512 : 1024, rms = envelope(pcm, hop, frames);
  const fast = spectralFlux(pcm, rate, hop, small, frames);
  const slow = spectralFlux(pcm, rate, hop, small * 4, frames);
  const normalized = fast.map((x, b) => {
    const weight = b === 0 ? 0.8 : b === 1 ? 0.45 : 0.16;
    return salience(Float32Array.from(x, (y, i) => y * (1 - weight) + slow[b][i] * weight), dt);
  });
  const activation = Float32Array.from(rms, (_, i) => {
    const values = normalized.map((x) => x[i]).sort((a, b) => b - a);
    return values[0] + 0.42 * values[1] + 0.16 * values[2];
  });
  const radius = Math.max(2, Math.round(0.016 / dt));
  const raw = [];
  for (let i = 0; i < frames; i++) {
    const s = activation[i];
    if (s < 0.55) continue;
    let peak = true;
    for (let j = Math.max(0, i - radius); j <= Math.min(frames - 1, i + radius); j++) {
      if (activation[j] > s || j < i && activation[j] === s) {
        peak = false;
        break;
      }
    }
    if (!peak) continue;
    const bands = normalized.map((x) => x[i]);
    const band = bands.indexOf(Math.max(...bands));
    const t = refine(i, rms, dt, band === 0 ? [0.024, 0.038] : [0.022, 0.027]);
    raw.push({ t, s, band, bands });
  }
  const peaks = [];
  for (const p of raw.sort((a, b) => a.t - b.t || b.s - a.s)) {
    const last = peaks.at(-1);
    if (!last || p.t - last.t >= 0.028) peaks.push(p);
    else {
      const bands = p.bands.map((x, i) => Math.max(x, last.bands[i]));
      const winner = p.s > last.s ? p : last;
      peaks[peaks.length - 1] = { ...winner, bands };
    }
  }
  return { peaks, activation, dt, duration: pcm.length / rate };
}

// src/chart-exp2.js
var VERSION = "pulse-four-transient-2";
var DIFFICULTIES = {
  easy: { gap: 0.402, min: 2.6, grid: 1, anchor: 1.05, chord: 0 },
  normal: { gap: 0.22, min: 1.55, grid: 2, anchor: 0.65, chord: 0 },
  hard: { gap: 0.126, min: 1.03, grid: 2, anchor: 0.42, chord: 0.7 },
  expert: { gap: 0.082, min: 0.62, grid: 4, anchor: 0.26, chord: 0.56 }
};
var round = (x) => Math.round(x * 1e3) / 1e3;
var wrap = (x, n) => (x % n + n) % n;
var distance = (t, p, phase) => Math.abs(wrap(t - phase + p / 2, p) - p / 2);
function estimate(activation, peaks, dt, lo, hi) {
  let best = { period: 0.5, phase: 0, confidence: 0 }, bestScore = 0;
  if (peaks.length < 5) return best;
  const scores = [];
  for (let lag = Math.round(0.27 / dt); lag <= Math.round(1.02 / dt); lag++) {
    let corr = 0, norm = 0;
    for (let i = lo + lag; i < hi; i += 2) {
      const a2 = Math.min(7, activation[i]), b2 = Math.min(7, activation[i - lag]);
      corr += a2 * b2;
      norm += a2 * a2 + b2 * b2;
    }
    const confidence = 2 * corr / (norm || 1);
    scores[lag] = confidence;
    const score = confidence * (1 - 0.3 * Math.abs(Math.log2(lag * dt / 0.5)));
    if (score > bestScore) {
      bestScore = score;
      best = { period: lag * dt, phase: 0, confidence, lag };
    }
  }
  if (!best.lag) return best;
  const l = best.lag, a = scores[l - 1], b = scores[l], c = scores[l + 1];
  if (Number.isFinite(a) && Number.isFinite(c) && a - 2 * b + c < 0) {
    best.period += dt * Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / (a - 2 * b + c)));
  }
  if (best.confidence < 0.15) return best;
  let phaseScore = -1;
  for (let phase = 0; phase < best.period; phase += dt * 2) {
    let vote = 0;
    for (const e of peaks) {
      const d = distance(e.t, best.period, phase);
      vote += Math.exp(-0.5 * (d / 0.033) ** 2) * Math.log1p(e.s) * (e.band < 2 ? 1.25 : 1);
    }
    if (vote > phaseScore) {
      phaseScore = vote;
      best.phase = phase;
    }
  }
  return best;
}
function analyze(pcm, rate) {
  const { peaks, activation, dt, duration } = detectOnsets(pcm, rate);
  const sections = [];
  const step = 8, span = 6;
  let first = 0, last = 0;
  for (let t = 0; t < duration; t += step) {
    const from = Math.max(0, t + step / 2 - span), to = Math.min(duration, t + step / 2 + span);
    while (first < peaks.length && peaks[first].t < from) first++;
    last = Math.max(last, first);
    while (last < peaks.length && peaks[last].t < to) last++;
    const fit = estimate(activation, peaks.slice(first, last), dt, Math.floor(from / dt), Math.min(activation.length, Math.ceil(to / dt)));
    sections.push({ t, ...fit });
  }
  const trusted = sections.filter((x) => x.confidence >= 0.15).sort((a, b) => a.period - b.period);
  const ref = trusted[Math.floor(trusted.length / 2)] || { period: 0.5, phase: 0, confidence: 0 };
  return { duration, bpm: Math.round(600 / ref.period) / 10, period: ref.period, phase: ref.phase, confidence: ref.confidence, peaks, sections };
}
function select(analysis, cfg, inherited) {
  const fixed = new Set(inherited);
  let k = 0;
  const candidates = [];
  for (const p of analysis.peaks) {
    if (fixed.has(p) || p.t < 0 || p.t >= analysis.duration - 0.035 || p.s < cfg.min) continue;
    while (k < inherited.length && inherited[k].t < p.t) k++;
    if (k && p.t - inherited[k - 1].t < cfg.gap || k < inherited.length && inherited[k].t - p.t < cfg.gap) continue;
    const fit = analysis.sections[Math.floor(p.t / 8)];
    const d = fit && distance(p.t, fit.period / cfg.grid, fit.phase);
    const grid = fit?.confidence >= 0.15 ? Math.min(1, fit.confidence * 2) * Math.exp(-0.5 * (d / 0.027) ** 2) : 0;
    const merit = Math.log1p(p.s) - Math.log1p(cfg.min) + 0.08 + cfg.anchor * grid;
    candidates.push({ p, merit });
  }
  const scores = new Float64Array(candidates.length + 1), prev = new Int32Array(candidates.length);
  const take = new Uint8Array(candidates.length);
  let j = 0;
  for (let i = 0; i < candidates.length; i++) {
    while (j < i && candidates[i].p.t - candidates[j].p.t >= cfg.gap) j++;
    const pick = scores[j] + candidates[i].merit;
    prev[i] = j;
    scores[i + 1] = Math.max(scores[i], pick);
    take[i] = Number(pick > scores[i] + 1e-10);
  }
  const result = [...inherited];
  for (let i = candidates.length - 1; i >= 0; ) {
    if (take[i]) {
      result.push(candidates[i].p);
      i = prev[i] - 1;
    } else i--;
  }
  return result.sort((a, b) => a.t - b.t);
}
function arrange(selected, cfg) {
  const anchors = [0, 1, 2, 1, 3];
  const used = [-Infinity, -Infinity, -Infinity, -Infinity];
  let last = -1, prev = -1, lastChord = -Infinity;
  const notes = [];
  for (const p of selected) {
    const t = round(p.t), anchor = anchors[p.band], lastHand = last >> 1;
    const delta = t - Math.max(...used);
    const scores = used.map((u, lane2) => {
      if (t - u < 0.112) return -Infinity;
      let s = (lane2 === anchor ? 0.75 : 0) + Math.min(0.6, (t - u) * 0.4);
      if (delta < 0.27 && lane2 >> 1 !== lastHand) s += 1.35;
      if (lane2 === last) s -= 1.1;
      if (lane2 === prev && delta < 0.25) s -= 0.28;
      if (last >= 0 && Math.abs(lane2 - last) === 1) s += 0.13;
      return s;
    });
    const lane = scores.indexOf(Math.max(...scores));
    if (!Number.isFinite(scores[lane])) throw Error("Cannot assign safe lane");
    used[lane] = t;
    notes.push({ t, lane });
    prev = last;
    last = lane;
    let secondary = -1;
    for (let b = 0; b < p.bands.length; b++) {
      if (Math.abs(b - p.band) < 2) continue;
      if (secondary < 0 || p.bands[b] > p.bands[secondary]) secondary = b;
    }
    if (cfg.chord && secondary >= 0 && p.s >= 5 && t - lastChord >= 0.52 && delta >= 0.145 && p.bands[secondary] >= Math.max(2.2, cfg.chord * p.bands[p.band])) {
      const lane2 = lane >> 1 ? anchors[secondary] & 1 : 2 + (anchors[secondary] & 1);
      if (t - used[lane2] >= 0.17) {
        notes.push({ t, lane: lane2 });
        used[lane2] = t;
        lastChord = t;
      }
    }
  }
  return notes;
}
function allCharts(analysis) {
  const results = {};
  let selected = [];
  for (const [difficulty, cfg] of Object.entries(DIFFICULTIES)) {
    selected = select(analysis, cfg, selected);
    results[difficulty] = {
      version: VERSION,
      difficulty,
      duration: round(analysis.duration),
      bpm: analysis.bpm,
      confidence: round(analysis.confidence),
      notes: arrange(selected, cfg)
    };
  }
  return results;
}
function makeChart(analysis, difficulty) {
  if (!Object.hasOwn(DIFFICULTIES, difficulty)) throw Error("Unknown difficulty");
  return allCharts(analysis)[difficulty];
}

// src/chart-exp3.js
var chart_exp3_exports = {};
__export(chart_exp3_exports, {
  DIFFICULTIES: () => DIFFICULTIES2,
  VERSION: () => VERSION2,
  allCharts: () => allCharts2,
  analyze: () => analyze2,
  makeChart: () => makeChart2
});

// src/onsets.js
var BAND_EDGES2 = [45, 170, 600, 2400, 6200, 11e3];
var BAND_COUNT2 = BAND_EDGES2.length - 1;
function fftPlan2(n) {
  const rev = new Uint16Array(n);
  for (let i = 1; i < n; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1) * (n >> 1);
  const sin = Float64Array.from({ length: n / 2 }, (_, k) => Math.sin(-2 * Math.PI * k / n));
  const cos = Float64Array.from({ length: n / 2 }, (_, k) => Math.cos(-2 * Math.PI * k / n));
  return (re, im) => {
    for (let i = 0; i < n; i++) if (i < rev[i]) {
      const t = re[i];
      re[i] = re[rev[i]];
      re[rev[i]] = t;
    }
    for (let len = 2; len <= n; len *= 2) {
      const half = len / 2, step = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, c = cos[j * step], s = sin[j * step];
        const r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c;
        re[b] = re[a] - r;
        im[b] = im[a] - m;
        re[a] += r;
        im[a] += m;
      }
    }
  };
}
function spectralFlux2(pcm, rate, hop, n, frames) {
  const re = new Float64Array(n), im = new Float64Array(n), fft = fftPlan2(n);
  const win = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  const lag = Math.max(1, Math.round(0.01 * rate / hop));
  const history = Array.from({ length: lag }, () => new Float64Array(n / 2));
  const now = new Float64Array(n / 2);
  const out = Array.from({ length: BAND_COUNT2 }, () => new Float32Array(frames));
  const band = new Int8Array(n / 2).fill(-1), size = new Float64Array(BAND_COUNT2);
  for (let k = 1; k < n / 2; k++) {
    const b = BAND_EDGES2.findIndex((edge) => edge > k * rate / n) - 1;
    if (b >= 0) {
      band[k] = b;
      size[b]++;
    }
  }
  for (let f = 0; f < frames; f++) {
    const start = f * hop - n / 2;
    for (let i = 0; i < n; i++) re[i] = (pcm[start + i] || 0) * win[i];
    im.fill(0);
    fft(re, im);
    const prev = history[f % lag];
    for (let k = 0; k < now.length; k++) now[k] = Math.log1p(40 * Math.sqrt(re[k] * re[k] + im[k] * im[k]) / n);
    for (let k = 1; k < now.length; k++) {
      const b = band[k];
      if (b < 0) continue;
      const base = Math.max(prev[k], prev[k - 1], prev[k + 1] || 0);
      if (now[k] > base) out[b][f] += (now[k] - base) / Math.sqrt(size[b]);
    }
    prev.set(now);
  }
  return out;
}
function envelope2(pcm, hop, frames, high = false) {
  const out = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let i = 0; i < hop; i++) {
      const index = f * hop + i;
      const x = pcm[index] || 0;
      const v = high ? x - (pcm[index - 1] || 0) : x;
      sum += v * v;
    }
    out[f] = Math.sqrt(sum / hop);
  }
  return out;
}
function quantile2(values, q) {
  const step = Math.max(1, Math.floor(values.length / 3e4)), copy = [];
  for (let i = 0; i < values.length; i += step) copy.push(values[i]);
  copy.sort((a, b) => a - b);
  return copy[Math.floor((copy.length - 1) * q)] || 0;
}
function salience2(signal, dt) {
  const prefix = new Float64Array(signal.length + 1);
  for (let i = 0; i < signal.length; i++) prefix[i + 1] = prefix[i] + signal[i];
  const floor = Math.max(14e-4, quantile2(signal, 0.98) * 0.075);
  const window4 = Math.round(0.18 / dt);
  return Float32Array.from(signal, (x, i) => {
    const a = Math.max(0, i - window4), b = Math.min(signal.length, i + window4 + 1);
    const local = (prefix[b] - prefix[a] - x) / Math.max(1, b - a - 1);
    return Math.max(0, x - Math.max(floor, 1.65 * local)) / (floor + 0.8 * local);
  });
}
function refine2(f, rms, dt, window4) {
  const lo = Math.max(0, f - Math.round(window4[0] / dt)), hi = Math.min(rms.length - 1, f + Math.round(window4[1] / dt));
  let best = f, rise = 0;
  for (let i = lo; i <= hi; i++) {
    const v = rms[i] - (rms[i - 1] || 0);
    const score = v * Math.exp(-0.5 * ((i - f) * dt / 0.019) ** 2);
    if (score > rise) {
      rise = score;
      best = i;
    }
  }
  if (rise < (rms[best] || 0) * 0.075) return f * dt;
  const before = rms[best - 1] || 0;
  return Math.max(0, (best + (before < rms[best] * 0.18 ? 0.45 : 0)) * dt);
}
function detectOnsets2(pcm, rate) {
  if (!Number.isFinite(rate) || rate < 8e3 || !pcm?.length) throw Error("Invalid PCM or sample rate");
  const hop = Math.round(rate * 4e-3), dt = hop / rate, frames = Math.ceil(pcm.length / hop);
  const small = rate < 35e3 ? 512 : 1024, rms = envelope2(pcm, hop, frames);
  const highRms = envelope2(pcm, hop, frames, true);
  const fast = spectralFlux2(pcm, rate, hop, small, frames);
  const slow = spectralFlux2(pcm, rate, hop, small * 4, frames);
  const normalized = fast.map((x, b) => {
    const weight = b === 0 ? 0.8 : b === 1 ? 0.45 : 0.16;
    return salience2(Float32Array.from(x, (y, i) => y * (1 - weight) + slow[b][i] * weight), dt);
  });
  const activation = Float32Array.from(rms, (_, i) => {
    const values = normalized.map((x) => x[i]).sort((a, b) => b - a);
    return values[0] + 0.42 * values[1] + 0.16 * values[2];
  });
  const radius = Math.max(2, Math.round(0.016 / dt));
  const raw = [];
  for (let i = 0; i < frames; i++) {
    const s = activation[i];
    if (s < 0.55) continue;
    let peak = true;
    for (let j = Math.max(0, i - radius); j <= Math.min(frames - 1, i + radius); j++) {
      if (activation[j] > s || j < i && activation[j] === s) {
        peak = false;
        break;
      }
    }
    if (!peak) continue;
    const bands = normalized.map((x) => x[i]);
    const band = bands.indexOf(Math.max(...bands));
    const support2 = bands.filter((x) => x >= 0.45).length;
    if (band <= 1 && support2 < 2 && s < 4.5) {
      const window4 = Math.max(1, Math.round(0.02 / dt));
      const a = rms[Math.max(0, i - window4)], b = rms[Math.min(frames - 1, i + window4)];
      if (b - a < Math.max(15e-4, a * 0.1)) continue;
    }
    const t = band >= 3 ? refine2(i, highRms, dt, [0.016, 0.018]) : refine2(i, rms, dt, band === 0 ? [0.024, 0.038] : [0.022, 0.027]);
    raw.push({ t, s, band, bands });
  }
  const peaks = [];
  for (const p of raw.sort((a, b) => a.t - b.t || b.s - a.s)) {
    const last = peaks.at(-1);
    if (!last || p.t - last.t >= 0.028) peaks.push(p);
    else {
      const bands = p.bands.map((x, i) => Math.max(x, last.bands[i]));
      const winner = p.s > last.s ? p : last;
      peaks[peaks.length - 1] = { ...winner, bands };
    }
  }
  return { peaks, activation, dt, duration: pcm.length / rate };
}

// src/chart-exp3.js
var VERSION2 = "pulse-four-transient-3";
var DIFFICULTIES2 = {
  easy: { gap: 0.402, min: 2.6, grid: 1, anchor: 1.05, chord: 0 },
  normal: { gap: 0.22, min: 1.55, grid: 2, anchor: 0.65, chord: 0 },
  hard: { gap: 0.126, min: 1.03, grid: 2, anchor: 0.42, chord: 0.7 },
  expert: { gap: 0.082, min: 0.62, grid: 4, anchor: 0.26, chord: 0.56 }
};
var round2 = (x) => Math.round(x * 1e3) / 1e3;
var wrap2 = (x, n) => (x % n + n) % n;
var distance2 = (t, p, phase) => Math.abs(wrap2(t - phase + p / 2, p) - p / 2);
function estimate2(activation, peaks, dt, lo, hi) {
  let best = { period: 0.5, phase: 0, confidence: 0 }, bestScore = 0;
  if (peaks.length < 5) return best;
  const scores = [];
  for (let lag = Math.round(0.27 / dt); lag <= Math.round(1.02 / dt); lag++) {
    let corr = 0, norm = 0;
    for (let i = lo + lag; i < hi; i += 2) {
      const a2 = Math.min(7, activation[i]), b2 = Math.min(7, activation[i - lag]);
      corr += a2 * b2;
      norm += a2 * a2 + b2 * b2;
    }
    const confidence = 2 * corr / (norm || 1);
    scores[lag] = confidence;
    const score = confidence * (1 - 0.3 * Math.abs(Math.log2(lag * dt / 0.5)));
    if (score > bestScore) {
      bestScore = score;
      best = { period: lag * dt, phase: 0, confidence, lag };
    }
  }
  if (!best.lag) return best;
  const l = best.lag, a = scores[l - 1], b = scores[l], c = scores[l + 1];
  if (Number.isFinite(a) && Number.isFinite(c) && a - 2 * b + c < 0) {
    best.period += dt * Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / (a - 2 * b + c)));
  }
  if (best.confidence < 0.15) return best;
  let phaseScore = -1;
  for (let phase = 0; phase < best.period; phase += dt * 2) {
    let vote = 0;
    for (const e of peaks) {
      const d = distance2(e.t, best.period, phase);
      vote += Math.exp(-0.5 * (d / 0.033) ** 2) * Math.log1p(e.s) * (e.band < 2 ? 1.25 : 1);
    }
    if (vote > phaseScore) {
      phaseScore = vote;
      best.phase = phase;
    }
  }
  return best;
}
function analyze2(pcm, rate) {
  const { peaks, activation, dt, duration } = detectOnsets2(pcm, rate);
  const sections = [];
  const step = 8, span = 6;
  let first = 0, last = 0;
  for (let t = 0; t < duration; t += step) {
    const from = Math.max(0, t + step / 2 - span), to = Math.min(duration, t + step / 2 + span);
    while (first < peaks.length && peaks[first].t < from) first++;
    last = Math.max(last, first);
    while (last < peaks.length && peaks[last].t < to) last++;
    const fit = estimate2(activation, peaks.slice(first, last), dt, Math.floor(from / dt), Math.min(activation.length, Math.ceil(to / dt)));
    sections.push({ t, ...fit });
  }
  const trusted = sections.filter((x) => x.confidence >= 0.15).sort((a, b) => a.period - b.period);
  const ref = trusted[Math.floor(trusted.length / 2)] || { period: 0.5, phase: 0, confidence: 0 };
  return { duration, bpm: Math.round(600 / ref.period) / 10, period: ref.period, phase: ref.phase, confidence: ref.confidence, peaks, sections };
}
function select2(analysis, cfg, inherited) {
  const fixed = new Set(inherited);
  let k = 0;
  const candidates = [];
  for (const p of analysis.peaks) {
    if (fixed.has(p) || p.t < 0 || p.t >= analysis.duration - 0.035 || p.s < cfg.min) continue;
    while (k < inherited.length && inherited[k].t < p.t) k++;
    if (k && p.t - inherited[k - 1].t < cfg.gap || k < inherited.length && inherited[k].t - p.t < cfg.gap) continue;
    const fit = analysis.sections[Math.floor(p.t / 8)];
    const d = fit && distance2(p.t, fit.period / cfg.grid, fit.phase);
    const grid = fit?.confidence >= 0.15 ? Math.min(1, fit.confidence * 2) * Math.exp(-0.5 * (d / 0.027) ** 2) : 0;
    const merit = Math.log1p(p.s) - Math.log1p(cfg.min) + 0.08 + cfg.anchor * grid;
    candidates.push({ p, merit });
  }
  const scores = new Float64Array(candidates.length + 1), prev = new Int32Array(candidates.length);
  const take = new Uint8Array(candidates.length);
  let j = 0;
  for (let i = 0; i < candidates.length; i++) {
    while (j < i && candidates[i].p.t - candidates[j].p.t >= cfg.gap) j++;
    const pick = scores[j] + candidates[i].merit;
    prev[i] = j;
    scores[i + 1] = Math.max(scores[i], pick);
    take[i] = Number(pick > scores[i] + 1e-10);
  }
  const result = [...inherited];
  for (let i = candidates.length - 1; i >= 0; ) {
    if (take[i]) {
      result.push(candidates[i].p);
      i = prev[i] - 1;
    } else i--;
  }
  return result.sort((a, b) => a.t - b.t);
}
function arrange2(selected, cfg) {
  const anchors = [0, 1, 2, 1, 3];
  const used = [-Infinity, -Infinity, -Infinity, -Infinity];
  let last = -1, prev = -1, lastChord = -Infinity;
  const notes = [];
  for (const p of selected) {
    const t = round2(p.t), anchor = anchors[p.band], lastHand = last >> 1;
    const delta = t - Math.max(...used);
    const scores = used.map((u, lane2) => {
      if (t - u < 0.12 - 1e-10) return -Infinity;
      let s = (lane2 === anchor ? 0.75 : 0) + Math.min(0.6, (t - u) * 0.4);
      if (delta < 0.27 && lane2 >> 1 !== lastHand) s += 1.35;
      if (lane2 === last) s -= 1.1;
      if (lane2 === prev && delta < 0.25) s -= 0.28;
      if (last >= 0 && Math.abs(lane2 - last) === 1) s += 0.13;
      return s;
    });
    const lane = scores.indexOf(Math.max(...scores));
    if (!Number.isFinite(scores[lane])) throw Error("Cannot assign safe lane");
    used[lane] = t;
    notes.push({ t, lane });
    prev = last;
    last = lane;
    let secondary = -1;
    for (let b = 0; b < p.bands.length; b++) {
      if (Math.abs(b - p.band) < 2) continue;
      if (secondary < 0 || p.bands[b] > p.bands[secondary]) secondary = b;
    }
    if (cfg.chord && secondary >= 0 && p.s >= 5 && t - lastChord >= 0.52 && delta >= 0.145 && p.bands[secondary] >= Math.max(2.2, cfg.chord * p.bands[p.band])) {
      const lane2 = lane >> 1 ? anchors[secondary] & 1 : 2 + (anchors[secondary] & 1);
      if (t - used[lane2] >= 0.17) {
        notes.push({ t, lane: lane2 });
        used[lane2] = t;
        lastChord = t;
      }
    }
  }
  return notes;
}
function thinEasy(easy, normal) {
  const maxRows = Math.max(1, Math.floor(normal.length * 0.72));
  if (easy.length <= maxRows) return easy;
  const kept = [...easy];
  while (kept.length > maxRows) {
    let index = 0, least = Infinity;
    for (let i = 0; i < kept.length; i++) {
      const row = kept[i];
      const left = row.t - (kept[i - 1]?.t ?? row.t - 1.2);
      const right = (kept[i + 1]?.t ?? row.t + 1.2) - row.t;
      const crowding = Math.min(1.35, (left + right) * 0.5);
      const merit = 0.35 * Math.log1p(row.s) + 2.4 * crowding;
      if (merit < least) {
        index = i;
        least = merit;
      }
    }
    kept.splice(index, 1);
  }
  return kept;
}
function allCharts2(analysis) {
  const results = {}, selection = {};
  let selected = [];
  for (const [difficulty, cfg] of Object.entries(DIFFICULTIES2)) {
    selected = select2(analysis, cfg, selected);
    selection[difficulty] = selected;
  }
  selection.easy = thinEasy(selection.easy, selection.normal);
  for (const [difficulty, cfg] of Object.entries(DIFFICULTIES2)) {
    results[difficulty] = {
      version: VERSION2,
      difficulty,
      duration: round2(analysis.duration),
      bpm: analysis.bpm,
      confidence: round2(analysis.confidence),
      notes: arrange2(selection[difficulty], cfg)
    };
  }
  return results;
}
function makeChart2(analysis, difficulty) {
  if (!Object.hasOwn(DIFFICULTIES2, difficulty)) throw Error("Unknown difficulty");
  return allCharts2(analysis)[difficulty];
}

// src/chart.js
var chart_exports = {};
__export(chart_exports, {
  DIFFICULTIES: () => DIFFICULTIES3,
  VERSION: () => VERSION3,
  allCharts: () => allCharts3,
  analyze: () => analyze2,
  makeChart: () => makeChart3
});

// src/chart-phrases.js
var DEFAULT_PULSE = 0.5;
var MOTIFS = [[0, 2, 1, 3], [1, 2, 0, 3, 1, 3, 0, 2], [3, 1, 2, 0]];
var clamp = (x, a, b) => Math.min(b, Math.max(a, x));
var wrap3 = (x, n) => (x % n + n) % n;
var round3 = (x) => Math.round(x * 1e3) / 1e3;
var PROFILES = Object.freeze({
  easy: { gap: 0.33, roll: 3, oneSecond: 2, min: 2.45, subdivision: 1, track: 1.7, grid: 1.12, chord: 0 },
  normal: { gap: 0.155, roll: 6, oneSecond: 4, min: 1.55, subdivision: 2, track: 1.05, grid: 0.72, chord: 0 },
  hard: { gap: 0.109, roll: 9, oneSecond: 7, min: 1.07, subdivision: 4, track: 0.65, grid: 0.42, chord: 0.73 },
  expert: { gap: 0.082, roll: 12, oneSecond: 9, min: 0.62, subdivision: 4, track: 0.34, grid: 0.25, chord: 0.49 }
});
function pulseAt(analysis, t) {
  const local = analysis.sections[Math.floor(t / 8)];
  if (local?.confidence >= 0.15) return local;
  return { period: DEFAULT_PULSE, phase: 0, confidence: 0 };
}
function layerWeights(p) {
  const b = p.bands;
  return [Math.max(b[0], b[1] * 0.92), b[2], Math.max(b[3] * 0.91, b[4])];
}
function beatFit(t, fit, subdivisions = 1) {
  if (!fit.confidence) return 0;
  const period = fit.period / subdivisions;
  const d = Math.abs(wrap3(t - fit.phase + period / 2, period) - period / 2);
  return Math.min(1, fit.confidence * 2.2) * Math.exp(-0.5 * (d / 0.033) ** 2);
}
function phrasePlan(analysis) {
  const groups = [];
  let previousLayer = -1;
  for (const p of analysis.peaks) {
    if (p.t < 0 || p.t >= analysis.duration - 0.035 || p.s < PROFILES.expert.min) continue;
    const former = groups.at(-1), fit = pulseAt(analysis, p.t);
    const breakAtSilence = former && p.t - former.rows.at(-1).event.t > Math.max(0.85, fit.period * 2.5);
    let g = former;
    if (!g || p.t >= g.end || breakAtSilence) {
      if (breakAtSilence) previousLayer = -1;
      else if (former) previousLayer = former.focus;
      const span = clamp(8 * fit.period, 2.7, 5.4);
      const start = fit.confidence ? p.t - wrap3(p.t - fit.phase, fit.period) : p.t;
      g = { start, end: start + span, rows: [], totals: [0, 0, 0], focus: previousLayer };
      groups.push(g);
    }
    const weights = layerWeights(p);
    const maximum = Math.max(1e-3, ...weights);
    const shares = weights.map((x) => x / maximum);
    const layer = shares.indexOf(1);
    const strength = Math.log1p(p.s);
    const beat = beatFit(p.t, fit);
    for (let k = 0; k < shares.length; k++) {
      const tonalBias = k === 2 ? 0.82 : 1;
      g.totals[k] += tonalBias * strength * shares[k] ** 2 * (0.6 + 0.52 * beat);
    }
    g.focus = g.totals.indexOf(Math.max(...g.totals));
    g.rows.push({ event: p, fit, strength, shares, layer, beat, accent: 0 });
  }
  for (let j = 0; j < groups.length; j++) {
    const g = groups[j], previous2 = groups[j - 1];
    if (previous2 && g.start - previous2.rows.at(-1).event.t <= 0.8 && g.totals[previous2.focus] >= g.totals[g.focus] * 0.92) g.focus = previous2.focus;
    const pulse = g.rows[0].fit.period;
    const half = pulse * 4;
    for (let from = g.start; from < g.end; from += half) {
      const options = g.rows.filter((r) => r.event.t >= from - 1e-8 && r.event.t < from + half - 1e-8);
      let best = null, merit = -Infinity;
      for (const row of options) {
        const strength = row.strength + 0.82 * row.beat + 0.28 * row.shares[g.focus];
        if (strength > merit) {
          best = row;
          merit = strength;
        }
      }
      if (best) best.accent = 1;
    }
  }
  const opening = groups[0]?.rows[0];
  if (opening && opening.event.t < 0.09 && opening.event.s >= PROFILES.easy.min) opening.accent = 2;
  return groups;
}
function position(times, t) {
  let lo = 0, hi = times.length;
  while (lo < hi) {
    const m = lo + hi >> 1;
    if (times[m].event.t < t) lo = m + 1;
    else hi = m;
  }
  return lo;
}
function respectsWindow(rows, i, t, cap, window4) {
  for (let nBefore = 0; nBefore <= cap; nBefore++) {
    const left = nBefore ? rows[i - nBefore]?.event.t : t;
    const nAfter = cap - nBefore;
    const right = nAfter ? rows[i + nAfter - 1]?.event.t : t;
    if (left != null && right != null && right - left < window4 - 1e-9) return false;
  }
  return true;
}
function choose(group, inherited, timeline, cfg) {
  const ranked = group.rows.filter((r) => !inherited.has(r) && r.event.s >= cfg.min).map((row) => {
    const sync = beatFit(row.event.t, row.fit, cfg.subdivision);
    const offLayer = row.layer !== group.focus && row.shares[group.focus] < 0.38;
    const value = row.strength + cfg.grid * sync + cfg.track * row.shares[group.focus] + 1.22 * row.accent - (offLayer ? 0.29 : 0);
    return { row, value };
  });
  ranked.sort((a, b) => b.value - a.value || a.row.event.t - b.row.event.t);
  for (const { row } of ranked) {
    const t = row.event.t, i = position(timeline, t);
    if (i && t - timeline[i - 1].event.t < cfg.gap + 1e-3 || i < timeline.length && timeline[i].event.t - t < cfg.gap + 1e-3) continue;
    if (!respectsWindow(timeline, i, t, cfg.oneSecond, 1.001) || !respectsWindow(timeline, i, t, cfg.roll, 1.501)) continue;
    timeline.splice(i, 0, row);
  }
}
function trimEasy(easy, normal) {
  const cap = Math.max(1, Math.floor(normal.length * 0.72));
  const rows = [...easy];
  while (rows.length > cap) {
    let candidate = -1, min = Infinity;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i], t = row.event.t;
      const spacing = Math.min(1.3, ((rows[i + 1]?.event.t ?? t + 1) - (rows[i - 1]?.event.t ?? t - 1)) * 0.5);
      const merit = row.accent * 2.4 + row.strength * 0.31 + row.beat * 0.55 + spacing;
      if (merit < min) {
        min = merit;
        candidate = i;
      }
    }
    rows.splice(candidate, 1);
  }
  return rows;
}
function assign(groups, chosen, cfg, difficulty) {
  const keep = new Set(chosen);
  const used = [-Infinity, -Infinity, -Infinity, -Infinity];
  const notes = [];
  let previous2 = -1, previousTime = -Infinity, lastChord = -Infinity;
  for (const group of groups) {
    const motif = MOTIFS[group.focus];
    let cursor = 0;
    for (const row of group.rows) {
      if (!keep.has(row)) continue;
      const t = round3(row.event.t), dt = t - previousTime;
      const wanted = motif[cursor % motif.length];
      cursor++;
      const band = row.layer, hand = wanted >> 1;
      const preference = used.map((last, lane2) => {
        if (t - last < 0.12 - 1e-10) return -Infinity;
        let s = lane2 === wanted ? 1.1 : lane2 >> 1 === hand ? 0.35 : 0;
        if (previous2 >= 0 && lane2 >> 1 !== previous2 >> 1) s += dt <= 0.24 ? 1.8 : 0.18;
        if (lane2 === previous2) s -= 1.4;
        if (band === 0 && lane2 < 2 || band === 2 && lane2 >= 2) s += 0.13;
        s += Math.min(0.25, (t - last) * 0.2);
        return s;
      });
      const value = Math.max(...preference), lane = preference.indexOf(value);
      if (!Number.isFinite(value)) throw Error("Phrase planner could not assign a playable lane");
      notes.push({ t, lane });
      used[lane] = t;
      previous2 = lane;
      previousTime = t;
      if (!cfg.chord || !row.accent || dt < 0.17 || t - lastChord < (difficulty === "expert" ? 0.48 : 0.65)) continue;
      const oppositeBand = band === 0 ? 2 : 0;
      if (row.shares[oppositeBand] < cfg.chord || row.event.s < 5) continue;
      const second = lane ^ 2;
      if (t - used[second] >= 0.17) {
        notes.push({ t, lane: second });
        used[second] = t;
        lastChord = t;
      }
    }
  }
  return notes;
}
function buildPhraseCharts(analysis, version) {
  const groups = phrasePlan(analysis), selections = {}, charts = {};
  let chosen = [];
  for (const [difficulty, cfg] of Object.entries(PROFILES)) {
    const inherited = new Set(chosen), timeline = [...chosen];
    for (const g of groups) choose(g, inherited, timeline, cfg);
    selections[difficulty] = timeline;
    chosen = timeline;
  }
  selections.easy = trimEasy(selections.easy, selections.normal);
  for (const [difficulty, cfg] of Object.entries(PROFILES)) {
    charts[difficulty] = {
      version,
      difficulty,
      duration: round3(analysis.duration),
      bpm: analysis.bpm,
      confidence: round3(analysis.confidence),
      notes: assign(groups, selections[difficulty], cfg, difficulty)
    };
  }
  return charts;
}

// src/chart.js
var VERSION3 = "pulse-four-phrase-4";
var DIFFICULTIES3 = PROFILES;
function allCharts3(analysis) {
  return buildPhraseCharts(analysis, VERSION3);
}
function makeChart3(analysis, difficulty) {
  if (!Object.hasOwn(DIFFICULTIES3, difficulty)) throw Error("Unknown difficulty");
  return allCharts3(analysis)[difficulty];
}

// src/sustain.js
var clamp2 = (x, a, b) => Math.min(b, Math.max(a, x));
var MAX_PEAKS = 12;
var STEP = 0.018;
var MIN_LENGTH = 0.34;
var MAX_LENGTH = 4;
var median = (xs) => {
  const values = [...xs].sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] || 0;
};
function fftPlan3(n) {
  const rev = new Uint16Array(n), sin = new Float64Array(n / 2), cos = new Float64Array(n / 2);
  for (let i = 1; i < n; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1) * (n >> 1);
  for (let k = 0; k < n / 2; k++) {
    sin[k] = Math.sin(-2 * Math.PI * k / n);
    cos[k] = Math.cos(-2 * Math.PI * k / n);
  }
  return (re, im) => {
    for (let i = 0; i < n; i++) if (i < rev[i]) {
      const tmp = re[i];
      re[i] = re[rev[i]];
      re[rev[i]] = tmp;
    }
    for (let len = 2; len <= n; len *= 2) {
      const half = len / 2, step = n / len;
      for (let i = 0; i < n; i += len) for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, c = cos[j * step], s = sin[j * step];
        const r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c;
        re[b] = re[a] - r;
        im[b] = im[a] - m;
        re[a] += r;
        im[a] += m;
      }
    }
  };
}
function spectralRidges(pcm, rate, onsets) {
  const n = rate < 36e3 ? 2048 : 4096, hop = Math.round(STEP * rate);
  const frames = Math.ceil(pcm.length / hop), dt = hop / rate, hz = rate / n;
  const maxBin = Math.min(n / 2 - 2, Math.ceil(4100 / hz)), minBin = Math.max(2, Math.floor(67 / hz));
  const freq = new Float32Array(frames * MAX_PEAKS), amp = new Float32Array(freq.length);
  const total = new Float32Array(frames), re = new Float64Array(n), im = new Float64Array(n);
  const window4 = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  const power = new Float64Array(maxBin + 2), fft = fftPlan3(n);
  const ranked = new Float64Array(MAX_PEAKS), bins = new Uint16Array(MAX_PEAKS);
  let check = 0;
  for (let f = 0; f < frames; f++) {
    const time = f * dt;
    while (check < onsets.length && onsets[check].t < time - MAX_LENGTH - 0.18) check++;
    if (check >= onsets.length || onsets[check].t > time + 0.18) continue;
    const start = f * hop - n / 2;
    for (let i = 0; i < n; i++) re[i] = (pcm[start + i] || 0) * window4[i];
    im.fill(0);
    fft(re, im);
    ranked.fill(0);
    bins.fill(0);
    let sum = 0;
    for (let k = 1; k <= maxBin + 1; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      power[k] = p;
      if (k >= minBin) sum += p;
    }
    if (sum / n ** 2 < 1e-8) continue;
    total[f] = sum;
    for (let k = minBin; k <= maxBin; k++) {
      const value = power[k];
      if (value < sum * 0.011 || value <= power[k - 1] || value < power[k + 1] || value <= ranked[MAX_PEAKS - 1]) continue;
      let j = MAX_PEAKS - 1;
      while (j > 0 && value > ranked[j - 1]) {
        ranked[j] = ranked[j - 1];
        bins[j] = bins[j - 1];
        j--;
      }
      ranked[j] = value;
      bins[j] = k;
    }
    for (let j = 0; j < MAX_PEAKS && bins[j]; j++) {
      const k = bins[j], a = Math.log1p(power[k - 1]), b = Math.log1p(power[k]), c = Math.log1p(power[k + 1]);
      const offset = clamp2(0.5 * (a - c) / (a - 2 * b + c || -1), -0.5, 0.5);
      freq[f * MAX_PEAKS + j] = (k + offset) * hz;
      amp[f * MAX_PEAKS + j] = ranked[j];
    }
  }
  return { freq, amp, total, dt, hz, frames, n };
}
function support(track, frame, target) {
  if (frame < 0 || frame >= track.frames || !track.total[frame]) return { power: 0, ratio: 0, partials: 0, base: 0 };
  const offsets = [0, 0, 0, 0];
  const base = frame * MAX_PEAKS;
  for (let i = 0; i < MAX_PEAKS; i++) {
    const hz = track.freq[base + i];
    if (!hz) break;
    const partial = Math.round(hz / target);
    if (partial < 1 || partial > 4) continue;
    if (Math.abs(hz - partial * target) <= Math.max(track.hz * 0.64, hz * 0.022)) {
      offsets[partial - 1] = Math.max(offsets[partial - 1], track.amp[base + i]);
    }
  }
  const power = offsets[0] + 0.9 * offsets[1] + 0.78 * offsets[2] + 0.65 * offsets[3];
  return { power, ratio: power / track.total[frame], partials: offsets.filter(Boolean).length, base: offsets[0] };
}
function centeredSupport(track, frame, pitch, wide) {
  let best = support(track, frame, pitch);
  if (!wide || frame < 0 || frame >= track.frames) return best;
  const offset = frame * MAX_PEAKS;
  for (let i = 0; i < MAX_PEAKS; i++) {
    const candidate = track.freq[offset + i];
    if (!candidate) break;
    if (Math.abs(Math.log2(candidate / pitch)) > 0.055) continue;
    const c = support(track, frame, candidate);
    if (c.ratio > best.ratio && c.base > 0) best = c;
  }
  return best;
}
function seedPitch(track, t, layers = false, wide = false) {
  const at4 = (x) => Math.round(x / track.dt), seeds = [];
  for (const delta of [0.068, 0.106, 0.145, 0.181]) {
    const f = at4(t + delta), base = f * MAX_PEAKS;
    for (let i = 0; f < track.frames && i < 7; i++) {
      const hz = track.freq[base + i];
      if (hz < 70 || hz > 1320 || seeds.some((p) => Math.abs(p - hz) < Math.max(3, hz * 0.019))) continue;
      seeds.push(hz);
    }
  }
  let best = null;
  const candidates = [];
  for (const pitch of seeds) {
    const post = [0.068, 0.106, 0.144, 0.182].map((d) => centeredSupport(track, at4(t + d), pitch, wide));
    const valid = post.filter((x) => x.base > 0 && (x.ratio >= 0.25 || x.partials >= 2 && x.ratio >= (layers ? 0.098 : 0.145)));
    if (valid.length < 3) continue;
    const power = median(valid.map((x) => x.power));
    const arrival = Math.max(centeredSupport(track, at4(t + 0.018), pitch, wide).power, centeredSupport(track, at4(t + 0.036), pitch, wide).power);
    if (arrival < power * 0.3) continue;
    const recent = median([-0.126, -0.09, -0.054].map((d) => centeredSupport(track, at4(t + d), pitch, wide).power));
    const rise = power / (recent + track.n ** 2 * 1e-7);
    if (rise < (layers ? 3.15 : 2.8) || power / track.n ** 2 < 12e-6) continue;
    const ratio = median(valid.map((x) => x.ratio));
    const value = ratio + 0.06 * Math.min(3, median(valid.map((x) => x.partials))) + 0.035 * Math.log(Math.min(rise, 12));
    const candidate = { pitch, power, ratio, rise, value };
    if (layers) candidates.push(candidate);
    if (!best || value > best.value) best = candidate;
  }
  if (!layers) return best;
  candidates.sort((a, b) => b.value - a.value);
  const shortlist = [];
  for (const c of candidates) {
    if (shortlist.some((x) => Math.abs(Math.log2(c.pitch / x.pitch)) < 0.055)) continue;
    shortlist.push(c);
    if (shortlist.length === 4) break;
  }
  return shortlist;
}
function trackTail(track, t, seed, duration) {
  const first = Math.round((t + 0.055) / track.dt);
  const limit = Math.min(track.frames - 1, Math.floor((t + MAX_LENGTH + 0.1) / track.dt));
  let last = first, misses = 0, good = 0;
  for (let f = first; f <= limit; f++) {
    const s = support(track, f, seed.pitch);
    const valid = s.base > 0 && s.power >= seed.power * 0.165 && (s.ratio >= 0.13 || s.partials >= 2 && s.ratio >= 0.088);
    if (valid) {
      last = f;
      misses = 0;
      good++;
    } else if (++misses >= 3) break;
  }
  if (last >= limit - 1 && t + MAX_LENGTH < duration - 0.1) return null;
  const tail = Math.min(duration - 0.055, last * track.dt - 9e-3);
  if (tail - t < MIN_LENGTH || tail - t > MAX_LENGTH || good / (last - first + 1) < 0.78) return null;
  return { end: tail, continuity: good / (last - first + 1) };
}
function trackElasticTail(track, t, seed, duration, maxExcursion = 0.168) {
  const first = Math.round((t + 0.055) / track.dt);
  const limit = Math.min(track.frames - 1, Math.floor((t + MAX_LENGTH + 0.1) / track.dt));
  let last = first, misses = 0, good = 0, pitch = seed.pitch, ratioSum = 0;
  const path = [];
  for (let f = first; f <= limit; f++) {
    let candidate = pitch, result = support(track, f, pitch), best = -Infinity;
    const row = f * MAX_PEAKS;
    for (let k = 0; k < MAX_PEAKS; k++) {
      const hz = track.freq[row + k];
      if (!hz) break;
      const frameJump = Math.abs(Math.log2(hz / pitch)), excursion = Math.abs(Math.log2(hz / seed.pitch));
      if (frameJump > Math.max(0.038, Math.log2(1 + track.hz * 0.48 / pitch)) || excursion > maxExcursion) continue;
      const near = support(track, f, hz);
      if (!near.base || near.ratio < 0.078) continue;
      const merit = near.power / seed.power + 0.24 * near.ratio - 3.45 * frameJump;
      if (merit > best) {
        best = merit;
        candidate = hz;
        result = near;
      }
    }
    const harmonicSupport = result.partials >= 2 && result.ratio >= 0.079;
    const valid = result.power >= seed.power * 0.165 && (result.base > 0 && result.ratio >= 0.099 || harmonicSupport);
    if (valid) {
      pitch = candidate;
      last = f;
      misses = 0;
      good++;
      ratioSum += result.ratio;
      if (maxExcursion > 0.2 && (f - first) % 4 === 0) path.push({ t: f * track.dt, pitch });
    } else if (++misses >= 3) break;
  }
  if (last >= limit - 1 && t + MAX_LENGTH < duration - 0.1) return null;
  const end = Math.min(duration - 0.055, last * track.dt - 9e-3), continuity = good / (last - first + 1);
  if (end - t < MIN_LENGTH || end - t > MAX_LENGTH || continuity < 0.8 || ratioSum / Math.max(1, good) < (seed.ratio >= 0.22 ? 0.115 : 0.097)) return null;
  return { end, continuity, prominence: ratioSum / good, pitchEnd: pitch, path };
}
function detectSustains(pcm, rate, analysis, { elastic = false, phrase = false } = {}) {
  const onsets = analysis.peaks.filter((x) => x.s >= 1.55 && x.t < analysis.duration - MIN_LENGTH);
  if (!onsets.length) return [];
  const track = spectralRidges(pcm, rate, onsets), found = [], recent = [];
  for (const { t, s } of onsets) {
    const raw = seedPitch(track, t, elastic, phrase);
    const seeds = elastic ? raw : raw ? [raw] : [];
    while (recent.length && recent[0].end < t) recent.shift();
    let winner = null, score = -Infinity;
    for (const seed of seeds) {
      if (recent.some((x) => x.end > t - 0.03 && Math.abs(Math.log2(x.pitch / seed.pitch)) < 0.063)) continue;
      const tail = elastic ? trackElasticTail(track, t, seed, analysis.duration, phrase ? 0.337 : 0.168) : trackTail(track, t, seed, analysis.duration);
      if (!tail) continue;
      const confidence = clamp2(0.45 * seed.ratio + 0.28 * tail.continuity + 0.18 * Math.min(1, Math.log(seed.rise) / 2) + 0.09, 0, 1);
      const span = { t, end: tail.end, pitch: seed.pitch, confidence };
      if (elastic) {
        span.prominence = tail.prominence;
        span.pitchEnd = tail.pitchEnd;
        span.attackStrength = s;
        if (phrase) span.pitchPath = tail.path;
      }
      const rank = elastic ? confidence + 0.84 * tail.prominence + (phrase ? 0.24 : 0.105) * Math.min(1.7, tail.end - t) : confidence;
      if (rank > score) {
        winner = span;
        score = rank;
      }
    }
    if (winner) {
      found.push(winner);
      recent.push(winner);
    }
  }
  return found;
}
function tonalAmplitude(pcm, rate, at4, hz, window4) {
  if (!(hz > 55)) return 0;
  const n = window4.length, start = Math.round(at4 * rate - n / 2);
  let best = 0;
  for (const ratio of [0.974, 1, 1.026]) {
    const angle = 2 * Math.PI * hz * ratio / rate, d = Math.cos(angle), e = Math.sin(angle);
    let s = 0, c = 1, x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const v = (pcm[start + i] || 0) * window4[i];
      x += v * c;
      y += v * s;
      const next = c * d - s * e;
      s = s * d + c * e;
      c = next;
    }
    best = Math.max(best, (x * x + y * y) / (n * n));
  }
  return best;
}
function measureSustainsInMix(pcm, rate, spans) {
  if (!spans.length) return [];
  const sorted = [...spans].sort((a, b) => a.t - b.t);
  const track = spectralRidges(pcm, rate, sorted);
  const sample = (t, pitch) => support(track, Math.round(t / track.dt), pitch);
  const size = Math.round(rate * 0.076), window4 = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
  const power = (t, f) => tonalAmplitude(pcm, rate, t, f, window4);
  const shortSize = Math.round(rate * 0.065);
  const shortWindow = Float64Array.from({ length: shortSize }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (shortSize - 1)));
  return sorted.map((s) => {
    const len = s.end - s.t;
    const finalHz = s.pitchEnd ?? s.pitch;
    const levels = [];
    const guess = (t, p) => {
      const path = s.pitchPath;
      if (!path?.length) return s.pitch * 2 ** (Math.log2(finalHz / s.pitch) * p);
      const i = path.findIndex((q) => q.t >= t);
      if (i < 0) return path.at(-1).pitch;
      if (i === 0) return path[0].pitch;
      const a = path[i - 1], b = path[i];
      return a.pitch * 2 ** (Math.log2(b.pitch / a.pitch) * (t - a.t) / (b.t - a.t));
    };
    for (let i = 0; i < 9; i++) {
      const part = 0.18 + i * 0.068;
      const t = s.t + len * part;
      const q = sample(t, guess(t, part));
      const p = sample(t, s.pitch);
      if (q.ratio >= p.ratio) levels.push(q.ratio);
      else levels.push(p.ratio);
    }
    const beforeTail = median([0.17, 0.125, 0.084].map((dt) => sample(s.end - dt, finalHz).power));
    const afterTail = median([0.067, 0.105, 0.155].map((dt) => sample(s.end + dt, finalHz).power));
    const onsetAfter = median([0.048, 0.084, 0.12].map((dt) => sample(s.t + dt, s.pitch).power));
    const onsetBefore = median([0.071, 0.11, 0.15].map((dt) => sample(s.t - dt, s.pitch).power));
    const noise = track.n ** 2 * 1e-7;
    const midTone = median([0.25, 0.43, 0.62, 0.8].map((p) => power(s.t + p * len, guess(s.t + p * len, p))));
    const tails = [0.074, 0.12, 0.171].map((d) => power(s.end + d, finalHz));
    const tailTone = median(tails);
    let initialTail = 0, initialBody = 0;
    if (Math.abs(Math.log2(finalHz / s.pitch)) < 0.096 || len > 1.3 && s.pitch < 190) {
      initialTail = median([0.074, 0.12, 0.171].map((d) => power(s.end + d, s.pitch)));
      initialBody = median([0.31, 0.53, 0.73].map((p) => power(s.t + p * len, s.pitch)));
    }
    const tonePersists = Math.max(tailTone / (midTone + 1e-8), initialBody > 2e-6 ? initialTail / (initialBody + 1e-8) : 0);
    const body = [];
    for (let time = s.t + 0.062; time < s.end - 0.062; time += 0.017) {
      const frac = (time - s.t) / len;
      body.push(power(time, guess(time, frac)));
    }
    const bodyRef = median(body), early = median([0.052, 0.085, 0.118].map((dt) => power(s.t + dt, guess(s.t + dt, dt / len))));
    let valleys = 0, low = false;
    for (const level of body) {
      if (level < bodyRef * 0.15 && !low) {
        low = true;
        valleys++;
      }
      if (level >= bodyRef * 0.41) low = false;
    }
    if (Math.abs(Math.log2(finalHz / s.pitch)) < 0.095) {
      const fixed = [];
      for (let time = s.t + 0.065; time < s.end - 0.06; time += 0.017) {
        fixed.push(tonalAmplitude(pcm, rate, time, s.pitch, shortWindow));
      }
      const m = median(fixed);
      let dips = 0, under = false;
      for (const q of fixed) {
        const quiet = q < m * 0.152;
        if (quiet && !under) dips++;
        under = quiet;
      }
      valleys = Math.max(valleys, dips);
    }
    const earlyBodyRatio = early / (bodyRef + 1e-8);
    return {
      ...s,
      tonePersists,
      valleys,
      earlyBodyRatio,
      mixShare: median(levels),
      mixPresence: levels.filter((x) => x >= 0.111).length / levels.length,
      releaseContrast: clamp2(1 - afterTail / (beforeTail + noise), -1, 1),
      mixAttack: onsetAfter / (onsetBefore + noise)
    };
  });
}

// src/chart-holds.js
var VERSION4 = "pulse-four-holds-5";
var RULES = {
  easy: { min: 0.54, confidence: 0.59, separation: 2.1, moves: 1 },
  normal: { min: 0.39, confidence: 0.54, separation: 1.55, moves: 2 },
  hard: { min: 0.34, confidence: 0.51, separation: 1.1, moves: 3 },
  expert: { min: 0.34, confidence: 0.49, separation: 0.94, moves: 3 }
};
var round4 = (t) => Math.round(t * 1e3) / 1e3;
var GAP = 0.12;
function lower(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = lo + hi >> 1;
    if (notes[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function nearby(notes, start, end) {
  const hits = [];
  for (let i = lower(notes, start - 4.1); i < notes.length && notes[i].t <= end; i++) {
    const n = notes[i];
    if ((n.end ?? n.t) >= start) hits.push(n);
  }
  return hits;
}
function assignHold(notes, row, end, moves) {
  const choices = [];
  for (const head of row) for (const lane of [head.lane, ...[0, 1, 2, 3].filter((l) => l !== head.lane)]) {
    const around = nearby(notes, head.t - GAP, end + GAP);
    const blockers = around.filter((n) => n !== head && n.lane === lane);
    if (blockers.length > moves || blockers.some((n) => n.end || n.t === head.t)) continue;
    const changed = /* @__PURE__ */ new Map([[head, lane]]);
    let ok = true;
    for (const n of blockers) {
      const local = nearby(notes, n.t - GAP, n.t + GAP).filter((x) => x !== n && (x.end ?? x.t) > n.t - GAP + 1e-9 && x.t < n.t + GAP - 1e-9);
      const possible = [0, 1, 2, 3].filter((k) => k !== lane && !local.some((x) => (changed.get(x) ?? x.lane) === k));
      if (!possible.length) {
        ok = false;
        break;
      }
      possible.sort((a, b) => Math.abs(a - n.lane) - Math.abs(b - n.lane) || a - b);
      changed.set(n, possible[0]);
    }
    if (ok) choices.push({ head, changed, cost: blockers.length * 2 + (lane !== head.lane ? 1 : 0) });
  }
  choices.sort((a, b) => a.cost - b.cost);
  if (!choices.length) return false;
  const best = choices[0];
  for (const [note, lane] of best.changed) note.lane = lane;
  best.head.end = end;
  return true;
}
function attachHolds(chart, spans) {
  const cfg = RULES[chart.difficulty], notes = chart.notes.map((n) => ({ ...n }));
  let previous2 = -Infinity, previousEnd = -Infinity;
  for (const span of spans) {
    if (span.confidence < cfg.confidence || span.t - previous2 < cfg.separation) continue;
    let nearest = Infinity, row = [];
    for (let i = lower(notes, span.t - 0.051); i < notes.length && notes[i].t <= span.t + 0.051; i++) {
      const n = notes[i], distance3 = Math.abs(n.t - span.t);
      if (distance3 < nearest - 1e-9) {
        row = [];
        nearest = distance3;
      }
      if (Math.abs(distance3 - nearest) <= 1e-9 && !n.end) row.push(n);
    }
    let moved = null, oldTime = 0;
    if (!row.length && span.confidence >= 0.76 && span.end - span.t >= cfg.min) {
      let nearest2 = 0.089, chosenIndex = -1;
      for (let i = lower(notes, span.t - 0.089); i < notes.length && notes[i].t <= span.t + 0.089; i++) {
        const n = notes[i], distance3 = Math.abs(n.t - span.t);
        if (n.end || distance3 >= nearest2 || notes[i - 1]?.t === n.t || notes[i + 1]?.t === n.t) continue;
        const t = round4(span.t), gap = DIFFICULTIES2[chart.difficulty].gap - 11e-4;
        if (t - (notes[i - 1]?.t ?? -Infinity) < gap || (notes[i + 1]?.t ?? Infinity) - t < gap) continue;
        nearest2 = distance3;
        chosenIndex = i;
      }
      if (chosenIndex >= 0) {
        moved = notes[chosenIndex];
        oldTime = moved.t;
        moved.t = round4(span.t);
        row = [moved];
      }
    }
    const end = round4(Math.min(span.end, chart.duration - 0.055));
    if (!row.length || row[0].t - previousEnd < 0.12 || end - row[0].t < cfg.min || !assignHold(notes, row, end, cfg.moves)) {
      if (moved) moved.t = oldTime;
      continue;
    }
    previous2 = row[0].t;
    previousEnd = end;
  }
  return { ...chart, version: VERSION4, notes };
}
function generateHoldCharts(pcm, rate) {
  const analysis = analyze2(pcm, rate), base = allCharts2(analysis), spans = detectSustains(pcm, rate, analysis);
  return Object.fromEntries(Object.entries(base).map(([difficulty, chart]) => [difficulty, attachHolds(chart, spans)]));
}

// src/hold-rephrase.js
var GAP2 = 0.12;
var EPS = 1e-8;
function rowCost(oldLane, next, hand, held, t, prev) {
  let n = oldLane === next ? 0 : 1.04 + Math.abs(oldLane - next) * 0.13;
  if (next >> 1 === hand) n += t < held.end ? 0.64 : 0;
  if (prev && prev.t < t && t - prev.t < 0.23 && next >> 1 === prev.lane >> 1) n += 0.15;
  return n;
}
function combos(lanes, count, chosen = [], out = []) {
  if (chosen.length === count) {
    out.push(chosen);
    return out;
  }
  for (const lane of lanes) if (!chosen.includes(lane)) combos(lanes, count, [...chosen, lane], out);
  return out;
}
function assignReservedLane(local, head, cfg, outsideBefore, outsideAfter) {
  let best = null;
  for (const lane of [0, 1, 2, 3]) {
    const held = { lane, t: head.t, end: head.end }, hand = lane >> 1;
    if (outsideBefore[lane] > held.t - GAP2 + EPS || outsideAfter[lane] < held.end + GAP2 - EPS) continue;
    const rows = [];
    for (const n of local) {
      if (rows.at(-1)?.t !== n.t) rows.push({ t: n.t, notes: [] });
      rows.at(-1).notes.push(n);
    }
    let paths = [{ cost: lane === head.lane ? 0 : 0.65, last: [...outsideBefore], rows: [], prev: null }];
    for (const { t, notes } of rows) {
      const next = [];
      for (const p2 of paths) {
        const choices = [0, 1, 2, 3].filter((l) => {
          if (l === lane && t >= held.t - GAP2 + EPS && t <= held.end + GAP2 - EPS) return false;
          if (l >> 1 === hand && Math.abs(t - held.t) < 0.047) return false;
          const guard = l === (lane ^ 1) && t >= held.t && t <= held.end ? cfg.finger : GAP2;
          return t - p2.last[l] >= guard - 1e-3 && outsideAfter[l] - t >= GAP2 - 1e-3;
        });
        if (choices.length < notes.length) continue;
        for (const order of combos(choices, notes.length)) {
          const last = [...p2.last], rows2 = [...p2.rows];
          let cost = p2.cost;
          for (let i = 0; i < notes.length; i++) {
            const n = notes[i], l = order[i];
            last[l] = t;
            rows2.push({ original: n, lane: l });
            cost += rowCost(n.lane, l, hand, held, t, p2.prev);
          }
          next.push({ cost, last, rows: rows2, prev: { t, lane: order[0] } });
        }
      }
      next.sort((a, b) => a.cost - b.cost);
      paths = next.slice(0, 12);
      if (!paths.length) break;
    }
    const p = paths[0];
    if (p && (!best || p.cost < best.cost)) best = { ...p, hold: held };
  }
  return best;
}

// src/chart-holds-musical.js
var VERSION5 = "pulse-four-audited-holds-55";
var round5 = (t) => Math.round(t * 1e3) / 1e3;
var GAP3 = 0.12;
var RULES2 = {
  easy: { min: 0.56, conf: 0.67, gap: 1.55, move: 0, finger: 0.215 },
  normal: { min: 0.43, conf: 0.64, gap: 1.12, move: 1, finger: 0.18 },
  hard: { min: 0.34, conf: 0.61, gap: 0.81, move: 2, finger: 0.149 },
  expert: { min: 0.34, conf: 0.59, gap: 0.65, move: 2, finger: 0.129 }
};
function at(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = lo + hi >> 1;
    if (notes[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function window(notes, start, end) {
  const out = [];
  for (let i = at(notes, start - 4.1); i < notes.length && notes[i].t <= end; i++) {
    const n = notes[i];
    if ((n.end ?? n.t) >= start) out.push(n);
  }
  return out;
}
function collisions(notes, lane, t, end, exclude, aliases = /* @__PURE__ */ new Map()) {
  return window(notes, t - GAP3, end + GAP3).filter((n) => n !== exclude && (aliases.get(n) ?? n.lane) === lane && n.t < end + GAP3 - 1e-8 && (n.end ?? n.t) > t - GAP3 + 1e-8);
}
function arrange3(notes, head, tail, cfg) {
  if (tail - head.t + 1e-8 < cfg.min || cfg.safe && !cfg.safe(head.t)) return false;
  let best = null;
  for (const lane of [0, 1, 2, 3]) {
    if (cfg.headsNear && window(notes, head.t - 0.075, head.t + 0.075).some((n) => n !== head && Math.abs(n.t - head.t) < 0.075 && n.lane >> 1 === lane >> 1)) continue;
    const blockers = collisions(notes, lane, head.t, tail, head);
    if (blockers.length > cfg.move || blockers.some((n) => n.end || n.t === head.t)) continue;
    const moves = /* @__PURE__ */ new Map([[head, lane]]);
    const neighbors = window(notes, head.t - 5, head.t + 5).filter((n) => n.end && n !== head).sort((a, b) => Math.abs(a.t - head.t) - Math.abs(b.t - head.t)).slice(0, 2);
    const repetition = neighbors.reduce((sum, n) => sum + (n.lane === lane ? 0.52 : n.lane >> 1 === lane >> 1 ? 0.13 : 0), 0);
    let cost = 3 * blockers.length + (lane === head.lane ? 0 : head.lane < 0 ? 0 : 1) + repetition;
    for (const n of blockers) {
      const legal = [0, 1, 2, 3].filter((l) => l !== lane && !collisions(notes, l, n.t, n.t, n, moves).length).sort((a, b) => Math.abs(a - n.lane) - Math.abs(b - n.lane) || a - b);
      if (!legal.length) {
        cost = Infinity;
        break;
      }
      cost += 0.1 * Math.abs(legal[0] - n.lane);
      moves.set(n, legal[0]);
    }
    if (!Number.isFinite(cost)) continue;
    const siblings = window(notes, head.t, tail).filter((n) => n !== head && (moves.get(n) ?? n.lane) === (lane ^ 1) && n.t >= head.t - 1e-3 && n.t < tail - 1e-3);
    if (siblings.some((n, i) => i > 0 && n.t - siblings[i - 1].t < cfg.finger - 1e-3)) continue;
    cost += siblings.length * 0.37;
    if (!best || cost < best.cost) best = { cost, moves };
  }
  if (!best || !Number.isFinite(best.cost)) return false;
  for (const [note, lane] of best.moves) note.lane = lane;
  head.end = tail;
  return true;
}
function priority(span) {
  return 0.73 * span.confidence + 1.35 * (span.prominence ?? span.confidence * 0.5) + 0.07 * Math.log1p(span.attackStrength ?? 1) + 0.14 * Math.min(1.45, span.end - span.t);
}
function rowContext(notes, t, end, period) {
  const local = window(notes, t - 0.42, Math.min(end + 0.19, t + 1.25));
  const rows = [...new Set(local.map((n) => n.t))];
  const width = Math.min(0.73, Math.max(0.5, 1.22 * period));
  let left = 0, peak = 0;
  for (let i = 0; i < rows.length; i++) {
    while (rows[i] - rows[left] > width) left++;
    peak = Math.max(peak, i - left + 1);
  }
  const last = rows.filter((x) => x < t - 0.028).at(-1) ?? -Infinity;
  const next = rows.find((x) => x > t + 0.028) ?? Infinity;
  const continuity = Math.min(0.24, period * 0.5);
  return { peak, dense: peak >= 5, embedded: t - last <= continuity && next - t <= continuity };
}
function needHold(span, context, t, end, period) {
  const hasEvidence = Number.isFinite(span.mixShare);
  const share = hasEvidence ? span.mixShare : span.prominence ?? 0;
  const presence = hasEvidence ? span.mixPresence : 1;
  if (share < 0.102 || presence < 0.45) return "not audible enough in the mix";
  if (span.tonePersists > 0.77) return "pitched sound continues through tail";
  if (span.valleys >= 3) return "pitched layer repeatedly drops out";
  if (end - t > 0.78 && span.earlyBodyRatio < 0.12) return "hold starts before audible body";
  if (!context.dense) return span.releaseContrast >= 0.18 ? null : "no audible release";
  if (!context.embedded && share >= 0.184 && presence >= 0.65 && span.releaseContrast >= 0.29 && end - t >= Math.min(0.49, period * 0.86)) return null;
  const shortAndClear = share >= 0.39 && presence >= 0.88 && span.releaseContrast >= 0.65 && span.mixAttack >= 2.1;
  if (end - t < Math.max(0.49, period * 0.88) && !shortAndClear || share < 0.245 || presence < 0.77 || span.releaseContrast < 0.32 || span.mixAttack < 1.6) {
    return "preserve the tap phrase";
  }
  return null;
}
function rephrase(notes, t, tail, span, cfg) {
  if (span.mixShare < 0.26 || span.mixPresence < 0.7 || span.releaseContrast < 0.39 || span.mixAttack < 1.6) return null;
  const from = t - 0.14, to = tail + 0.14;
  const first = at(notes, from), last = at(notes, to + 1e-6);
  const local = notes.slice(first, last);
  if (!local.length || local.some((n) => n.end)) return null;
  let head = null;
  for (const n of local) if (Math.abs(n.t - t) <= 0.042 && (!head || Math.abs(n.t - t) < Math.abs(head.t - t))) head = n;
  const before = [-Infinity, -Infinity, -Infinity, -Infinity], after = [Infinity, Infinity, Infinity, Infinity];
  for (let k = first - 1; k >= 0; k--) {
    const n = notes[k];
    if (before[n.lane] === -Infinity) before[n.lane] = Math.max(n.t, n.end ?? n.t);
    if (before.every(Number.isFinite)) break;
  }
  for (let k = last; k < notes.length; k++) {
    const n = notes[k];
    if (after[n.lane] === Infinity) after[n.lane] = n.t;
    if (after.every(Number.isFinite)) break;
  }
  const target = { t: head?.t ?? t, end: tail, lane: head?.lane ?? -1 };
  if (tail - target.t + 1e-8 < cfg.min || cfg.safe && !cfg.safe(target.t)) return null;
  const r = assignReservedLane(local.filter((n) => n !== head), target, cfg, before, after);
  if (!r) return null;
  for (const row of r.rows) row.original.lane = row.lane;
  if (head) {
    head.lane = r.hold.lane;
    head.end = tail;
  } else notes.splice(at(notes, target.t), 0, r.hold);
  return head ? "existing" : "added";
}
function place(notes, span, tail, cfg, spacing, stream) {
  const t = round5(span.t);
  const close = window(notes, t - 0.041, t + 0.041).filter((n) => Math.abs(n.t - t) <= 0.041 && !n.end).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
  for (const head of close) {
    if (tail - head.t >= cfg.min && arrange3(notes, head, tail, stream ? { ...cfg, move: 0 } : cfg)) return "existing";
  }
  if (stream && (span.mixShare ?? 0) >= 0.33 && span.releaseContrast >= 0.58 && cfg.move > 0) {
    for (const head of close) {
      if (tail - head.t >= cfg.min && arrange3(notes, head, tail, { ...cfg, move: 1 })) return "existing";
    }
  }
  if (stream) {
    const high = span.mixShare >= 0.205 && span.mixPresence >= 0.75 && span.releaseContrast >= 0.43 && span.mixAttack >= 2.2;
    if (!high) return "no clean stream slot";
    const repaired = rephrase(notes, t, tail, span, cfg);
    if (repaired) return repaired;
    const j = at(notes, t), l = notes[j - 1]?.t ?? -Infinity, r = notes[j]?.t ?? Infinity;
    if (t - l < 0.043 || r - t < 0.043) return "crowded sustain attack";
    const head = { t, lane: -1 };
    if (arrange3(notes, head, tail, { ...cfg, move: 1, headsNear: true })) {
      notes.splice(j, 0, head);
      return "added";
    }
    return "no clean stream slot";
  }
  const i = at(notes, t);
  const before = notes[i - 1]?.t ?? -Infinity, after = notes[i]?.t ?? Infinity;
  if (span.confidence >= 0.75 && t - before >= spacing && after - t >= spacing) {
    const head = { t, lane: -1 };
    if (arrange3(notes, head, tail, cfg)) {
      notes.splice(i, 0, head);
      return "added";
    }
  }
  if (span.confidence >= 0.75) {
    const around = window(notes, t - 0.095, t + 0.095).filter((n) => !n.end && Math.abs(n.t - t) <= 0.095).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    for (const n of around) {
      const k = notes.indexOf(n), lower2 = notes[k - 1]?.t ?? -Infinity, upper = notes[k + 1]?.t ?? Infinity;
      if (lower2 === n.t || upper === n.t || t - lower2 < spacing || upper - t < spacing) continue;
      const old = n.t;
      n.t = t;
      if (arrange3(notes, n, tail, cfg)) return "retimed";
      n.t = old;
    }
  }
  return rephrase(notes, t, tail, span, cfg) ?? (close.length ? "lane conflict" : "no clear slot");
}
function assignMusicalHolds(chart, spans) {
  const cfg = RULES2[chart.difficulty], notes = chart.notes.map((n) => ({ ...n })), reserved = [];
  const log = [], evidenceRows = chart.notes;
  const musicalPeriod = 60 / Math.max(1, chart.bpm || 120);
  for (const span of [...spans].sort((a, b) => priority(b) - priority(a) || a.t - b.t)) {
    const t = round5(span.t), end = round5(Math.min(span.end, chart.duration - 0.055));
    const context = rowContext(evidenceRows, t, end, musicalPeriod);
    const musicalReason = needHold(span, context, t, end, musicalPeriod);
    let reason;
    if (span.confidence < cfg.conf) reason = "weak sustain";
    else if (end - t < Math.max(cfg.min, musicalPeriod * 0.25)) reason = "too short";
    else if (musicalReason) reason = musicalReason;
    const headGap = span.mixShare >= 0.34 && span.releaseContrast >= 0.5 && span.mixAttack >= 2.1 ? cfg.gap * 0.8 : cfg.gap;
    const safe = (start) => !reserved.some((h) => Math.abs(h.t - start) < headGap || start < h.end + 0.15 && end > h.t - 0.15);
    if (!reason) {
      if (!safe(t)) reason = "stronger neighboring sustain";
      else reason = place(notes, span, end, { ...cfg, min: Math.max(cfg.min, musicalPeriod * 0.25), safe }, DIFFICULTIES2[chart.difficulty].gap - 11e-4, context.dense);
    }
    if (["existing", "added", "retimed"].includes(reason)) {
      const hold = notes.find((n) => n.end === end && Math.abs(n.t - t) <= 0.096);
      if (!hold) throw Error("Missing committed hold");
      reserved.push({ t: hold.t, end: hold.end });
    }
    log.push({ t, end, pitch: span.pitch == null ? null : round5(span.pitch), confidence: round5(span.confidence), prominence: round5(span.prominence ?? 0), source: span.source ?? "mix", mixShare: span.mixShare == null ? null : round5(span.mixShare), mixPresence: span.mixPresence == null ? null : round5(span.mixPresence), releaseContrast: span.releaseContrast == null ? null : round5(span.releaseContrast), tonePersists: span.tonePersists == null ? null : round5(span.tonePersists), valleys: span.valleys ?? null, earlyBodyRatio: span.earlyBodyRatio == null ? null : round5(span.earlyBodyRatio), peakRows: context.peak, dense: context.dense, embedded: context.embedded, reason });
  }
  log.sort((a, b) => a.t - b.t);
  return { ...chart, version: VERSION5, notes, holdsReview: log };
}
function withGuide(mix, guide, rate, a) {
  if (guide.length !== mix.length) throw Error("The stem must be time-aligned to the original audio.");
  const anchored = detectSustains(guide, rate, a, { elastic: true, phrase: true });
  const independent = detectSustains(guide, rate, analyze2(guide, rate), { elastic: true, phrase: true });
  const detected = [...anchored, ...independent.filter((s) => !anchored.some((x) => Math.abs(x.t - s.t) < 0.11 && Math.min(x.end, s.end) > Math.max(x.t, s.t) + 0.17))];
  const spans = [];
  for (const s of detected) {
    let nearby2 = null;
    for (let i = at(a.peaks, s.t - 0.053); i < a.peaks.length && a.peaks[i].t <= s.t + 0.053; i++) {
      const p = a.peaks[i];
      if (!nearby2 || Math.abs(s.t - p.t) < Math.abs(s.t - nearby2.t)) nearby2 = p;
    }
    if (!nearby2 && (s.confidence < 0.75 || s.prominence < 0.23)) continue;
    spans.push({ ...s, t: nearby2?.t ?? s.t, source: "guide" });
  }
  return spans;
}
function combineContinuous(spans) {
  const retained = [];
  for (const s of spans) {
    const earlier = retained.find((p) => p.t < s.t - 0.028 && s.t < p.end - 0.2 && Math.abs(s.end - p.end) <= 0.125 && Math.abs(Math.log2(s.pitch / p.pitch)) < 0.35 && p.mixShare >= 0.09 && p.mixPresence >= 0.45 && p.releaseContrast >= 0.18);
    if (!earlier) retained.push(s);
  }
  return retained;
}
function generateMusicalHoldCharts(pcm, rate, guide = null) {
  const a = analyze2(pcm, rate), base = allCharts2(a);
  const spans = guide ? withGuide(pcm, guide, rate, a) : detectSustains(pcm, rate, a, { elastic: true, phrase: true });
  const evidence = combineContinuous(measureSustainsInMix(pcm, rate, spans));
  return Object.fromEntries(Object.entries(base).map(([k, c]) => [k, assignMusicalHolds(c, evidence)]));
}

// src/chart-holds-53.js
var VERSION6 = "pulse-four-musical-holds-53";
var round6 = (t) => Math.round(t * 1e3) / 1e3;
var GAP4 = 0.12;
var RULES3 = {
  easy: { min: 0.56, conf: 0.67, gap: 1.55, move: 0, finger: 0.215 },
  normal: { min: 0.43, conf: 0.64, gap: 1.12, move: 1, finger: 0.18 },
  hard: { min: 0.34, conf: 0.61, gap: 0.81, move: 2, finger: 0.149 },
  expert: { min: 0.34, conf: 0.59, gap: 0.65, move: 2, finger: 0.129 }
};
function at2(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = lo + hi >> 1;
    if (notes[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function window2(notes, start, end) {
  const out = [];
  for (let i = at2(notes, start - 4.1); i < notes.length && notes[i].t <= end; i++) {
    const n = notes[i];
    if ((n.end ?? n.t) >= start) out.push(n);
  }
  return out;
}
function collisions2(notes, lane, t, end, exclude, aliases = /* @__PURE__ */ new Map()) {
  return window2(notes, t - GAP4, end + GAP4).filter((n) => n !== exclude && (aliases.get(n) ?? n.lane) === lane && n.t < end + GAP4 - 1e-8 && (n.end ?? n.t) > t - GAP4 + 1e-8);
}
function arrange4(notes, head, tail, cfg) {
  let best = null;
  for (const lane of [0, 1, 2, 3]) {
    const blockers = collisions2(notes, lane, head.t, tail, head);
    if (blockers.length > cfg.move || blockers.some((n) => n.end || n.t === head.t)) continue;
    const moves = /* @__PURE__ */ new Map([[head, lane]]);
    let cost = 3 * blockers.length + (lane === head.lane ? 0 : 1);
    for (const n of blockers) {
      const legal = [0, 1, 2, 3].filter((l) => l !== lane && !collisions2(notes, l, n.t, n.t, n, moves).length).sort((a, b) => Math.abs(a - n.lane) - Math.abs(b - n.lane) || a - b);
      if (!legal.length) {
        cost = Infinity;
        break;
      }
      cost += 0.1 * Math.abs(legal[0] - n.lane);
      moves.set(n, legal[0]);
    }
    if (!Number.isFinite(cost)) continue;
    const siblings = window2(notes, head.t, tail).filter((n) => n !== head && (moves.get(n) ?? n.lane) === (lane ^ 1) && n.t >= head.t - 1e-3 && n.t < tail - 1e-3);
    if (siblings.some((n, i) => i > 0 && n.t - siblings[i - 1].t < cfg.finger - 1e-3)) continue;
    cost += siblings.length * 0.37;
    if (!best || cost < best.cost) best = { cost, moves };
  }
  if (!best || !Number.isFinite(best.cost)) return false;
  for (const [note, lane] of best.moves) note.lane = lane;
  head.end = tail;
  return true;
}
function priority2(span) {
  return 0.73 * span.confidence + 1.35 * (span.prominence ?? span.confidence * 0.5) + 0.07 * Math.log1p(span.attackStrength ?? 1) + 0.14 * Math.min(1.45, span.end - span.t);
}
function place2(notes, span, tail, cfg, spacing) {
  const t = round6(span.t);
  const close = window2(notes, t - 0.041, t + 0.041).filter((n) => Math.abs(n.t - t) <= 0.041 && !n.end).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
  for (const head of close) {
    if (tail - head.t >= cfg.min && arrange4(notes, head, tail, cfg)) return "existing";
  }
  const i = at2(notes, t);
  const before = notes[i - 1]?.t ?? -Infinity, after = notes[i]?.t ?? Infinity;
  if (span.confidence >= 0.75 && t - before >= spacing && after - t >= spacing) {
    const head = { t, lane: -1 };
    if (arrange4(notes, head, tail, cfg)) {
      notes.splice(i, 0, head);
      return "added";
    }
  }
  if (span.confidence >= 0.75) {
    const around = window2(notes, t - 0.095, t + 0.095).filter((n) => !n.end && Math.abs(n.t - t) <= 0.095).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    for (const n of around) {
      const k = notes.indexOf(n), lower2 = notes[k - 1]?.t ?? -Infinity, upper = notes[k + 1]?.t ?? Infinity;
      if (lower2 === n.t || upper === n.t || t - lower2 < spacing || upper - t < spacing) continue;
      const old = n.t;
      n.t = t;
      if (arrange4(notes, n, tail, cfg)) return "retimed";
      n.t = old;
    }
  }
  return close.length ? "lane conflict" : "no clear slot";
}
function assignMusicalHolds2(chart, spans) {
  const cfg = RULES3[chart.difficulty], notes = chart.notes.map((n) => ({ ...n })), reserved = [];
  const log = [];
  const musicalPeriod = 60 / Math.max(1, chart.bpm || 120);
  for (const span of [...spans].sort((a, b) => priority2(b) - priority2(a) || a.t - b.t)) {
    const t = round6(span.t), end = round6(Math.min(span.end, chart.duration - 0.055));
    let reason;
    if (span.confidence < cfg.conf) reason = "weak sustain";
    else if (end - t < Math.max(cfg.min, musicalPeriod * 0.25)) reason = "too short";
    else if (window2(notes, t, end).filter((n) => n.t >= t && n.t <= end).length / Math.max(0.35, end - t) > 7.8 && (span.prominence ?? 1) < 0.23 && span.confidence < 0.715) reason = "buried in dense tapping";
    else if (reserved.some((h) => Math.abs(h.t - t) < cfg.gap || t < h.end + 0.17 && end > h.t - 0.17)) reason = "stronger neighboring sustain";
    else reason = place2(notes, span, end, cfg, DIFFICULTIES2[chart.difficulty].gap - 11e-4);
    if (["existing", "added", "retimed"].includes(reason)) reserved.push({ t, end });
    log.push({ t, end, pitch: span.pitch == null ? null : round6(span.pitch), confidence: round6(span.confidence), prominence: round6(span.prominence ?? 0), source: span.source ?? "mix", reason });
  }
  log.sort((a, b) => a.t - b.t);
  return { ...chart, version: VERSION6, notes, holdsReview: log };
}
function withGuide2(mix, guide, rate, a) {
  if (guide.length !== mix.length) throw Error("The stem must be time-aligned to the original audio.");
  const anchored = detectSustains(guide, rate, a, { elastic: true });
  const independent = detectSustains(guide, rate, analyze2(guide, rate), { elastic: true });
  const detected = [...anchored, ...independent.filter((s) => !anchored.some((x) => Math.abs(x.t - s.t) < 0.11 && Math.min(x.end, s.end) > Math.max(x.t, s.t) + 0.17))];
  const spans = [];
  for (const s of detected) {
    let nearby2 = null;
    for (let i = at2(a.peaks, s.t - 0.053); i < a.peaks.length && a.peaks[i].t <= s.t + 0.053; i++) {
      const p = a.peaks[i];
      if (!nearby2 || Math.abs(s.t - p.t) < Math.abs(s.t - nearby2.t)) nearby2 = p;
    }
    if (!nearby2 && (s.confidence < 0.75 || s.prominence < 0.23)) continue;
    spans.push({ ...s, t: nearby2?.t ?? s.t, source: "guide" });
  }
  return spans;
}
function generateMusicalHoldCharts2(pcm, rate, guide = null) {
  const a = analyze2(pcm, rate), base = allCharts2(a);
  const spans = guide ? withGuide2(pcm, guide, rate, a) : detectSustains(pcm, rate, a, { elastic: true });
  return Object.fromEntries(Object.entries(base).map(([k, c]) => [k, assignMusicalHolds2(c, spans)]));
}

// src/chart-holds-54.js
var VERSION7 = "pulse-four-phrase-holds-54";
var round7 = (t) => Math.round(t * 1e3) / 1e3;
var GAP5 = 0.12;
var RULES4 = {
  easy: { min: 0.56, conf: 0.67, gap: 1.55, move: 0, finger: 0.215 },
  normal: { min: 0.43, conf: 0.64, gap: 1.12, move: 1, finger: 0.18 },
  hard: { min: 0.34, conf: 0.61, gap: 0.81, move: 2, finger: 0.149 },
  expert: { min: 0.34, conf: 0.59, gap: 0.65, move: 2, finger: 0.129 }
};
function at3(notes, t) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = lo + hi >> 1;
    if (notes[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
function window3(notes, start, end) {
  const out = [];
  for (let i = at3(notes, start - 4.1); i < notes.length && notes[i].t <= end; i++) {
    const n = notes[i];
    if ((n.end ?? n.t) >= start) out.push(n);
  }
  return out;
}
function collisions3(notes, lane, t, end, exclude, aliases = /* @__PURE__ */ new Map()) {
  return window3(notes, t - GAP5, end + GAP5).filter((n) => n !== exclude && (aliases.get(n) ?? n.lane) === lane && n.t < end + GAP5 - 1e-8 && (n.end ?? n.t) > t - GAP5 + 1e-8);
}
function arrange5(notes, head, tail, cfg) {
  let best = null;
  for (const lane of [0, 1, 2, 3]) {
    const blockers = collisions3(notes, lane, head.t, tail, head);
    if (blockers.length > cfg.move || blockers.some((n) => n.end || n.t === head.t)) continue;
    const moves = /* @__PURE__ */ new Map([[head, lane]]);
    const neighbors = window3(notes, head.t - 5, head.t + 5).filter((n) => n.end && n !== head).sort((a, b) => Math.abs(a.t - head.t) - Math.abs(b.t - head.t)).slice(0, 2);
    const repetition = neighbors.reduce((sum, n) => sum + (n.lane === lane ? 0.52 : n.lane >> 1 === lane >> 1 ? 0.13 : 0), 0);
    let cost = 3 * blockers.length + (lane === head.lane ? 0 : head.lane < 0 ? 0 : 1) + repetition;
    for (const n of blockers) {
      const legal = [0, 1, 2, 3].filter((l) => l !== lane && !collisions3(notes, l, n.t, n.t, n, moves).length).sort((a, b) => Math.abs(a - n.lane) - Math.abs(b - n.lane) || a - b);
      if (!legal.length) {
        cost = Infinity;
        break;
      }
      cost += 0.1 * Math.abs(legal[0] - n.lane);
      moves.set(n, legal[0]);
    }
    if (!Number.isFinite(cost)) continue;
    const siblings = window3(notes, head.t, tail).filter((n) => n !== head && (moves.get(n) ?? n.lane) === (lane ^ 1) && n.t >= head.t - 1e-3 && n.t < tail - 1e-3);
    if (siblings.some((n, i) => i > 0 && n.t - siblings[i - 1].t < cfg.finger - 1e-3)) continue;
    cost += siblings.length * 0.37;
    if (!best || cost < best.cost) best = { cost, moves };
  }
  if (!best || !Number.isFinite(best.cost)) return false;
  for (const [note, lane] of best.moves) note.lane = lane;
  head.end = tail;
  return true;
}
function priority3(span) {
  return 0.73 * span.confidence + 1.35 * (span.prominence ?? span.confidence * 0.5) + 0.07 * Math.log1p(span.attackStrength ?? 1) + 0.14 * Math.min(1.45, span.end - span.t);
}
function rowContext2(notes, t, end, period) {
  const local = window3(notes, t - 0.42, Math.min(end + 0.19, t + 1.25));
  const rows = [...new Set(local.map((n) => n.t))];
  const width = Math.min(0.73, Math.max(0.5, 1.22 * period));
  let left = 0, peak = 0;
  for (let i = 0; i < rows.length; i++) {
    while (rows[i] - rows[left] > width) left++;
    peak = Math.max(peak, i - left + 1);
  }
  const last = rows.filter((x) => x < t - 0.028).at(-1) ?? -Infinity;
  const next = rows.find((x) => x > t + 0.028) ?? Infinity;
  const continuity = Math.min(0.24, period * 0.5);
  return { peak, dense: peak >= 5, embedded: t - last <= continuity && next - t <= continuity };
}
function needHold2(span, context, t, end, period) {
  const hasEvidence = Number.isFinite(span.mixShare);
  const share = hasEvidence ? span.mixShare : span.prominence ?? 0;
  const presence = hasEvidence ? span.mixPresence : 1;
  if (share < 0.102 || presence < 0.45) return "not audible enough in the mix";
  if (!context.dense) return null;
  if (!context.embedded && share >= 0.184 && presence >= 0.65 && span.releaseContrast >= 0.29 && end - t >= Math.min(0.49, period * 0.86)) return null;
  const shortAndClear = share >= 0.39 && presence >= 0.88 && span.releaseContrast >= 0.65 && span.mixAttack >= 2.1;
  if (end - t < Math.max(0.49, period * 0.88) && !shortAndClear || share < 0.245 || presence < 0.77 || span.releaseContrast < 0.32 || span.mixAttack < 1.6) {
    return "preserve the tap phrase";
  }
  return null;
}
function place3(notes, span, tail, cfg, spacing, stream) {
  const t = round7(span.t);
  const close = window3(notes, t - 0.041, t + 0.041).filter((n) => Math.abs(n.t - t) <= 0.041 && !n.end).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
  for (const head of close) {
    if (tail - head.t >= cfg.min && arrange5(notes, head, tail, stream ? { ...cfg, move: 0 } : cfg)) return "existing";
  }
  if (stream && (span.mixShare ?? 0) >= 0.33 && span.releaseContrast >= 0.58 && cfg.move > 0) {
    for (const head of close) {
      if (tail - head.t >= cfg.min && arrange5(notes, head, tail, { ...cfg, move: 1 })) return "existing";
    }
  }
  if (stream) return "no clean stream slot";
  const i = at3(notes, t);
  const before = notes[i - 1]?.t ?? -Infinity, after = notes[i]?.t ?? Infinity;
  if (span.confidence >= 0.75 && t - before >= spacing && after - t >= spacing) {
    const head = { t, lane: -1 };
    if (arrange5(notes, head, tail, cfg)) {
      notes.splice(i, 0, head);
      return "added";
    }
  }
  if (span.confidence >= 0.75) {
    const around = window3(notes, t - 0.095, t + 0.095).filter((n) => !n.end && Math.abs(n.t - t) <= 0.095).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    for (const n of around) {
      const k = notes.indexOf(n), lower2 = notes[k - 1]?.t ?? -Infinity, upper = notes[k + 1]?.t ?? Infinity;
      if (lower2 === n.t || upper === n.t || t - lower2 < spacing || upper - t < spacing) continue;
      const old = n.t;
      n.t = t;
      if (arrange5(notes, n, tail, cfg)) return "retimed";
      n.t = old;
    }
  }
  return close.length ? "lane conflict" : "no clear slot";
}
function assignMusicalHolds3(chart, spans) {
  const cfg = RULES4[chart.difficulty], notes = chart.notes.map((n) => ({ ...n })), reserved = [];
  const log = [], evidenceRows = chart.notes;
  const musicalPeriod = 60 / Math.max(1, chart.bpm || 120);
  for (const span of [...spans].sort((a, b) => priority3(b) - priority3(a) || a.t - b.t)) {
    const t = round7(span.t), end = round7(Math.min(span.end, chart.duration - 0.055));
    const context = rowContext2(evidenceRows, t, end, musicalPeriod);
    const musicalReason = needHold2(span, context, t, end, musicalPeriod);
    let reason;
    if (span.confidence < cfg.conf) reason = "weak sustain";
    else if (end - t < Math.max(cfg.min, musicalPeriod * 0.25)) reason = "too short";
    else if (musicalReason) reason = musicalReason;
    else if (reserved.some((h) => Math.abs(h.t - t) < cfg.gap || t < h.end + 0.17 && end > h.t - 0.17)) reason = "stronger neighboring sustain";
    else reason = place3(notes, span, end, cfg, DIFFICULTIES2[chart.difficulty].gap - 11e-4, context.dense);
    if (["existing", "added", "retimed"].includes(reason)) reserved.push({ t, end });
    log.push({ t, end, pitch: span.pitch == null ? null : round7(span.pitch), confidence: round7(span.confidence), prominence: round7(span.prominence ?? 0), source: span.source ?? "mix", mixShare: span.mixShare == null ? null : round7(span.mixShare), mixPresence: span.mixPresence == null ? null : round7(span.mixPresence), releaseContrast: span.releaseContrast == null ? null : round7(span.releaseContrast), peakRows: context.peak, dense: context.dense, embedded: context.embedded, reason });
  }
  log.sort((a, b) => a.t - b.t);
  return { ...chart, version: VERSION7, notes, holdsReview: log };
}
function withGuide3(mix, guide, rate, a) {
  if (guide.length !== mix.length) throw Error("The stem must be time-aligned to the original audio.");
  const anchored = detectSustains(guide, rate, a, { elastic: true });
  const independent = detectSustains(guide, rate, analyze2(guide, rate), { elastic: true });
  const detected = [...anchored, ...independent.filter((s) => !anchored.some((x) => Math.abs(x.t - s.t) < 0.11 && Math.min(x.end, s.end) > Math.max(x.t, s.t) + 0.17))];
  const spans = [];
  for (const s of detected) {
    let nearby2 = null;
    for (let i = at3(a.peaks, s.t - 0.053); i < a.peaks.length && a.peaks[i].t <= s.t + 0.053; i++) {
      const p = a.peaks[i];
      if (!nearby2 || Math.abs(s.t - p.t) < Math.abs(s.t - nearby2.t)) nearby2 = p;
    }
    if (!nearby2 && (s.confidence < 0.75 || s.prominence < 0.23)) continue;
    spans.push({ ...s, t: nearby2?.t ?? s.t, source: "guide" });
  }
  return spans;
}
function generateMusicalHoldCharts3(pcm, rate, guide = null) {
  const a = analyze2(pcm, rate), base = allCharts2(a);
  const spans = guide ? withGuide3(pcm, guide, rate, a) : detectSustains(pcm, rate, a, { elastic: true });
  const evidence = measureSustainsInMix(pcm, rate, spans);
  return Object.fromEntries(Object.entries(base).map(([k, c]) => [k, assignMusicalHolds3(c, evidence)]));
}

// src/chart-worker.js
var previous = { exp2: chart_exp2_exports, exp3: chart_exp3_exports };
self.onmessage = ({ data }) => {
  try {
    const pcm = new Float32Array(data.pcm);
    if (["musical", "phrase", "audited"].includes(data.engine)) {
      self.postMessage({ charts: (data.engine === "audited" ? generateMusicalHoldCharts : data.engine === "phrase" ? generateMusicalHoldCharts3 : generateMusicalHoldCharts2)(pcm, data.rate, data.guide ? new Float32Array(data.guide) : null) });
    } else if (data.engine === "holds") {
      self.postMessage({ charts: generateHoldCharts(pcm, data.rate) });
    } else {
      const engine = Object.hasOwn(previous, data.engine) ? previous[data.engine] : chart_exports;
      self.postMessage({ charts: engine.allCharts(engine.analyze(pcm, data.rate)) });
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
