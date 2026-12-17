import { DOG_SPECIALTY, classifyPracticePatterns } from "./practice-patterns.mjs?v=billie-shields";
const LEVELS = Object.freeze({
  easy: Object.freeze({ miss: .18, jitter: .145, release: .16 }),
  normal: Object.freeze({ miss: .08, jitter: .092, release: .075 }),
  hard: Object.freeze({ miss: .032, jitter: .060, release: .032 }),
  expert: Object.freeze({ miss: .009, jitter: .038, release: .012 }),
});
export const practiceBotLevels = Object.freeze(Object.keys(LEVELS));

export function pickPracticeBotDog(roster, usedIds) {
  const used = new Set(usedIds);
  return roster.find(dog => dog?.id && !used.has(dog.id)) ?? null;
}

function randomStream(seed) {
  let state = (((seed >>> 0) ^ 0x9e3779b9) >>> 0) || 0x6d2b79f5;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

export function preparePracticeBot(notes, { difficulty = "normal", seed = 0, windowScale = 1, dogId, bpm, attemptSeed, pressure = 1, pressureWindow, levelBlend = 0 } = {}) {
  const level = Object.hasOwn(LEVELS, difficulty) ? difficulty : difficulty==="casual" ? "easy" : "normal";
  const base = LEVELS[level], next = LEVELS[practiceBotLevels[practiceBotLevels.indexOf(level) + 1]];
  const blend = Number.isFinite(levelBlend) ? Math.min(1, Math.max(0, levelBlend)) : 0;
  const profile = next && blend > 0 ? {
    miss: base.miss + (next.miss - base.miss) * blend,
    jitter: base.jitter + (next.jitter - base.jitter) * blend,
    release: base.release + (next.release - base.release) * blend,
  } : base;
  const clampPressure = value => Math.max(.7,Math.min(1.3,value));
  const pressureFactor=Number.isFinite(pressure)?clampPressure(pressure):1;
  const phase=pressureWindow?.phase;
  const multiplier=Number.isFinite(pressureWindow?.multiplier)&&["opening","closing"].includes(phase)?
    clampPressure(pressureWindow.multiplier):1;
  const random = randomStream(seed), specialty=DOG_SPECIALTY[dogId], patterns=specialty?classifyPracticePatterns(notes,bpm):null;
  const vary = Number.isSafeInteger(attemptSeed) ? randomStream(attemptSeed) : null;
  const factor = Number.isFinite(windowScale) ? Math.min(1, Math.max(0, windowScale)) : 1;
  const lanes = [[], [], [], []];
  let first=Infinity,last=-Infinity;
  for (const note of notes) {
    if (!Number.isInteger(note?.lane) || !lanes[note.lane] || !Number.isFinite(note.t) || note.t < 0) continue;
    lanes[note.lane].push(note);
    if(multiplier!==1){
      first=Math.min(first,note.t);
      last=Math.max(last,note.t);
    }
  }
  const split=first<last?first+(last-first)*.5:null;
  const actions = [];
  for (let lane = 0; lane < lanes.length; lane++) {
    const row = lanes[lane].sort((a, b) => a.t - b.t);
    const sampleNote = note => {
      const favorite=Boolean(patterns?.get(note)?.has(specialty));
      const focused=split!==null&&(phase==="opening"?note.t<split:note.t>=split);
      const notePressure=focused?clampPressure(pressureFactor*multiplier):pressureFactor;
      const skip = random() < profile.miss*notePressure*(favorite ? .42 : 1);
      const offset = (random() + random() - 1) * profile.jitter * factor * notePressure * (favorite ? .67 : 1);
      const releaseRoll=random();
      return {skip,offset,releaseRoll,favorite,focused};
    };
    const samples = vary ? row.map(sampleNote) : null;
    if(vary){
      const buckets=new Map();
      for(const [i,note] of row.entries()){
        const sample=samples[i], hold=Number.isFinite(note.end)&&note.end>note.t;
        const poolKey=[sample.favorite,hold,hold&&sample.releaseRoll<profile.release*(sample.favorite ? .4 : 1),sample.focused].join(":");
        if(!buckets.has(poolKey))buckets.set(poolKey,{hit:[],miss:[]});
        buckets.get(poolKey)[sample.skip?"miss":"hit"].push(i);
        if(vary()<.18)sample.offset+=(vary()*2-1)*Math.min(.011,profile.jitter*.22)*factor;
      }
      for(const {hit,miss} of buckets.values()){
        const available=Math.min(hit.length,miss.length);
        const swaps=Math.min(available,Math.ceil((hit.length+miss.length)*.012));
        for(let i=0;i<swaps;i++){
          const a=hit.splice(Math.floor(vary()*hit.length),1)[0],b=miss.splice(Math.floor(vary()*miss.length),1)[0];
          samples[a].skip=true;samples[b].skip=false;
        }
      }
    }
    let holdUntil = -Infinity;
    for (let i = 0; i < row.length; i++) {
      const note = row[i], before = row[i - 1], after = row[i + 1];
      const {favorite,skip,offset,releaseRoll}=samples?.[i] ?? sampleNote(note);
      if (skip || note.t < holdUntil || before?.t === note.t) continue;
      // Stay on the intended side of adjacent heads so jitter cannot steal a neighboring note.
      const min = Math.max(0, before ? before.t + (note.t - before.t) * 0.51 : 0, holdUntil);
      const hold = Number.isFinite(note.end) && note.end > note.t;
      const boundary = after ? note.t + (after.t - note.t) * 0.49 : Infinity;
      const max = Math.min(boundary, hold ? (note.t + note.end) / 2 : Infinity);
      const t = Math.max(min, Math.min(max, note.t + offset));
      actions.push({ t, lane, down: true });
      const drop=hold&&releaseRoll<profile.release*(favorite ? .4 : 1);
      const release = hold ? drop?Math.max(t+.012,(t+note.end)/2):note.end : Math.min(t + 0.016, boundary);
      actions.push({ t: release, lane, down: false });
      if (hold) holdUntil = release;
    }
  }
  return actions.sort((a, b) => a.t - b.t);
}

export function createPracticeBotTimeline(actions, judge, { maxActionsPerTick = 128, onJudge = () => {} } = {}) {
  if (!Number.isSafeInteger(maxActionsPerTick) || maxActionsPerTick < 1) throw new RangeError("Invalid bot action budget.");
  let cursor = 0, time = -Infinity, pressed = 0;
  return {
    advance(target) {
      if (!Number.isFinite(target) || target < time) return { time, pressed, caughtUp: false, done: cursor === actions.length };
      const end = cursor + maxActionsPerTick;
      for (; cursor < end && cursor < actions.length && actions[cursor].t <= target; cursor++) {
        const { t, lane, down } = actions[cursor];
        time = t;
        if (down) {
          pressed |= 1 << lane;
          const kind = judge.hit(lane, t);
          onJudge(t, kind, lane);
        } else {
          pressed &= ~(1 << lane);
          const kind = judge.release(lane, t);
          onJudge(t, kind, lane);
        }
      }
      const caughtUp = cursor === actions.length || actions[cursor].t > target;
      // Advancing the judge beyond a queued hit would turn that hit into a false miss.
      if (caughtUp) {
        time = target;
        judge.advance(time);
        onJudge(time, null, null);
      }
      return { time, pressed, caughtUp, done: cursor === actions.length };
    },
  };
}


function runScheduledActions(actions, chart, JudgeEngine, scoring) {
  const simulated = new JudgeEngine(chart, scoring);
  const end = Math.max(Number.isFinite(chart.duration) ? chart.duration : 0, actions.at(-1)?.t ?? 0);
  createPracticeBotTimeline(actions, simulated, {maxActionsPerTick:actions.length+1}).advance(end);
  return simulated.result();
}

export function previewRivalVariant(chart, profile, attempt, JudgeEngine, scoring, cachedReference) {
  const config={...profile,bpm:chart.bpm};
  const baseline = cachedReference ?? (() => {
    const actions=preparePracticeBot(chart.notes,config);
    return {actions,result:runScheduledActions(actions,chart,JudgeEngine,scoring)};
  })();
  if (!Number.isSafeInteger(attempt) || attempt < 1) return { ...baseline, varied:false, baseline };
  for (let candidate=0;candidate<3;candidate++) {
    const attemptSeed=(Math.imul(attempt,0x9e3779b9)^Math.imul(candidate+1,0x27d4eb2d)^profile.seed)>>>0;
    const actions=preparePracticeBot(chart.notes,{...config,attemptSeed});
    const result=runScheduledActions(actions,chart,JudgeEngine,scoring);
    if(Math.abs(result.accuracy-baseline.result.accuracy)<=1.5 &&
       Math.abs(result.score-baseline.result.score)<=20e3 &&
       (actions.length!==baseline.actions.length || actions.some((a,i)=>a.t!==baseline.actions[i]?.t||a.lane!==baseline.actions[i]?.lane||a.down!==baseline.actions[i]?.down))) {
      return {actions,result,varied:true,baseline};
    }
  }
  return {...baseline,varied:false,baseline};
}

const rivalReferences = new WeakMap();

export function createPracticeBotRun(chart, bot, { JudgeEngine, snapshot, scoring, maxActionsPerTick } = {}) {
  const engine = new JudgeEngine(chart, scoring);
  const index = new Map(engine.notes.map((note, i) => [note, i]));
  let actions;
  if (Number.isSafeInteger(bot.attempt)) {
    let references = rivalReferences.get(chart);
    if (!references) rivalReferences.set(chart, references = new Map());
    const key = JSON.stringify([bot.dogId, bot.difficulty, bot.seed, bot.windowScale, bot.pressure, bot.pressureWindow?.phase, bot.pressureWindow?.multiplier, bot.levelBlend, scoring]);
    const entry = references.get(key);
    const variant = previewRivalVariant(chart,bot,bot.attempt,JudgeEngine,scoring,entry?.judge===JudgeEngine ? entry.baseline : null);
    if (references.size >= 4 && !references.has(key)) references.delete(references.keys().next().value);
    references.set(key,{judge:JudgeEngine,baseline:variant.baseline});
    actions=variant.actions;
  } else actions=preparePracticeBot(chart.notes,{...bot,bpm:chart.bpm});

  let events = 0, lastKind = null, lastTime = -Infinity, streak = 0, pulses = 0;
  const timeline = createPracticeBotTimeline(actions, engine, {
    maxActionsPerTick,
    onJudge(t, judgment, lane) {
      if (judgment === "Hold" && lane !== null) pulses |= 1 << lane;
      while (events < engine.events.length) {
        const event = engine.events[events++];
        lastKind = event.judge;
        lastTime = t;
        if (lastKind === "Miss") streak = Math.min(256, streak + 1);
        else {
          streak = 0;
          pulses |= 1 << event.lane;
        }
      }
    },
  });
  function duelScore(raw,combo){
    const bonus=bot.scoreBonus?.(combo);
    if(!Number.isFinite(bonus)||bonus<=0)return raw;
    return Math.max(raw,Math.min(999999,raw+Math.round(bonus)));
  }
  return {
    advance(t) {
      const state = timeline.advance(t);
      if (!Number.isFinite(state.time)) return null;
      const pressed = engine.holds.map((_, lane) => Boolean(state.pressed & (1 << lane)));
      const stage = snapshot(engine, state.time, pressed, pulses, index, undefined, bot.dogId, lastKind, lastTime, streak);
      pulses = 0;
      const score=duelScore(engine.score,engine.maxCombo);
      return { time: state.time, score, accuracy: engine.accuracy, maxCombo: engine.maxCombo,
        stage:stage&&score!==engine.score?{...stage,score}:stage };
    },
    finish() {
      const result=engine.result(), score=duelScore(result.score,result.maxCombo);
      return score===result.score?result:{...result,score};
    },
  };
}
