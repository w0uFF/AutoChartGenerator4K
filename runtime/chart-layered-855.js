import { markSustainRipples, rhythmEvidenceWeight } from "./chart-attack-evidence.mjs";
import { keepSupportedOpeningPeaks } from "./chart-start-evidence.mjs?v=851";
import { phraseCharts } from "./chart-patterns-855.mjs";
import { addHardAccents } from "./chart-hard-accents-854.mjs";
import { addRecoveredOpeningTaps, recoverOpeningAttacks } from "./chart-opening-recovery-855.mjs";
// src/onsets.js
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
function envelope(pcm, hop, frames, high = false) {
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
  const window2 = Math.round(0.18 / dt);
  return Float32Array.from(signal, (x, i) => {
    const a = Math.max(0, i - window2), b = Math.min(signal.length, i + window2 + 1);
    const local = (prefix[b] - prefix[a] - x) / Math.max(1, b - a - 1);
    return Math.max(0, x - Math.max(floor, 1.65 * local)) / (floor + 0.8 * local);
  });
}
function refine(f, rms, dt, window2) {
  const lo = Math.max(0, f - Math.round(window2[0] / dt)), hi = Math.min(rms.length - 1, f + Math.round(window2[1] / dt));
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
  const highRms = envelope(pcm, hop, frames, true);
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
  const raw = [], rejected = [];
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
      const window2 = Math.max(1, Math.round(0.02 / dt));
      const a = rms[Math.max(0, i - window2)], b = rms[Math.min(frames - 1, i + window2)];
      if (b - a < Math.max(15e-4, a * 0.1)) {
        if (i * dt <= 12 && s >= 2.15) {
          const t = refine(i, rms, dt, band === 0 ? [0.024, 0.038] : [0.022, 0.027]);
          rejected.push({t,s,band,bands,absoluteRise:b-a,relativeRise:(b-a)/Math.max(a, .00012)});
        }
        continue;
      }
    }
    const t = band >= 3 ? refine(i, highRms, dt, [0.016, 0.018]) : refine(i, rms, dt, band === 0 ? [0.024, 0.038] : [0.022, 0.027]);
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
  const accepted = markSustainRipples(keepSupportedOpeningPeaks(peaks, pcm, rate), rms, highRms, dt);
  return { peaks: accepted, opening: recoverOpeningAttacks(accepted,rejected), activation, dt, duration: pcm.length / rate };
}

// src/chart-exp3.js
var VERSION = "pulse-four-transient-851";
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
  const { peaks, opening, activation, dt, duration } = detectOnsets(pcm, rate);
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
  return { duration, bpm: Math.round(600 / ref.period) / 10, period: ref.period, phase: ref.phase, confidence: ref.confidence, peaks, opening, sections };
}
function select(analysis, cfg, inherited, difficulty) {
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
    const weight = rhythmEvidenceWeight(p, difficulty, grid);
    if (!weight) continue;
    const merit = (Math.log1p(p.s) - Math.log1p(cfg.min) + 0.08 + cfg.anchor * grid) * weight;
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
function allCharts(analysis) {
  const results = {}, selection = {};
  let selected = [];
  for (const [difficulty, cfg] of Object.entries(DIFFICULTIES)) {
    selected = select(analysis, cfg, selected, difficulty);
    selection[difficulty] = selected;
  }
  selection.easy = thinEasy(selection.easy, selection.normal);
  for (const [difficulty, cfg] of Object.entries(DIFFICULTIES)) {
    results[difficulty] = {
      version: VERSION,
      difficulty,
      duration: round(analysis.duration),
      bpm: analysis.bpm,
      confidence: round(analysis.confidence),
      notes: arrange(selection[difficulty], cfg)
    };
  }
  return results;
}

// src/sustain.js
var clamp = (x, a, b) => Math.min(b, Math.max(a, x));
var MAX_PEAKS = 12;
var STEP = 0.018;
var MIN_LENGTH = 0.34;
var MAX_LENGTH = 4;
var median = (xs) => {
  const values = [...xs].sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] || 0;
};
function fftPlan2(n) {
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
  const window2 = Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
  const power = new Float64Array(maxBin + 2), fft = fftPlan2(n);
  const ranked = new Float64Array(MAX_PEAKS), bins = new Uint16Array(MAX_PEAKS);
  let check = 0;
  for (let f = 0; f < frames; f++) {
    const time = f * dt;
    while (check < onsets.length && onsets[check].t < time - MAX_LENGTH - 0.18) check++;
    if (check >= onsets.length || onsets[check].t > time + 0.18) continue;
    const start = f * hop - n / 2;
    for (let i = 0; i < n; i++) re[i] = (pcm[start + i] || 0) * window2[i];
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
      const offset = clamp(0.5 * (a - c) / (a - 2 * b + c || -1), -0.5, 0.5);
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
  const at3 = (x) => Math.round(x / track.dt), seeds = [];
  for (const delta of [0.068, 0.106, 0.145, 0.181]) {
    const f = at3(t + delta), base = f * MAX_PEAKS;
    for (let i = 0; f < track.frames && i < 7; i++) {
      const hz = track.freq[base + i];
      if (hz < 70 || hz > 1320 || seeds.some((p) => Math.abs(p - hz) < Math.max(3, hz * 0.019))) continue;
      seeds.push(hz);
    }
  }
  let best = null;
  const candidates = [];
  for (const pitch of seeds) {
    const post = [0.068, 0.106, 0.144, 0.182].map((d) => centeredSupport(track, at3(t + d), pitch, wide));
    const valid = post.filter((x) => x.base > 0 && (x.ratio >= 0.25 || x.partials >= 2 && x.ratio >= (layers ? 0.098 : 0.145)));
    if (valid.length < 3) continue;
    const power = median(valid.map((x) => x.power));
    const arrival = Math.max(centeredSupport(track, at3(t + 0.018), pitch, wide).power, centeredSupport(track, at3(t + 0.036), pitch, wide).power);
    if (arrival < power * 0.3) continue;
    const recent = median([-0.126, -0.09, -0.054].map((d) => centeredSupport(track, at3(t + d), pitch, wide).power));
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
      const confidence = clamp(0.45 * seed.ratio + 0.28 * tail.continuity + 0.18 * Math.min(1, Math.log(seed.rise) / 2) + 0.09, 0, 1);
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
function tonalAmplitude(pcm, rate, at3, hz, window2) {
  if (!(hz > 55)) return 0;
  const n = window2.length, start = Math.round(at3 * rate - n / 2);
  let best = 0;
  for (const ratio of [0.974, 1, 1.026]) {
    const angle = 2 * Math.PI * hz * ratio / rate, d = Math.cos(angle), e = Math.sin(angle);
    let s = 0, c = 1, x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const v = (pcm[start + i] || 0) * window2[i];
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
  const size = Math.round(rate * 0.076), window2 = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (size - 1)));
  const power = (t, f) => tonalAmplitude(pcm, rate, t, f, window2);
  const shortSize = Math.round(rate * 0.065);
  const shortWindow = Float64Array.from({ length: shortSize }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (shortSize - 1)));
  return sorted.map((s) => {
    const len = s.end - s.t;
    const finalHz = s.pitchEnd ?? s.pitch;
    const levels2 = [];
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
      if (q.ratio >= p.ratio) levels2.push(q.ratio);
      else levels2.push(p.ratio);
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
      mixShare: median(levels2),
      mixPresence: levels2.filter((x) => x >= 0.111).length / levels2.length,
      releaseContrast: clamp(1 - afterTail / (beforeTail + noise), -1, 1),
      mixAttack: onsetAfter / (onsetBefore + noise)
    };
  });
}
var readExperimentalRidges = spectralRidges;

// src/hold-rephrase.js
var GAP = 0.12;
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
    if (outsideBefore[lane] > held.t - GAP + EPS || outsideAfter[lane] < held.end + GAP - EPS) continue;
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
          if (l === lane && t >= held.t - GAP + EPS && t <= held.end + GAP - EPS) return false;
          if (l >> 1 === hand && Math.abs(t - held.t) < 0.047) return false;
          const guard = l === (lane ^ 1) && t >= held.t && t <= held.end ? cfg.finger : GAP;
          return t - p2.last[l] >= guard - 1e-3 && outsideAfter[l] - t >= GAP - 1e-3;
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
var VERSION2 = "pulse-four-audited-holds-55";
var round2 = (t) => Math.round(t * 1e3) / 1e3;
var GAP2 = 0.12;
var RULES = {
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
  return window(notes, t - GAP2, end + GAP2).filter((n) => n !== exclude && (aliases.get(n) ?? n.lane) === lane && n.t < end + GAP2 - 1e-8 && (n.end ?? n.t) > t - GAP2 + 1e-8);
}
function arrange2(notes, head, tail, cfg) {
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
  const t = round2(span.t);
  const close = window(notes, t - 0.041, t + 0.041).filter((n) => Math.abs(n.t - t) <= 0.041 && !n.end).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
  for (const head of close) {
    if (tail - head.t >= cfg.min && arrange2(notes, head, tail, stream ? { ...cfg, move: 0 } : cfg)) return "existing";
  }
  if (stream && (span.mixShare ?? 0) >= 0.33 && span.releaseContrast >= 0.58 && cfg.move > 0) {
    for (const head of close) {
      if (tail - head.t >= cfg.min && arrange2(notes, head, tail, { ...cfg, move: 1 })) return "existing";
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
    if (arrange2(notes, head, tail, { ...cfg, move: 1, headsNear: true })) {
      notes.splice(j, 0, head);
      return "added";
    }
    return "no clean stream slot";
  }
  const i = at(notes, t);
  const before = notes[i - 1]?.t ?? -Infinity, after = notes[i]?.t ?? Infinity;
  if (span.confidence >= 0.75 && t - before >= spacing && after - t >= spacing) {
    const head = { t, lane: -1 };
    if (arrange2(notes, head, tail, cfg)) {
      notes.splice(i, 0, head);
      return "added";
    }
  }
  if (span.confidence >= 0.75) {
    const around = window(notes, t - 0.095, t + 0.095).filter((n) => !n.end && Math.abs(n.t - t) <= 0.095).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    for (const n of around) {
      const k = notes.indexOf(n), lower = notes[k - 1]?.t ?? -Infinity, upper = notes[k + 1]?.t ?? Infinity;
      if (lower === n.t || upper === n.t || t - lower < spacing || upper - t < spacing) continue;
      const old = n.t;
      n.t = t;
      if (arrange2(notes, n, tail, cfg)) return "retimed";
      n.t = old;
    }
  }
  return rephrase(notes, t, tail, span, cfg) ?? (close.length ? "lane conflict" : "no clear slot");
}
function assignMusicalHolds(chart, spans) {
  const cfg = RULES[chart.difficulty], notes = chart.notes.map((n) => ({ ...n })), reserved = [];
  const log = [], evidenceRows = chart.notes;
  const musicalPeriod = 60 / Math.max(1, chart.bpm || 120);
  for (const span of [...spans].sort((a, b) => priority(b) - priority(a) || a.t - b.t)) {
    const t = round2(span.t), end = round2(Math.min(span.end, chart.duration - 0.055));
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
      else reason = place(notes, span, end, { ...cfg, min: Math.max(cfg.min, musicalPeriod * 0.25), safe }, DIFFICULTIES[chart.difficulty].gap - 11e-4, context.dense);
    }
    if (["existing", "added", "retimed"].includes(reason)) {
      const hold = notes.find((n) => n.end === end && Math.abs(n.t - t) <= 0.096);
      if (!hold) throw Error("Missing committed hold");
      reserved.push({ t: hold.t, end: hold.end });
    }
    log.push({ t, end, pitch: span.pitch == null ? null : round2(span.pitch), confidence: round2(span.confidence), prominence: round2(span.prominence ?? 0), source: span.source ?? "mix", mixShare: span.mixShare == null ? null : round2(span.mixShare), mixPresence: span.mixPresence == null ? null : round2(span.mixPresence), releaseContrast: span.releaseContrast == null ? null : round2(span.releaseContrast), tonePersists: span.tonePersists == null ? null : round2(span.tonePersists), valleys: span.valleys ?? null, earlyBodyRatio: span.earlyBodyRatio == null ? null : round2(span.earlyBodyRatio), peakRows: context.peak, dense: context.dense, embedded: context.embedded, reason });
  }
  log.sort((a, b) => a.t - b.t);
  return { ...chart, version: VERSION2, notes, holdsReview: log };
}
function withGuide(mix, guide, rate, a) {
  if (guide.length !== mix.length) throw Error("The stem must be time-aligned to the original audio.");
  const anchored = detectSustains(guide, rate, a, { elastic: true, phrase: true });
  const independent = detectSustains(guide, rate, analyze(guide, rate), { elastic: true, phrase: true });
  const detected = [...anchored, ...independent.filter((s) => !anchored.some((x) => Math.abs(x.t - s.t) < 0.11 && Math.min(x.end, s.end) > Math.max(x.t, s.t) + 0.17))];
  const spans = [];
  for (const s of detected) {
    let nearby = null;
    for (let i = at(a.peaks, s.t - 0.053); i < a.peaks.length && a.peaks[i].t <= s.t + 0.053; i++) {
      const p = a.peaks[i];
      if (!nearby || Math.abs(s.t - p.t) < Math.abs(s.t - nearby.t)) nearby = p;
    }
    if (!nearby && (s.t < 2 || s.confidence < 0.75 || s.prominence < 0.23)) continue;
    spans.push({ ...s, t: nearby?.t ?? s.t, source: "guide" });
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
function generateMusicalHoldCharts(pcm, rate, guide = null, a = analyze(pcm, rate)) {
  const base = allCharts(a);
  const spans = guide ? withGuide(pcm, guide, rate, a) : detectSustains(pcm, rate, a, { elastic: true, phrase: true });
  const evidence = combineContinuous(measureSustainsInMix(pcm, rate, spans));
  return Object.fromEntries(Object.entries(base).map(([k, c]) => [k, assignMusicalHolds(c, evidence)]));
}

// src/chart-holds-experimental.js
var EXPERIMENTAL_HOLD_VERSION = "pulse-four-layered-holds-855";
var levels = {
  easy: { finger: 0.215, gap: 2.6, min: 0.95, per: 17, interior: 0, sideGap: 0.38 },
  normal: { finger: 0.18, gap: 2, min: 0.82, per: 12, interior: 1, sideGap: 0.265 },
  hard: { finger: 0.149, gap: 1.55, min: 0.68, per: 8, interior: 2 },
  expert: { finger: 0.129, gap: 1.3, min: 0.6, per: 8, interior: 2 }
};
var round3 = (x) => Math.round(x * 1e3) / 1e3;
var median2 = (values) => {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};
var at2 = (notes, t) => {
  let a = 0, b = notes.length;
  while (a < b) {
    const m = a + b >> 1;
    if (notes[m].t < t) a = m + 1;
    else b = m;
  }
  return a;
};
var binRadius = 0.101;
function nearLayer(tr, frame, pitch) {
  if (frame < 0 || frame >= tr.frames || !tr.total[frame]) return { power: 0, share: 0 };
  const stride = tr.freq.length / tr.frames, row = frame * stride;
  let power = 0;
  for (let j = 0; j < stride; j++) {
    const hz = tr.freq[row + j];
    if (!hz) break;
    if (Math.abs(Math.log2(hz / pitch)) <= binRadius) power += tr.amp[row + j];
  }
  return { power, share: power / tr.total[frame] };
}
function layerCandidate(tr, onset, pitch, duration) {
  const frame = (t) => Math.round(t / tr.dt);
  const start = frame(onset.t), end = Math.min(tr.frames - 1, frame(onset.t + 2.7));
  const sample = (f) => nearLayer(tr, f, pitch), noise = tr.n ** 2 * 1e-7;
  const prior = median2(Array.from({ length: 11 }, (_, i) => sample(start - i - 3).power));
  const body = Array.from({ length: Math.min(Math.round(0.54 / tr.dt), end - start) }, (_, i) => sample(start + i + 2));
  if (body.length < 16) return null;
  const ref = median2(body.map((x) => x.power));
  const bodyShare = median2(body.map((x) => x.share));
  const attack = body.slice(0, Math.round((onset.s >= 8 ? 0.27 : 0.126) / tr.dt)).reduce((max, x) => Math.max(max, x.power), 0);
  if (ref < Math.max(noise * 11, prior * 2.7) || bodyShare < 0.062 || attack < ref * 0.72) return null;
  if (pitch > 1600) {
    const first = start + Math.round(0.09 / tr.dt), count = Math.round(0.48 / tr.dt);
    let paired = 0;
    for (let f = first; f < first + count; f++) {
      const linked = Math.max(...[0.5, 2 / 3, 1 / 3].map((scale) => nearLayer(tr, f, pitch * scale).share));
      if (linked >= 0.015) paired++;
    }
    if (paired / count < 0.36) return null;
  }
  const floor = Math.max(noise * 3.5, ref * 0.105, prior * 0.8);
  const good = (x) => x.power >= floor && x.share >= 0.025;
  let last = start + 2, misses = 0, usable = 0;
  const stop = Math.round(0.145 / tr.dt);
  for (let f = start + 2; f <= end; f++) {
    if (good(sample(f))) {
      last = f;
      misses = 0;
      usable++;
    } else if (++misses >= stop) break;
  }
  const length = (last - start) * tr.dt;
  if (length < 0.58 || last >= end - stop || usable / Math.max(1, last - start - 1) < 0.7) return null;
  const endTime = Math.min(duration - 0.055, last * tr.dt + 0.018);
  const after = median2(Array.from({ length: 5 }, (_, i) => sample(last + i + 4).power));
  if (after > Math.max(noise * 1.5, ref * 0.245)) return null;
  const mid = median2(body.map((x) => x.share));
  return { t: round3(onset.t), end: round3(endTime), pitch: round3(pitch), weight: Math.log1p(ref / (prior + noise)) * 0.27 + mid * 3 + Math.min(length, 1.65) * 0.82 + 0.95 * Math.log1p(onset.s) };
}
function recoverAttackLayers(pcm, rate, analysis) {
  const onsets = analysis.peaks.filter((o) => o.s >= 4.5 && o.t < analysis.duration - 0.64);
  if (!onsets.length) return [];
  const tr = readExperimentalRidges(pcm, rate, onsets), stride = tr.freq.length / tr.frames;
  return onsets.flatMap((onset, index) => {
    const bright = onset.s >= 8 && !onsets.slice(index + 1, index + 7).some((next) => next.t - onset.t <= 0.26 && next.s >= 0.65 * onset.s);
    const seeds = [];
    for (const delta of bright ? [0.039, 0.08, 0.116, 0.16, 0.202, 0.253, 0.293] : [0.039, 0.08, 0.116, 0.16, 0.202, 0.253]) {
      const f = Math.round((onset.t + delta) / tr.dt);
      for (let j = 0; f < tr.frames && j < 7; j++) {
        const pitch = tr.freq[f * stride + j];
        if (pitch < 140 || pitch > (bright ? 2800 : 1600) || seeds.some((p) => Math.abs(Math.log2(p / pitch)) < 0.052)) continue;
        seeds.push(pitch);
      }
    }
    const picked = seeds.map((s) => layerCandidate(tr, onset, s, analysis.duration)).filter(Boolean).sort((a, b) => b.weight - a.weight);
    return picked.length ? [picked[0]] : [];
  });
}
function thinSideTaps(notes, head, end, gap, strengthAt = () => 0) {
  if (!gap) return notes;
  const inside = [], outside = [];
  for (const n of notes) {
    if (n.t >= head.t - 1e-3 && n.t < end - 1e-3) {
      if (inside.at(-1)?.t !== n.t) inside.push(n);
    } else outside.push(n);
  }
  const score = [0], choose = [];
  for (let i = 0; i < inside.length; i++) {
    const n = inside[i], prior = at2(inside, n.t - gap + 1e-5);
    const a = score[i], b = score[prior] + 1 + 0.52 * Math.log1p(Math.max(0, strengthAt(n.t)));
    choose[i] = b > a ? prior : -1;
    score.push(Math.max(a, b));
  }
  for (let cursor = inside.length; cursor > 0; ) {
    const i = cursor - 1, prev = choose[i];
    if (prev < 0) cursor--;
    else {
      outside.push(inside[i]);
      cursor = prev;
    }
  }
  return outside.sort((a, b) => a.t - b.t);
}
function addLayeredHolds(chart, candidates, strengthAt) {
  const cfg = levels[chart.difficulty], notes = chart.notes.map((n) => ({ ...n }));
  if (!cfg) return { ...chart, version: EXPERIMENTAL_HOLD_VERSION, notes };
  const added = [], stableHolds = notes.filter((n) => n.end);
  const playLimit = Math.max(1, Math.floor(chart.duration / cfg.per));
  for (const candidate of [...candidates].sort((a, b) => b.weight - a.weight || a.t - b.t)) {
    if (added.length >= playLimit || candidate.end - candidate.t < cfg.min) continue;
    const t = candidate.t, end = candidate.end;
    if ([...stableHolds, ...added].some((h) => Math.abs(h.t - t) < cfg.gap || h.t < end + 0.16 && h.end > t - 0.16)) continue;
    const first = at2(notes, t - 0.16), last = at2(notes, end + 0.161), local = notes.slice(first, last);
    const closest = local.filter((n) => !n.end && Math.abs(n.t - t) <= 0.042).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t));
    const head = closest[0];
    if (!head || end - head.t < cfg.min || local.some((n) => n.end)) continue;
    if (local.filter((n) => n !== head && n.t > head.t && n.t < end).length < cfg.interior) continue;
    const before = Array(4).fill(-Infinity), after = Array(4).fill(Infinity);
    for (let i = first - 1; i >= 0; i--) {
      const n = notes[i];
      if (before[n.lane] === -Infinity) before[n.lane] = Math.max(n.t, n.end ?? n.t);
      if (before.every(Number.isFinite)) break;
    }
    for (let i = last; i < notes.length; i++) {
      const n = notes[i];
      if (after[n.lane] === Infinity) after[n.lane] = n.t;
      if (after.every(Number.isFinite)) break;
    }
    const taps = local.filter((n) => n !== head), retained = thinSideTaps(taps, head, end, cfg.sideGap, strengthAt);
    const result = assignReservedLane(retained, { ...head, end }, cfg, before, after);
    if (!result) continue;
    for (const row of result.rows) row.original.lane = row.lane;
    head.lane = result.hold.lane;
    head.end = end;
    if (retained.length !== taps.length) notes.splice(first, last - first, ...[head, ...retained].sort((a, b) => a.t - b.t || a.lane - b.lane));
    added.push(head);
  }
  return { ...chart, version: EXPERIMENTAL_HOLD_VERSION, notes };
}
function generateLayeredHoldCharts(pcm, rate, guide = null) {
  const analysis = analyze(pcm, rate);
  const stable = generateMusicalHoldCharts(pcm, rate, guide, analysis);
  const candidates = recoverAttackLayers(pcm, rate, analysis);
  const strengthAt = (t) => {
    let strength = 0;
    for (let i = at2(analysis.peaks, t - 0.035); i < analysis.peaks.length && analysis.peaks[i].t <= t + 0.035; i++) strength = Math.max(strength, analysis.peaks[i].s);
    return strength;
  };
  const charts = Object.fromEntries(Object.entries(stable).map(([k, chart]) => [k, addLayeredHolds(chart, candidates, strengthAt)]));
  const phrased = phraseCharts(charts, analysis.peaks);
  phrased.hard = addHardAccents(phrased.hard, analysis.peaks, phrased.expert);
  phrased.hard = addRecoveredOpeningTaps(phrased.hard, analysis.opening);
  phrased.expert = addRecoveredOpeningTaps(phrased.expert, analysis.opening);
  return phrased;
}

// src/chart-worker-layered.js
self.onmessage = ({ data }) => {
  try {
    const pcm = new Float32Array(data.pcm);
    const guide = data.guide ? new Float32Array(data.guide) : null;
    self.postMessage({ charts: generateLayeredHoldCharts(pcm, data.rate, guide) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};

export { generateLayeredHoldCharts };
