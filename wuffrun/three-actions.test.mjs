import test from "node:test";
import assert from "node:assert/strict";
import {mixTapPhrases} from "./chart.mjs";

function fixture(step,count=7){
  const obstacles=Array.from({length:count},(_,i)=>({t:Number((1+step*i).toFixed(3)),action:i%2?"paw":"slide"}));
  const chart={version:4,variety:1,difficulty:"hard",duration:8,route:[{t:0,dir:1,level:0}],obstacles};
  const analysis={peaks:obstacles.map(({t},i)=>({t,s:i===2?5:3,band:i===2?0:i%2?4:2})),beat:.5};
  return {chart,analysis};
}

test("a fast two-action phrase can add Jump on an existing low accent without shifting the beat",()=>{
  const {chart,analysis}=fixture(.52);
  const next=mixTapPhrases(chart,analysis);
  assert.deepEqual(next.obstacles.map(n=>n.t),chart.obstacles.map(n=>n.t));
  assert.equal(next.obstacles[2].action,"jump");
  assert.equal(new Set(next.obstacles.map(n=>n.action)).size,3);
  assert.equal(chart.obstacles[2].action,"slide");
});

test("a short intentional motif and physically tight transitions remain unchanged",()=>{
  const short=fixture(.52,4);
  assert.equal(mixTapPhrases(short.chart,short.analysis),short.chart);
  const tight=fixture(.33);
  const mixed=mixTapPhrases(tight.chart,tight.analysis);
  assert.deepEqual(mixed.obstacles.slice(0,-1).map(n=>n.action),tight.chart.obstacles.slice(0,-1).map(n=>n.action));
  assert.deepEqual(mixed.obstacles.map(n=>n.t),tight.chart.obstacles.map(n=>n.t));
});
