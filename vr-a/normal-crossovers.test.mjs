import {test} from 'node:test';
import assert from 'node:assert/strict';
import {placeNormalCrossovers} from './movement.mjs';
import {phraseFlow} from './flow.mjs';
import {sliceChart,validCut} from './chart.mjs';
import {planAgilityGates,planGateSwipes} from './agility.mjs';

const row=(t,hand,reach=.18)=>({t,hand,x:hand?reach:-reach,y:-.21,dy:-1});
const isolated=[row(0,0),row(3,0),row(4,0),row(5,0),row(11,1),row(13,1),row(14,1),row(15,1)];
const normal={difficulty:'normal',bpm:120};
test('near-center crossings retain hand, timings, and vertical direction',()=>{
  const result=phraseFlow(placeNormalCrossovers(isolated,normal),normal);
  assert.deepEqual(result.map(({t,hand})=>[t,hand]),isolated.map(({t,hand})=>[t,hand]));
  assert.deepEqual(result.filter(n=>n.crossover).map(({t,hand,x,dx})=>[t,hand,x,dx]),[[4,0,.09,0],[13,1,-.09,0]]);
});
test('simultaneous notes, quick return, and wide reach prevent crossing',()=>{
  for(const rows of [
    [...isolated,row(4,1)].sort((a,b)=>a.t-b.t),
    [...isolated,row(4.70,0)].sort((a,b)=>a.t-b.t),
    isolated.map(n=>n.t===5?row(5,0,.54):n),
  ])assert.ok(!placeNormalCrossovers(rows,normal).find(n=>n.t===4).crossover);
});
test('not applied to other difficulties; chart entry is deterministic',()=>{
  for(const difficulty of ['easy','hard','expert','insane']){
    assert.equal(placeNormalCrossovers(isolated,{...normal,difficulty}),isolated);
  }
  const chart={duration:19,bpm:120,notes:isolated.map(n=>({t:n.t,lane:n.hand?2:1}))};
  const notes=sliceChart(chart,normal);
  assert.deepEqual(notes,sliceChart(chart,normal));
  assert.ok(notes.some(n=>n.crossover));
  assert.ok(sliceChart(chart,{difficulty:'easy'}).every(n=>!n.crossover&&Math.sign(n.x)===(n.hand?1:-1)));
});
test('wrong hand cannot collect and a Normal crossover does not share a gate',()=>{
  const notes=phraseFlow(placeNormalCrossovers(isolated,normal),normal);
  const n=notes.find(n=>n.crossover), a=[[n.x,n.y+.16,-.58],[n.x,n.y+.16,-.58]], b=[[n.x,n.y-.08,-.58],[n.x,n.y-.08,-.58]];
  assert.equal(validCut(n,n.hand,n.t,a,b,.06),true);
  assert.equal(validCut(n,1-n.hand,n.t,a,b,.06),false);
  const gateNotes=[...notes,row(20,0),row(24,1)];
  const gates=planAgilityGates(gateNotes,{duration:28,...normal,enabled:true});
  assert.ok(gates.length>0);
  assert.deepEqual(planGateSwipes(gateNotes,gates,{...normal,enabled:true}).notes,gateNotes);
  assert.ok(notes.filter(n=>n.crossover).every(n=>gates.every(g=>Math.abs(g.t-n.t)>=.66)));
});
test('Hard crosses farther than Normal and retains beat timestamps',()=>{
  const chart={duration:19,bpm:120,notes:isolated.map(n=>({t:n.t,lane:n.hand?2:1}))};
  const hard=sliceChart(chart,{difficulty:'hard'}), easy=sliceChart(chart,{difficulty:'easy'});
  assert.deepEqual(hard.map(n=>n.t),isolated.map(n=>n.t));
  assert.ok(hard.some(n=>n.crossover&&Math.abs(n.x)===.17));
  assert.ok(easy.every(n=>!n.crossover));
});
test('a paired hurdle stays on the closed side and never moves a crossover',async()=>{
  const {gateTouchesHead}=await import('./agility.mjs');
  const notes=[row(10,0),row(17,0),{...row(19,1),crossover:true,x:-.17},row(22,0),row(25,1)];
  const solo=[{t:7,side:-1}];
  const result=planGateSwipes(notes,solo,{difficulty:'hard',enabled:true});
  const gate=result.gates.find(g=>g.swipe);
  assert.equal(gate.t,17);
  assert.equal(gate.side,1);
  assert.equal(result.notes[1].x,-.30);
  assert.equal(result.notes[2],notes[2]);
  assert.equal(gateTouchesHead(gate,gate.t,0,0),true);
  assert.equal(gateTouchesHead(gate,gate.t,-.27,0),false);
  assert.equal(gateTouchesHead(gate,gate.t,1.10,0),false);
  assert.equal(gateTouchesHead(gate,gate.t-.50,0,0),false);
  assert.deepEqual(planGateSwipes(notes,solo,{difficulty:'easy',enabled:true}).gates,solo);
});
