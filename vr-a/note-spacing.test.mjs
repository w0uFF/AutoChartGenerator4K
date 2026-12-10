import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spaceAttacks,openDoubles,noteApproach} from './note-spacing.mjs';
import {sliceChart,noteDepth,hitDepth,validCut} from './chart.mjs';
test('microclusters are trimmed without shifting musical timestamps',()=>{
 const rows=[{t:0,hand:0},{t:.06,hand:1},{t:.32,hand:0},{t:.65,hand:0},{t:.652,hand:1},{t:.76,hand:0}];
 assert.deepEqual(spaceAttacks(rows,'hard').map(n=>n.t),[0,.32,.65,.652]);
});
test('opposite hands on the same beat get clearance and singles keep their positions',()=>{
 const rows=[{t:1,hand:0,x:-.18},{t:1,hand:1,x:.18},{t:1.55,hand:0,x:-.18}];
 const next=openDoubles(rows);
 assert.equal(next[1].x-next[0].x,.58);
 assert.equal(next[2],rows[2]);
});
test('scroll speed preserves hit timing and reading window is bounded',()=>{
 const easy=noteApproach('easy',1),hard=noteApproach('hard',1),fast=noteApproach('hard',1.75);
 assert.ok(easy.horizon>hard.horizon&&hard.horizon>fast.horizon&&fast.horizon>.88);
 assert.ok(fast.speed>hard.speed);
 for(const {speed} of [easy,hard,fast]){
  assert.equal(noteDepth(2,2,hitDepth,speed),hitDepth);
  const note={t:2,x:0,y:0,hand:0,dy:-1};
  const from=[[0,.10,hitDepth],[0,.10,hitDepth]],to=[[0,-.10,hitDepth],[0,-.10,hitDepth]];
  assert.equal(validCut(note,0,2,from,to,.05,speed),true);
 }
});
test('generated narrow-lane doubles do not overlap near the hit line',()=>{
 const chart={duration:5,bpm:120,notes:[{t:1,lane:1},{t:1,lane:2},{t:1.055,lane:3},{t:1.66,lane:2}]};
 const notes=sliceChart(chart,{difficulty:'hard'}),doubles=notes.filter(n=>n.t===1);
 assert.equal(doubles.length,2);
 assert.ok(Math.abs(doubles[0].x-doubles[1].x)>=.50);
 assert.ok(notes.every(n=>n.t!==1.055));
});
