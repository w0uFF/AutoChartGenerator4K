import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gridRows,gridColumns,placeGridNotes} from './note-grid.mjs';
import {fitNotes,normalizeCalibration} from './calibration.mjs';
import {planAgilityGates,planGateSwipes} from './agility.mjs';
const n=(t,hand,x,dy=-1)=>({t,hand,x,y:-.21,dy});
test('4×3 grid is used without changing musical time, Easy avoids the high row',()=>{
 const rows=[n(0,0,-.54),n(.5,0,-.18,1),n(2,0,-.18),n(3,0,-.18,1),n(4,1,.54),n(6,0,-.18),n(7,0,-.18,1),n(8,1,.18)];
 const hard=placeGridNotes(rows,{difficulty:'hard',bpm:120}), easy=placeGridNotes(rows,{difficulty:'easy',bpm:120});
 assert.equal(hard.find(n=>n.t===2).y,gridRows[2]);
 assert.deepEqual(hard.map(n=>n.t),rows.map(n=>n.t));
 assert.ok(easy.every(n=>n.row<2));
 assert.deepEqual([...new Set(hard.map(n=>n.x))].sort((a,b)=>a-b),gridColumns);
});
test('playfield width and horizontal direction are independent from diagonal angle',()=>{
 const fit=normalizeCalibration({width:90,diagonal:25});
 const [out]=fitNotes([{...n(3,0,-.62,0),dx:1}],fit);
 assert.ok(Math.abs(out.x+.558)<1e-8);
 assert.deepEqual([out.dx,out.dy],[1,0]);
});
test('dense chart gets an optional first hurdle with a clear dodge window',()=>{
 const notes=Array.from({length:75},(_,i)=>n(i*.35,i%2,i%2?.255:-.255));
 const settings={duration:27,bpm:120,enabled:true,difficulty:'normal'};
 const gaps=planAgilityGates(notes,settings);
 assert.equal(gaps.length,0);
 const result=planGateSwipes(notes,gaps,settings);
 assert.equal(result.gates.length,0,'avoid removing more than two notes for the first Normal gate');
 const relaxed=Array.from({length:48},(_,i)=>n(i*.62,i%2,i%2?.255:-.255));
 const clean=planGateSwipes(relaxed,[],{...settings,duration:31,sustains:[{t:14.56,end:15.2},{t:18.28,end:19.2}]});
 assert.equal(clean.gates.length,1);
 assert.ok(clean.notes.every(note=>Math.abs(note.t-clean.gates[0].t)>.53));
 assert.deepEqual(planGateSwipes(relaxed,clean.gates,{...settings,enabled:false}),{notes:relaxed,gates:[]});
});
test('a gate counts a paw even if the head cleared it, but not the open side',async()=>{
 const {gateTouchesPaw,gateTouchesHead}=await import('./agility.mjs');
 const gate={t:4,side:1};
 const point=(x,z)=>[[x,-.3,z],[x,-.32,z-.12]];
 assert.equal(gateTouchesHead(gate,4,-.36,0,0),false);
 assert.equal(gateTouchesPaw(gate,4-.2,point(.25,-.53)),true);
 assert.equal(gateTouchesPaw(gate,4-.2,point(-.43,-.53)),false);
 assert.equal(gateTouchesPaw(gate,4,point(.4,-.33),point(.4,.13),.04),true);
 assert.equal(gateTouchesPaw(gate,4,point(.4,-.33),point(.4,.13),.4),false);
});
test('agility placement prefers a sustained sound and stays rare',()=>{
 const notes=Array.from({length:14},(_,i)=>n(i*8,0,-.255));
 const settings={duration:113,bpm:120,enabled:true,difficulty:'easy',sustains:[{t:30,end:31},{t:80,end:83}]};
 const gates=planAgilityGates(notes,settings);
 assert.equal(gates.length,2);
 assert.ok(gates.every(gate=>gate.sustained));
});
