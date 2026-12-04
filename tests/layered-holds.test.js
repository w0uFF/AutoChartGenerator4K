import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateLayeredHoldCharts,addLayeredHolds,thinSideTaps,EXPERIMENTAL_HOLD_VERSION} from '../src/chart-holds-experimental.js';
import {generateMusicalHoldCharts as stable} from '../src/chart-holds-musical.js';
import {CHART_MODES,LEGACY_FULL_VERSION,chartTitle} from '../src/engine-modes.js';
import {auditFixtures,rate} from '../tools/hold-audit-fixtures.mjs';

test('promoted worker keeps its existing map version without appending a title badge',()=>{
 assert.equal(EXPERIMENTAL_HOLD_VERSION,CHART_MODES.layered.version);
 assert.notEqual(EXPERIMENTAL_HOLD_VERSION,LEGACY_FULL_VERSION);
 assert.equal(chartTitle('Track',EXPERIMENTAL_HOLD_VERSION),'Track');
});
test('a prominent layer reserves one key and preserves every independent tap time',()=>{
 const rows=Array.from({length:11},(_,i)=>({t:Math.round((1+i*.141)*1000)/1000,lane:i%4}));
 const chart={difficulty:'hard',duration:8,notes:rows};
 const result=addLayeredHolds(chart,[{t:1,end:2.14,weight:1.9}]);
 const hold=result.notes.find(n=>n.end);
 assert.ok(hold);
 assert.equal(hold.t,1);
 assert.deepEqual(result.notes.map(n=>n.t),rows.map(n=>n.t));
 assert.ok(result.notes.every(n=>n===hold||n.lane!==hold.lane||n.t>hold.end));
 assert.ok(rows.every(n=>!n.end));
 assert.ok(addLayeredHolds({...chart,difficulty:'normal'},[{t:1,end:2.14,weight:1.9}]).notes.some(n=>n.end));
});
test('an occupied four-key row never loses a tap to accommodate a potential hold',()=>{
 const rows=[{t:1,lane:1},...Array.from({length:4},(_,lane)=>({t:1.4,lane})),{t:1.7,lane:3}];
 const chart={difficulty:'hard',duration:8,notes:rows};
 assert.deepEqual(addLayeredHolds(chart,[{t:1,end:2.14,weight:1.9}]).notes,rows);
});
test('staccato, quiet backing layers and existing labeled holds do not regress',()=>{
 for(const fixture of [...auditFixtures('calibration'),...auditFixtures('validation')]){
  const reference=stable(fixture.pcm,rate);
  const variant=generateLayeredHoldCharts(fixture.pcm,rate);
  for(const name of Object.keys(reference)){
   const original=reference[name].notes,notes=variant[name].notes;
   if(!fixture.expected.length)assert.deepEqual(notes,original,fixture.id+name);
   if(name==='hard'||name==='expert')assert.deepEqual(notes.map(n=>n.t),original.map(n=>n.t),fixture.id+name);
   for(const note of notes)assert.ok(original.some(n=>n.t===note.t),fixture.id+name+' no retiming');
   for(const hold of original.filter(n=>n.end))assert.deepEqual(notes.find(n=>n.t===hold.t&&n.lane===hold.lane),hold,fixture.id+name);
  }
 }
});

test('Easy and Normal thin side taps only under a committed experimental hold',()=>{
 const rows=[{t:.9,lane:3},{t:1,lane:1},{t:1.13,lane:2},{t:1.18,lane:3},{t:1.32,lane:0},{t:1.44,lane:2},{t:1.55,lane:3},{t:1.69,lane:0},{t:1.82,lane:1},{t:2.26,lane:2}];
 const strength=t=>t===1.18||t===1.55?7:0;
 const kept=thinSideTaps(rows.filter(n=>n.t!==1),{t:1},2.12,.35,strength);
 assert.deepEqual(kept.map(n=>n.t),[.9,1.18,1.55,2.26]);
 for(const level of ['easy','normal']){
  const outside=rows.filter(n=>n.t<1||n.t>=2.12).map(n=>n.t);
  const result=addLayeredHolds({difficulty:level,duration:12,notes:rows},[{t:1,end:2.12,weight:2}],strength);
  const hold=result.notes.find(n=>n.end);
  assert.ok(hold,level);
  assert.deepEqual(result.notes.filter(n=>n.t<1||n.t>=2.12).map(n=>n.t),outside);
  const active=result.notes.filter(n=>!n.end&&n.t>=1&&n.t<2.12);
  assert.ok(active.every((n,i)=>!i||n.t-active[i-1].t>=(level==='easy'?.38:.265)-.001));
 }
});
