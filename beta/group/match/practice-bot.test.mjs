import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createPracticeBotRun, createPracticeBotTimeline, pickPracticeBotDog, preparePracticeBot, previewRivalVariant } from "./practice-bot.mjs";

const runtime = readFileSync(process.env.WUFFBEAT_RUNTIME || new URL("../../../runtime/game-exp6-81.js", import.meta.url), "utf8");
const judgeSource = runtime.slice(runtime.indexOf("var WINDOWS ="), runtime.indexOf("var AudioClock ="));
const JudgeEngine = runInNewContext(judgeSource + "; JudgeEngine", {
  GAMEPLAY_MODIFIERS: { standard: { id: "standard", windowScale: 1, releaseGrace: 0.1 } },
  gameplayModifier: () => "standard",
});
const chart = {
  notes: Array.from({ length: 720 }, (_, i) => ({
    lane: i % 4, t: 0.2 + i * 0.05, ...(i % 40 === 0 && { end: 0.2 + i * 0.05 + 0.15 }),
  })),
};

function run(difficulty, seed, budget = 128) {
  const actions = preparePracticeBot(chart.notes, { difficulty, seed });
  const judge = new JudgeEngine(chart, { emptyPressScoring: "gap-taps-v2" });
  const sim = createPracticeBotTimeline(actions, judge, { maxActionsPerTick: budget });
  let state;
  do { state = sim.advance(37); } while (!state.caughtUp);
  return JSON.parse(JSON.stringify(judge.result()));
}

test("dog picks leave occupied IDs alone and return null when all are occupied", () => {
  const dogs = [{ id: "beauceron" }, { id: "staffie" }, { id: "collie" }];
  assert.equal(pickPracticeBotDog(dogs, ["staffie", "beauceron"]).id, "collie");
  assert.equal(pickPracticeBotDog(dogs, dogs.map(d => d.id)), null);
});

test("seeds, strengths and real tap/hold judgements are deterministic", () => {
  assert.deepEqual(run("regular", 99), run("regular", 99, 1));
  assert.notDeepEqual(run("regular", 98), run("regular", 99));
  const scores = ["casual", "regular", "expert"].map(level => run(level, 99));
  assert.ok(scores[0].score < scores[1].score && scores[1].score < scores[2].score);
  assert.ok(scores.every(r => r.completedHolds > 0 && Object.values(r.counts).reduce((a,b) => a+b, 0) === 720));
});

test("catch-up never judges future inputs nor advances past the available budget", () => {
  const calls = [];
  const judge = Object.fromEntries(["hit", "release", "advance"].map(key => [key, (...args) => calls.push([key, ...args])]));
  const sim = createPracticeBotTimeline([
    { t: 1, lane: 0, down: true }, { t: 1.05, lane: 0, down: false }, { t: 2, lane: 1, down: true },
  ], judge, { maxActionsPerTick: 1 });
  assert.equal(sim.advance(0.5).done, false);
  assert.deepEqual(calls, [["advance", 0.5]]);
  assert.equal(sim.advance(1.5).caughtUp, false);
  assert.deepEqual(calls.at(-1), ["hit", 0, 1]);
  assert.equal(sim.advance(1.5).pressed, 0);
  assert.deepEqual(calls.at(-1), ["advance", 1.5]);
  assert.equal(sim.advance(1.4).caughtUp, false);
  assert.equal(sim.advance(2).pressed, 2);
});

test("bot adapter reads real judges, dog skin, held lanes and monotonic progress", () => {
  const bot = createPracticeBotRun({ notes: [{ lane: 0, t: 0.1, end: 1 }] }, {
    difficulty: "expert", seed: 1, dogId: "beauceron",
  }, {
    JudgeEngine,
    snapshot: (engine, t, pressed, pulses, index, appearance, dog, kind, lastTime, streak) => ({
      t, pressed, pulses, dog, kind, hold: index.get(engine.holds[0]), streak,
    }),
  });
  const held = bot.advance(0.5);
  assert.equal(held.stage.hold, 0);
  assert.equal(held.stage.dog, "beauceron");
  assert.equal(held.stage.pressed[0], true);
  assert.equal(bot.advance(1.2).stage.kind, "Perfect");
  assert.equal(bot.finish().completedHolds, 1);
});

test("Rivals retries vary actions, not the skill band or a given attempt seed", () => {
  const song={...chart,bpm:150,duration:37};
  const profile={difficulty:"hard",dogId:"beauceron",seed:831};
  const scoring={emptyPressScoring:"gap-taps-v2"};
  const base=previewRivalVariant(song,profile,0,JudgeEngine,scoring);
  assert.deepEqual(base.actions,preparePracticeBot(song.notes,{...profile,bpm:150}));
  const attempts = [];
  for(let n=1;n<=12;n++){
    const next=previewRivalVariant(song,profile,n,JudgeEngine,scoring,base.baseline);
    assert.ok(Math.abs(next.result.accuracy-base.result.accuracy)<=1.5);
    assert.ok(Math.abs(next.result.score-base.result.score)<=20000);
    attempts.push(next);
  }
  assert.ok(attempts.every(r=>r.varied));
  assert.notDeepEqual(attempts[0].actions,attempts[1].actions);
  const retry=previewRivalVariant(song,profile,1,JudgeEngine,scoring,base.baseline);
  assert.deepEqual(attempts[0].actions,retry.actions);
  const live=createPracticeBotRun(song,{...profile,attempt:1},{JudgeEngine,snapshot:()=>null,scoring});
  for(let t=0;t<=37;t+=.1) live.advance(t);
  assert.equal(live.finish().score,retry.result.score);
});

test("focused perk windows affect only the targeted half of playable timing",()=>{
  const notes=Array.from({length:400},(_,i)=>({lane:i%4,t:.6+i*.4}));
  const mid=(notes[0].t+notes.at(-1).t)/2;
  const config={difficulty:"easy",seed:98201};
  const base=preparePracticeBot(notes,config);
  const cold=preparePracticeBot(notes,{...config,pressureWindow:{phase:"opening",multiplier:1.29}});
  const rush=preparePracticeBot(notes,{...config,pressureWindow:{phase:"closing",multiplier:.77}});
  const opening=actions=>actions.filter(a=>a.t<mid);
  const closing=actions=>actions.filter(a=>a.t>=mid);
  assert.deepEqual(closing(cold),closing(base));
  assert.deepEqual(opening(rush),opening(base));
  assert.ok(opening(cold).length<opening(base).length);
  assert.ok(closing(rush).length>closing(base).length);
  assert.deepEqual(preparePracticeBot(notes,{...config,pressureWindow:{phase:"unknown",multiplier:1.3}}),base);
});

test("focused perk references do not bleed between runs and reproduce live rival scores",()=>{
  const song={...chart,bpm:150,duration:37};
  const standard={difficulty:"normal",dogId:"beauceron",seed:1381,attempt:7};
  const scoring={emptyPressScoring:"gap-taps-v2"};
  const profiles=[
    {...standard,pressureWindow:{phase:"opening",multiplier:1.29}},
    {...standard,pressureWindow:{phase:"closing",multiplier:.77}},
    {...standard},
  ];
  const score=profile=>{
    const offline=previewRivalVariant(song,profile,profile.attempt,JudgeEngine,scoring).result.score;
    const online=createPracticeBotRun(song,profile,{JudgeEngine,snapshot:()=>null,scoring});
    for(let i=0;i<=370;i++)online.advance(i/10);
    assert.equal(online.finish().score,offline);
    return offline;
  };
  const [cold,rush,unchanged]=profiles.map(score);
  assert.ok(cold<unchanged&&rush>unchanged);
  assert.equal(score(profiles[0]),cold);
});
