import {markPowerPhrases} from './scoring.mjs?v=990';
const profiles = {
  easy:   {gap: .40, chord: Infinity, span: 1, ho: false, tap: false},
  normal: {gap: .26, chord: 8, span: 1, ho: false, tap: false},
  hard:   {gap: .15, chord: 6, span: 2, ho: true, tap: false},
  expert: {gap: .09, chord: 4, span: 2, ho: true, tap: true}
};

const motifs = [[0,1,2,1], [1,2,1,0], [0,0,1,2], [2,1,0,1]];
const rounded = value => Math.round(value * 1000) / 1000;

export function generateGuitarChart(charts, {frets = 5, difficulty = 'normal'} = {}) {
  const profile = profiles[difficulty];
  const chart = charts?.[difficulty];
  if (![4,5].includes(frets) || !Object.hasOwn(profiles, difficulty) ||
      !Array.isArray(chart?.notes) || !(chart.duration > 0) || !Number.isFinite(chart.duration))
    throw new Error('No valid guitar chart source.');
  const bpm = chart.bpm >= 45 && chart.bpm <= 280 ? chart.bpm : 120;
  const beat = 60 / bpm;
  const source = chart.notes.filter(n => n && Number.isFinite(n.t) && n.t >= 0 && n.t < chart.duration)
    .sort((a,b) => a.t - b.t);
  const groups = [];
  for (const n of source) {
    const current = groups.at(-1);
    // Merge simultaneous 4K attacks, not successive notes in a fast phrase.
    if (current && n.t - current.t <= .014) current.notes.push(n);
    else groups.push({t:n.t, notes:[n]});
  }
  const attacks = [];
  for (const group of groups)
    if (!attacks.length || group.t - attacks.at(-1).t >= profile.gap) attacks.push(group);

  const practice = new Set();
  if (frets === 5 && difficulty === 'easy') {
    // At most one deliberate practice space per eight bars. Keep the attack on the music.
    let nextPractice = (attacks[0]?.t ?? 0) + 16*beat;
    for (let i=2; i<attacks.length-3; i++) {
      const t = attacks[i].t;
      if (t < nextPractice) continue;
      if (t-attacks[i-2].t < .61 || attacks[i+2].t-t < .61) continue;
      practice.add(t);
      if (attacks[i+1].t-t < .61) attacks.splice(i+1,1);
      if (t-attacks[i-1].t < .61) attacks.splice(--i,1);
      nextPractice = t + 32*beat;
    }
  }

  const notes = [];
  let phrase = 0, phraseStep = 0, phraseStart = attacks[0]?.t ?? 0;
  let lastOrange = -Infinity, lastChord = -Infinity, legatoRun = 0;
  for (let i=0; i<attacks.length; i++) {
    const {t, notes: original} = attacks[i];
    const prev = notes.at(-1);
    const gap = t - (prev?.t ?? -Infinity);
    const nextGap = (attacks[i+1]?.t ?? chart.duration) - t;
    if (i && (gap >= Math.max(.60,1.5*beat) || t - phraseStart >= 8*beat)) {
      phrase++; phraseStep = 0; phraseStart = t;
    }
    const motif = motifs[phrase % motifs.length];
    const base = (Math.floor(phrase / 2) % 2);
    let fret = motif[phraseStep % motif.length] + base;
    const orange = frets === 5 && (difficulty === 'easy'
      ? practice.has(t) && gap >= .60 && nextGap >= .60
      : difficulty === 'normal'
        ? phraseStep >= 3 && phraseStep % 4 === 3 && gap >= .31 && lastOrange + 3*beat <= t
        : phrase % 3 !== 0 && (phraseStep % 4 === 2 || phraseStep % 4 === 3));
    if (orange) fret = 4;
    if (difficulty === 'easy' && practice.has(attacks[i+1]?.t)) fret = Math.max(2,fret);
    if (difficulty === 'easy' && prev?.frets[0] === 4) fret = Math.max(2,fret);
    if (prev?.frets.length && Math.abs(fret - prev.frets.at(-1)) > profile.span && gap < .62)
      fret = prev.frets.at(-1) + Math.sign(fret-prev.frets.at(-1))*profile.span;
    if (difficulty === 'easy' && frets === 5 && !orange && fret === 4) fret = 3;
    if (fret === 4) lastOrange = t;
    const chord = original.length > 1 && phraseStep > 0 && gap >= .23 && i-lastChord >= profile.chord;
    const open = frets === 5 && profile.tap && phraseStep === 0 && phrase % 4 === 3 && gap >= .32;
    const positions = open ? [] : chord ? [Math.max(0, fret - 1), Math.max(1,fret)] : [fret];
    if (chord && !open) lastChord = i;
    const end = Math.min(t+4, attacks[i+1] ? attacks[i+1].t - .045 : chart.duration, chart.duration,
      ...original.map(n=>Number.isFinite(n.end) ? n.end : t));
    const legato = profile.ho && positions.length === 1 && prev?.frets.length === 1
      && positions[0] !== prev.frets[0] && gap <= Math.min(.25,beat*.52)
      && !prev.end && phraseStep > 0 && legatoRun < (difficulty === 'expert' ? 7 : 4);
    const note = {t, frets: positions, kind: legato ? (profile.tap && phrase % 5 === 4 ? 'tap' : 'hopo') : 'strum'};
    if (end - t >= .32) note.end = rounded(end);
    notes.push(note);
    legatoRun = legato ? legatoRun+1 : 0;
    phraseStep++;
  }
  return {version:'wuffhero-2',frets,difficulty,bpm,duration:chart.duration,notes:markPowerPhrases(notes,bpm)};
}
