import {test} from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {phraseChart} from "../runtime/chart-patterns-852.mjs";

const names = ["easy", "normal", "hard", "expert"];
const notesAt = (times, lanes) => times.map((t, i) => ({t, lane:lanes[i]}));
const accents = (times, bands) => times.map((t, i) => ({t, band:bands[i]}));
const chart = (difficulty, notes) => ({difficulty, duration:12, notes});
const timing = ({notes}) => notes.map(({t,end}) => [t,end]);
const expectSafe = ({notes}) => {
  const last = [-Infinity, -Infinity, -Infinity, -Infinity];
  for (const {t, lane, end} of notes) {
    assert.ok(lane >= 0 && lane < 4);
    assert.ok(t - last[lane] >= .119 - 1e-8, [t,lane,last[lane]]);
    last[lane] = end ?? t;
  }
};

test("four accepted alternating attacks form a cross-hand trill across the four difficulty tiers", () => {
  const steps = [.5,.25,.16,.09];
  for (const [i, level] of names.entries()) {
    const times = Array.from({length:4}, (_, p) => 1 + p*steps[i]);
    const original = chart(level, notesAt(times,[0,3,1,2]));
    const out = phraseChart(original,accents(times,[1,3,1,3]));
    const [a,b,c,d] = out.notes.map(n => n.lane);
    assert.ok(a === c && b === d && (a >> 1) !== (b >> 1), level);
    assert.deepEqual(timing(out), timing(original));
    assert.deepEqual(original.notes.map(n=>n.lane),[0,3,1,2]);
    expectSafe(out);
  }
});

test("rolls follow strong spectral motion only on Hard and Expert", () => {
  const times = [1,1.27,1.54,1.81];
  for (const level of names) {
    for (const [bands,wanted] of [[[0,1,2,3],[0,1,2,3]],[[4,3,2,0],[3,2,1,0]]]) {
      const original = chart(level,notesAt(times,[2,0,3,1]));
      const out = phraseChart(original,accents(times,bands));
      if (level==="hard"||level==="expert") assert.deepEqual(out.notes.map(n=>n.lane),wanted);
      else assert.equal(out,original);
      assert.deepEqual(timing(out),timing(original));
      expectSafe(out);
    }
  }
});

test("silence, unsupported notes, chords and active holds break phrases", () => {
  const times = [1,1.16,1.32,1.48];
  const peaks = accents(times,[1,3,1,3]);
  const notes = notesAt(times,[0,3,1,2]);
  const blocked = [
    chart("expert", notesAt([1,1.16,2.32,2.48],[0,3,1,2])),
    chart("expert",[{t:.2,end:1.55,lane:2},...notes.slice(0,3),{t:1.48,lane:3}]),
    chart("expert",[...notes.slice(0,2),{t:1.16,lane:2},...notes.slice(2)]),
  ];
  for (const original of blocked) assert.equal(phraseChart(original,peaks),original);
  const original = chart("expert",notes);
  assert.equal(phraseChart(original,peaks.slice(0,3)),original);
  const around = chart("expert",[{t:.95,lane:0},...notesAt(times,[1,3,0,2]),{t:1.53,lane:2}]);
  expectSafe(phraseChart(around,peaks));
});

async function loadWorker(file, enabled) {
  const url = new URL(`../runtime/${file}`,import.meta.url);
  let src = await readFile(url,"utf8");
  if (!enabled) src = src.replace(/^import \{ phraseCharts \} .*;$/m,"const phraseCharts = charts => charts;");
  src = src.replace(/from "(\.\/[^"]+)"/g, (_,path) => `from "${new URL(path,url).href}"`);
  globalThis.self = {};
  await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
  const call = self.onmessage;
  return (pcm,rate,engine) => {
    let reply;
    globalThis.self = {postMessage: value => reply=value};
    call({data:{pcm,rate,engine}});
    assert.ok(reply?.charts, reply?.error);
    return reply.charts;
  };
}

test("actual workers preserve accepted timings, chord lanes and hold lanes on audio PCM", async () => {
  const rate = 22050, pcm = new Float32Array(rate*7);
  for (let n=0;n<16;n++) {
    const t = [.85,3.8][n>>3]+(n%8)*.16;
    const hz = [125,400,1100,3000][n%4];
    for (let i=0;i<rate*.042;i++) pcm[Math.round(t*rate)+i] += .72*Math.sin(2*Math.PI*hz*i/rate)*Math.min(1,i/70)*Math.exp(-5*i/(rate*.042));
  }
  let changed=0;
  for (const [file,engine] of [["chart-taps-851.js","exp3"],["chart-layered-851.js","layered"]]) {
    const baseline = (await loadWorker(file,false))(pcm,rate,engine);
    const candidate = (await loadWorker(file,true))(pcm,rate,engine);
    assert.deepEqual(Object.keys(candidate),names);
    for (const difficulty of names) {
      const before=baseline[difficulty], after=candidate[difficulty];
      assert.ok(before.notes.length>0, difficulty);
      assert.deepEqual(timing(after),timing(before));
      assert.deepEqual(after.notes.filter(n=>n.end),before.notes.filter(n=>n.end));
      const chords=before.notes.filter((n,i,a)=>a[i-1]?.t===n.t||a[i+1]?.t===n.t);
      assert.deepEqual(after.notes.filter((n,i,a)=>a[i-1]?.t===n.t||a[i+1]?.t===n.t),chords);
      assert.ok(after.notes.every(n=>n.t>.7 && (n.t<2.1||n.t>3.65)), "Never inserts notes in the silence");
      expectSafe(after);
      changed += after.notes.filter((n,i)=>n.lane!==before.notes[i].lane).length;
    }
  }
  assert.ok(changed>0,"A real synthesized attack sequence is rephrased");
});

test("repeated musical figures reuse their fingering without changing timing or damaging holds",()=>{
  const times=[1,1.17,1.34,1.51,2,3,3.17,3.34,3.51];
  const base=chart("hard",notesAt(times,[0,3,0,3,2,3,0,3,0]));
  const peaks=accents(times,[1,3,1,3,0,1,3,1,3]);
  const out=phraseChart(base,peaks);
  assert.deepEqual(out.notes.map(n=>n.lane),[0,3,0,3,2,0,3,0,3]);
  assert.deepEqual(timing(out),timing(base));expectSafe(out);
  const withHold=chart("hard",[...base.notes.slice(0,5),{t:2.1,lane:1,end:3.58},...base.notes.slice(5)]);
  assert.deepEqual(phraseChart(withHold,peaks).notes,withHold.notes);
});
