import {GAMEPLAY_MODIFIERS,gameplayModifier} from './gameplay-modifiers.js';

export const WINDOWS=[['Marvelous',.025,1000],['Perfect',.050,950],['Great',.085,750],['Good',.120,450],['Bad',.160,150]];
export const JUDGES=[...WINDOWS.map(x=>x[0]),'Miss'];
const MISS_WINDOW = WINDOWS.at(-1)[1];
export const HOLD_RELEASE_GRACE = .075;
export const HOLD_REGRIP_GRACE = .14;

const windowsByModifier=Object.fromEntries(Object.values(GAMEPLAY_MODIFIERS).map(({id,windowScale})=>[
  id, windowScale===1?WINDOWS:WINDOWS.map(([judge,width,points])=>[judge,width*windowScale,points])
]));

export class JudgeEngine {
  #windows;
  #missWindow;

  constructor(chart,{modifier}={}) {
    const id=gameplayModifier(modifier);
    this.#windows=windowsByModifier[id];
    this.#missWindow=id==='standard'?MISS_WINDOW:this.#windows.at(-1)[1];
    this.notes = chart.notes.map(n => ({ ...n, state: 0 }));
    this.lanes = Array.from({ length: 4 }, (_, i) => this.notes.filter(n => n.lane === i));
    this.cursors = [0, 0, 0, 0];
    this.holds = [null, null, null, null];
    this.counts = Object.fromEntries(JUDGES.map(j => [j, 0]));
    this.combo = 0; this.maxCombo = 0; this.points = 0; this.done = 0;
    this.offsets = []; this.events = []; this.completedHolds = 0;
  }

  apply(n, j, p, delta, holdTail = false) {
    n.state = 1;
    this.counts[j]++; this.done++; this.points += p;
    if (j === 'Miss' || j === 'Bad') this.combo = 0;
    else { this.combo++; this.maxCombo = Math.max(this.combo, this.maxCombo); }
    if (delta !== null) this.offsets.push(delta);
    this.events.push({ judge: j, delta, lane: n.lane, ...(holdTail ? { holdTail: true } : {}) });
  }

  settle(lane, clear) {
    const n = this.holds[lane];
    if (!n) return null;
    this.holds[lane] = null;
    const j = clear ? n.head[0] : 'Miss';
    if (clear) this.completedHolds++;
    this.apply(n, j, clear ? n.head[2] : 0, clear ? n.headDelta : null, clear);
    return j;
  }

  advance(t) {
    for (let lane = 0; lane < 4; lane++) {
      const hold = this.holds[lane];
      if (hold) {
        if (hold.regrip != null) {
          if (t >= hold.regrip || t >= hold.end) this.settle(lane, false);
        } else if (t >= hold.end) this.settle(lane, true);
      }
      const a = this.lanes[lane];
      while (this.cursors[lane] < a.length) {
        const n = a[this.cursors[lane]];
        if (n.state) { this.cursors[lane]++; continue; }
        if (t - n.t <= this.#missWindow) break;
        this.apply(n, 'Miss', 0, null);
        this.cursors[lane]++;
      }
    }
  }

  hit(lane, t) {
    this.advance(t);
    const hold = this.holds[lane];
    if (hold) {
      if (hold.regrip != null) { hold.regrip = null; return 'Hold'; }
      return null;
    }
    const a = this.lanes[lane];
    let note = null;
    for (let k = this.cursors[lane]; k < a.length; k++) {
      const x = a[k];
      if (x.t - t > this.#missWindow) break;
      if (!x.state && Math.abs(t - x.t) <= this.#missWindow && (!note || Math.abs(t - x.t) < Math.abs(t - note.t))) note = x;
    }
    if (!note) return null;
    const delta = t - note.t, w = this.#windows.find(x => Math.abs(delta) <= x[1] + 1e-9);
    if (!w) return null;
    if (Number.isFinite(note.end) && note.end > note.t) {
      note.state = 2;
      note.head = w;
      note.headDelta = delta;
      this.holds[lane] = note;
      return 'Hold';
    }
    this.apply(note, w[0], w[2], delta);
    return w[0];
  }

  release(lane, t) {
    const n = this.holds[lane];
    if (!n || n.regrip != null) return null;
    return this.settle(lane, t >= n.end - HOLD_RELEASE_GRACE - 1e-9);
  }

  resume(t, pressed) {
    for (let lane = 0; lane < 4; lane++) {
      const hold = this.holds[lane];
      if (hold) hold.regrip = pressed[lane] ? null : t + HOLD_REGRIP_GRACE;
    }
  }

  get accuracy() { return this.done ? this.points / (this.done * 1000) * 100 : 100; }
  get score() { return Math.round(this.points / (Math.max(1, this.notes.length) * 1000) * 1e6); }
  result() {
    for (let lane = 0; lane < 4; lane++) this.settle(lane, false);
    this.advance(Infinity);
    return { score: this.score, accuracy: this.accuracy, maxCombo: this.maxCombo, counts: { ...this.counts },
      meanOffset: this.offsets.length ? this.offsets.reduce((a,b) => a+b, 0) / this.offsets.length * 1000 : 0, total: this.notes.length, completedHolds: this.completedHolds };
  }
}
export class AudioClock{constructor(ctx,buffer,volume){this.ctx=ctx;this.buffer=buffer;this.volume=volume;this.source=null;this.anchor=0;this.position=0;this.playing=false;this.gain=ctx.createGain();this.gain.gain.value=volume;this.gain.connect(ctx.destination);this.captureGain=ctx.createGain();this.captureGain.connect(this.gain);}
 start(position=-3){this.stopSource();this.position=position;this.anchor=this.ctx.currentTime-position;const source=this.ctx.createBufferSource();source.buffer=this.buffer;source.connect(this.captureGain);source.start(Math.max(this.ctx.currentTime,this.anchor),Math.max(0,position));this.source=source;this.playing=true;}
 setMonitorMuted(muted){this.gain.gain.value=muted?0:this.volume;}
 now(){return this.playing?this.ctx.currentTime-this.anchor:this.position;}
 pause(){this.position=this.now();this.playing=false;this.stopSource();}
 stopSource(){if(this.source){try{this.source.stop();}catch{}this.source.disconnect();this.source=null;}}
 dispose(){this.pause();this.captureGain.disconnect();this.gain.disconnect();}}
