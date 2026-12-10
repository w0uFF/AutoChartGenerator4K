import {createFretHitEffects} from '../runtime/stage-hit-effects.mjs?v=1';
import {createGuitarScoring} from './scoring.mjs?v=990';
const bit = fret => 1 << fret;
const maskFor = frets => frets.reduce((mask,fret) => mask | bit(fret),0);

export function matchesFrets(target, held) {
  if (target.length !== 1) return held === maskFor(target);
  const fret = target[0];
  return (held >> fret) === 1;
}

export function createGuitarSession(chart, {window = .10, onEvent = () => {}} = {}) {
  const {notes, frets} = chart;
  const scoring=createGuitarScoring(chart.bpm);
  const hitEffects=createFretHitEffects(frets);
  let index = 0, held = 0, combo = 0, sustain = null, clock = -Infinity;
  let hits = 0, misses = 0, overstrums = 0, lostSustains = 0, bestCombo = 0;
  const emit = (type, details = {}) => onEvent({type,combo,...details});
  function advance(time) {
    if (!Number.isFinite(time) || time < clock) return false;
    clock = time;
    scoring.advance(time,sustain);
    if (sustain && time >= sustain.end) {
      emit('sustain-complete', {note: sustain});
      sustain = null;
    }
    while (index < notes.length && time - notes[index].t > window) {
      combo = 0;
      misses++;
      const note=notes[index++];
      scoring.miss(note);
      emit('miss',{note});
    }
    return true;
  }
  function eligible(time) {
    const note = notes[index];
    return note && Math.abs(time-note.t) <= window && matchesFrets(note.frets,held) ? note : null;
  }
  function accept(note,time,input) {
    if (sustain) {
      lostSustains++;
      emit('sustain-release',{note:sustain});
    }
    index++;
    hits++;
    combo++;
    bestCombo = Math.max(bestCombo,combo);
    scoring.hit(note);
    hitEffects.record(note.frets,time);
    sustain = note.end ? note : null;
    emit('hit',{note, time, offset:time-note.t, input});
  }
  function setFrets(mask,time) {
    if (!Number.isInteger(mask) || mask < 0 || mask >= (1 << frets) || !advance(time)) return;
    const previous = held;
    held = mask;
    if (previous === held) return;
    if (sustain && !matchesFrets(sustain.frets,held)) {
      lostSustains++;
      emit('sustain-release',{note:sustain});
      sustain = null;
    }
    const note = eligible(time);
    if (!note || matchesFrets(note.frets,previous)) return;
    if (note.kind === 'tap' || note.kind === 'hopo' && combo > 0) accept(note,time,'fret');
  }
  return {
    advance, setFrets,
    previewFrets(mask) {
      if(clock<0&&Number.isInteger(mask)&&mask>=0&&mask<(1<<frets))held=mask;
    },
    fret(fret,down,time) {
      if (!Number.isInteger(fret) || fret < 0 || fret >= frets) return;
      setFrets(down ? held | bit(fret) : held & ~bit(fret),time);
    },
    strum(time) {
      if (!advance(time)) return;
      const note = eligible(time);
      if (note) accept(note,time,'strum');
      else {
        combo = 0; overstrums++;
        const upcoming=notes[index];
        scoring.overstrum(upcoming&&Math.abs(time-upcoming.t)<=window?upcoming:null);
        emit('overstrum');
      }
    },
    boost(time) {
      if(!advance(time)||!scoring.boost())return false;
      emit('boost');
      return true;
    },
    whammy(value,time) { if(advance(time))scoring.whammy(value); },
    hitOpacity: hitEffects.opacity,
    openHitOpacity: hitEffects.openOpacity,
    state: () => ({index,held,combo,hits,misses,overstrums,lostSustains,bestCombo,sustain,...scoring.state()})
  };
}
