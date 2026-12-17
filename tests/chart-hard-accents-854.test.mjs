import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { addHardAccents } from '../runtime/chart-hard-accents-854.mjs';

const peak = (t,s=15,bands=[12,4,0,9,0],extras={})=>({t,s,bands,...extras});
const make = notes=>({difficulty:'hard',notes:[...Array.from({length:28},(_,i)=>({t:5+i/4,lane:i%4})),...notes].sort((a,b)=>a.t-b.t||a.lane-b.lane)});
const notesAt = (chart,t)=>chart.notes.filter(n=>n.t===t);
const rows = ({notes})=>[...new Set(notes.map(n=>n.t))];
const order = notes=>[...notes].sort((a,b)=>a.t-b.t||a.lane-b.lane);
function safe(before,after) {
  assert.deepEqual(rows(after), rows(before));
  assert.deepEqual(after.notes.filter(n=>n.end), before.notes.filter(n=>n.end));
  assert.deepEqual(order(after.notes.filter(n=>before.notes.some(b=>b.t===n.t&&b.lane===n.lane))),order(before.notes));
  const last = Array(4).fill(-Infinity);
  for (const n of after.notes) {
    assert.ok(n.t-last[n.lane]>=.12-1e-8,JSON.stringify({n,last}));
    last[n.lane] = n.end ?? n.t;
  }
}
test('promotes only existing audible Hard rows to doubles and triples',()=>{
  const base=make([{t:1,lane:1},{t:2,lane:0},{t:3,lane:0},{t:4,lane:1}]);
  const peaks=[peak(1),peak(2,8,[7,0,0,4,0]),peak(2.6),peak(3,8,[7,6,0,0,0]),peak(4,17,[12,6,0,9,0],{sustainContrast:1.9})];
  const out=addHardAccents(base,peaks);
  assert.deepEqual([1,2,2.6,3,4].map(t=>notesAt(out,t).length),[3,2,0,1,1]);
  // The added double spans hands.
  assert.notEqual(notesAt(out,2)[0].lane>>1,notesAt(out,2)[1].lane>>1);
  assert.equal(addHardAccents({...base,difficulty:'expert'},peaks).notes,base.notes);
  safe(base,out);
});
test('retains existing chart objects, avoids active hold lanes and their release, respects next notes',()=>{
  const base=make([{t:1,lane:2,end:1.95},{t:1.8,lane:0},{t:1.9,lane:3},{t:2.05,lane:1}]);
  const out=addHardAccents(base,[peak(1.8),peak(2.05)]);
  assert.deepEqual(notesAt(out,1.8).map(n=>n.lane),[0,1]);
  assert.ok(notesAt(out,2.05).every(n=>n.lane!==2));
  safe(base,out);
});
test('accent budget leaves Hard below Expert and avoids back-to-back stacks',()=>{
  const base=make([{t:1,lane:0},{t:1.17,lane:1},{t:1.5,lane:1},{t:2.5,lane:2}]);
  const peaks=[peak(1),peak(1.17,27),peak(1.5,23)];
  const out=addHardAccents(base,peaks,{notes:Array(36)});
  assert.equal(out.notes.length, 34);
  assert.equal(notesAt(out,1.17).length,3);
  assert.equal(notesAt(out,1).length,1);
  safe(base,out);
});
test('complete layered generator worker message path: onset rows, holds, and all other difficulties remain identical', async () => {
  const pcmPath=process.env.WB_SWEDEN_PCM;
  const rate=22050;
  let pcm;
  if (pcmPath) {
    const raw=await readFile(pcmPath);
    pcm=Float32Array.from(new Float32Array(raw.buffer,raw.byteOffset,raw.length/4));
  } else {
    pcm=new Float32Array(rate*18);
    for(let i=0;i<36;i++) {
      const t=1+i*.42;
      const voices=[[180,.27],...[0,1,2].includes(i%5)?[[3350,.34]]:[],...(i%5===1?[[1050,.28]]:[])];
      for(const [hz,vol] of voices) for(let j=0;j<rate*.06;j++)
        pcm[Math.round(t*rate)+j]+=vol*Math.sin(2*Math.PI*hz*j/rate)*Math.min(1,j/30)*Math.exp(-5*j/(rate*.06));
    }
  }
  const charts=[];
  const file=new URL('../runtime/chart-layered-851.js',import.meta.url);
  const original=await readFile(file,'utf8');
  for(const candidate of [false,true]) {
    const code=(candidate?original:original.replace(/^import \{ addHardAccents \} .*;$/m,'const addHardAccents = chart => chart;'))
      .replace(/from "(\.\/[^"]+)"/g,(_,p)=>'from "'+new URL(p,file).href+'"');
    let reply;
    globalThis.self={postMessage:value=>{reply=value;}};
    await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
    self.onmessage({data:{pcm:pcm.buffer,rate}});
    assert.ok(reply?.charts,reply?.error);
    charts.push(reply.charts);
  }
  const [base,out]=charts;
  for(const mode of ['easy','normal','expert']) assert.deepEqual(out[mode],base[mode]);
  safe(base.hard,out.hard);
  if (pcmPath) assert.ok(out.hard.notes.length > base.hard.notes.length);
});
