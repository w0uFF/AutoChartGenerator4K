// In arrangements with clear attacks over a sustained bed, spectral peaks alone
// can queue notes on beating/reverb between attacks. Keep ambiguous passages on
// the previous path: low-dynamic mixes and unmetered passages need not be sparse.
function meanRange(envelope, first, last) {
  let sum = 0, n = 0;
  for (let i = Math.max(0, first); i <= Math.min(last, envelope.length - 1); i++) {
    sum += envelope[i];
    n++;
  }
  return n ? sum / n : 0;
}

function attackContrast(envelope, sample, dt) {
  const prior = meanRange(envelope, sample - Math.round(.066 / dt), sample - Math.round(.019 / dt));
  let after = 0;
  const span = Math.max(1, Math.round(.013 / dt));
  for (let i = sample; i <= sample + Math.round(.040 / dt); i += span) {
    after = Math.max(after, meanRange(envelope, i, i + span - 1));
  }
  return (after + 1e-6) / (prior + 1e-6);
}

export function markSustainRipples(peaks, envelope, highEnvelope, dt) {
  if (peaks.length < 10) return peaks;
  const clear = new Uint32Array(peaks.length + 1);
  const subdued = new Uint32Array(peaks.length + 1);
  const supported = new Uint8Array(peaks.length);
  const contrasts = new Float32Array(peaks.length);
  for (let i = 0; i < peaks.length; i++) {
    const p = peaks[i], frame = Math.round(p.t / dt);
    const rise = Math.max(attackContrast(envelope, frame, dt), attackContrast(highEnvelope, frame, dt));
    contrasts[i] = rise;
    const bands = p.bands.filter(value => value >= .55).length;
    supported[i] = Number(p.s >= 5.2 || rise >= 1.83 || (bands >= 3 && rise >= 1.57));
    clear[i + 1] = clear[i] + Number(p.s >= 4.5 && rise >= 2.2);
    subdued[i + 1] = subdued[i] + Number(!supported[i]);
  }
  let from = 0, through = 0;
  return peaks.map((p, i) => {
    if (p.t < 2 || supported[i]) return p;
    while (from < i && peaks[from].t < p.t - 5) from++;
    while (through < peaks.length && peaks[through].t <= p.t + 5) through++;
    const size = through - from;
    if (clear[through] - clear[from] < 4 || subdued[through] - subdued[from] < Math.max(5, size * .36)) return p;
    return { ...p, sustainContrast: contrasts[i] };
  });
}

export function rhythmEvidenceWeight(peak, difficulty, phaseSupport) {
  const rise = peak.sustainContrast;
  if (rise === undefined) return 1;
  // Strong/subtle attacks can be off-grid. A trusted subdivision rescues weaker
  // attacks, but may never create or move a note.
  const onPulse = phaseSupport >= .52;
  if (difficulty === "easy" || difficulty === "normal") return onPulse && rise >= 1.52 && peak.s >= 2.2 ? .72 : 0;
  if (difficulty === "hard") {
    return (rise >= 1.62 && peak.s >= 1.85) || (onPulse && rise >= 1.40 && peak.s >= 1.75) ? .76 : 0;
  }
  return (rise >= 1.44 && peak.s >= 1.62) || (onPulse && rise >= 1.22 && peak.s >= 1.55) ? .78 : 0;
}
