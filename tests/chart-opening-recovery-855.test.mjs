import { pathToFileURL } from "node:url";
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { addHardAccents } from '../runtime/chart-hard-accents-854.mjs';
import { recoverOpeningAttacks } from '../runtime/chart-opening-recovery-855.mjs';

const peak = (t,s=15,bands=[12,4,0,9,0],extras={})=>({t,s,band:0,bands,...extras});
const make = notes=>({difficulty:'hard',notes:[...Array.from({length:45},(_,i)=>({t:20+i/4,lane:i%4})),...notes].sort((a,b)=>a.t-b.t||a.lane-b.lane)});
const width = (chart,t)=>chart.notes.filter(n=>n.t===t).length;
const onset = (data) => [...new Set(data.notes.map(n=>n.t))];

test('a sparse regular phrase rescues one measured pitched attack, never a merely empty slot',()=>{
  const peaks=[peak(2),peak(3.35),peak(6.05),peak(7.4)];
  const rejected=[peak(4.704,2.52,[2.52,0,0,0,0],{absoluteRise:.0012,relativeRise:.36})];
  assert.deepEqual(recoverOpeningAttacks(peaks,rejected).map(n=>n.t),[4.704]);
  assert.deepEqual(recoverOpeningAttacks(peaks,[]),[]);
  assert.deepEqual(recoverOpeningAttacks(peaks,[{...rejected[0],absoluteRise:.0001}]),[]);
  assert.deepEqual(recoverOpeningAttacks([...peaks.slice(0,2),peak(4.70),...peaks.slice(2)],rejected),[]);
  assert.deepEqual(recoverOpeningAttacks([peak(2),peak(3.5),peak(6),peak(7)],rejected),[]);
});

test('sparse pair allows triple into double over a genuine hold, never touching the hold lane',()=>{
  const notes=[{t:.5,end:2.4,lane:3},{t:1,lane:0},{t:1.28,lane:2}];
  const base=make(notes);
  const a=[peak(1,16),peak(1.28,12)];
  const out=addHardAccents(base,a);
  assert.deepEqual([width(out,1),width(out,1.28)],[3,2]);
  assert.deepEqual(onset(out),onset(base));
  assert.deepEqual(out.notes.filter(n=>n.lane===3&&n.t<2.6),[notes[0]]);
  assert.deepEqual(out.notes.filter(n=>n.end),[notes[0]]);
});

test('a crowded passage or unsupported weak follower does not get the sparse-pair chord exception',()=>{
  const dense=make([{t:.5,end:2.4,lane:3},{t:.72,lane:1},{t:.86,lane:2},{t:1,lane:0},{t:1.28,lane:2},{t:1.5,lane:1}]);
  const out=addHardAccents(dense,[peak(1,16),peak(1.28,12)]);
  assert.equal(width(out,1.28),1);
  const sparse=make([{t:.5,end:2.4,lane:3},{t:1,lane:0},{t:1.28,lane:2}]);
  const weak=addHardAccents(sparse,[peak(1,16),peak(1.28,6.1,[7,6,0,0,0])]);
  assert.equal(width(weak,1.28),1);
});

test('full Sweden worker V5 versus V4 recovers only the missing 8s attack', {skip:!process.env.WB_SWEDEN_PCM||!process.env.WB_V4_WORKER}, async()=>{
  const buf=await readFile(process.env.WB_SWEDEN_PCM);
  const pcm=Float32Array.from(new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4));
  const results=[];
  for(const worker of [pathToFileURL(process.env.WB_V4_WORKER),new URL('../runtime/chart-layered-851.js',import.meta.url)]) {
    let reply;
    globalThis.self={postMessage:r=>{reply=r;}};
    await import(worker);
    self.onmessage({data:{pcm:pcm.buffer,rate:22050}});
    assert.ok(reply?.charts,reply?.error);
    results.push(reply.charts);
  }
  const [before,after]=results;
  for(const tier of ['easy','normal']) assert.deepEqual(after[tier],before[tier]);
  for(const tier of ['hard','expert']) {
    assert.deepEqual(onset(after[tier]).filter(t=>t!==8.026),onset(before[tier]));
    assert.equal(onset(after[tier]).length,onset(before[tier]).length+1);
    assert.deepEqual(after[tier].notes.filter(n=>n.end),before[tier].notes.filter(n=>n.end));
    const last=Array(4).fill(-Infinity);
    for(const n of after[tier].notes) { assert.ok(n.t-last[n.lane]>=.12-1e-8); last[n.lane]=n.end??n.t; }
  }
});
