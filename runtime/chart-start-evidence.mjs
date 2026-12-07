const START_WINDOW = 2;

function rmsEnvelope(pcm, rate) {
  const block = Math.max(1, Math.round(0.005 * rate));
  const size = Math.min(pcm.length, Math.ceil((START_WINDOW + 0.18) * rate));
  const rms = new Float32Array(Math.ceil(size / block));
  for (let frame = 0; frame < rms.length; frame++) {
    let squares = 0;
    for (let i = frame * block; i < Math.min(size, (frame + 1) * block); i++) squares += pcm[i] ** 2;
    rms[frame] = Math.sqrt(squares / block);
  }
  return { rms, step: block / rate };
}

function quantileAt(rms, step, start, end, q) {
  const lo = Math.max(0, Math.ceil(start / step)), hi = Math.min(rms.length, Math.ceil(end / step));
  const frames = Array.from(rms.subarray(lo, Math.max(lo, hi))).sort((a, b) => a - b);
  return frames[Math.floor((frames.length - 1) * q)] ?? 0;
}

function tonalEvidence(pcm, rate, at) {
  // Check repeated waveform energy after the attack, independent of global tempo or track gain.
  const stride = Math.max(1, Math.round(rate / 9000));
  const first = Math.max(0, Math.round((at + 0.019) * rate));
  const last = Math.min(Math.floor((at + 0.061) * rate), pcm.length - 1);
  for (let lag = stride; lag < rate / 65; lag += stride) {
    if (lag < rate / 1500) continue;
    let xx = 0, yy = 0, xy = 0;
    for (let i = first + lag; i < last; i += stride) {
      const x = pcm[i], y = pcm[i - lag];
      xx += x * x;
      yy += y * y;
      xy += x * y;
    }
    const balance = Math.min(xx, yy) / Math.max(xx, yy);
    if (balance >= 0.4 && xy > 0.67 * Math.sqrt(xx * yy)) return true;
  }
  return false;
}

export function keepSupportedOpeningPeaks(peaks, pcm, rate) {
  if (!peaks.length || peaks[0].t >= START_WINDOW) return peaks;
  const { rms, step } = rmsEnvelope(pcm, rate);
  let musicalLevel = Infinity;
  return peaks.filter(peak => {
    const t = peak.t;
    if (t >= START_WINDOW) return true;
    const past = quantileAt(rms, step, t - 0.105, t - 0.032, 0.65);
    const boundaryBed = t < 0.035 ? quantileAt(rms, step, t + 0.105, t + 0.16, 0.55) : 0;
    const floor = Math.max(0.00012, past, boundaryBed);
    const attack = quantileAt(rms, step, t - 0.018, t + 0.024, 0.86);
    const body = quantileAt(rms, step, t + 0.012, t + 0.045, 0.51);
    const shortBody = quantileAt(rms, step, t - 0.009, t + 0.039, 0.72);
    const tail = quantileAt(rms, step, t + 0.030, t + 0.071, 0.51);
    // Flat noise and single-frame clicks don't establish an attack. A pitched body rescues quieter notes.
    const clearAttack = attack >= floor * 2.45 && (body >= Math.max(floor * 1.53, attack * 0.078) || shortBody >= Math.max(floor * 2.15, attack * 0.112));
    const pitchedAttack = !clearAttack && attack >= floor * 1.43 && tail > floor * 1.22 && tonalEvidence(pcm, rate, t);
    if (clearAttack || pitchedAttack) {
      musicalLevel = Math.min(musicalLevel, Math.max(floor * 1.22, body * 0.22));
      return true;
    }
    // Once music is established, preserve softer changes inside its continuing body, not after a dropout.
    if (floor >= musicalLevel && body >= musicalLevel && attack >= floor * 0.82) return true;
    return false;
  });
}
