import { test } from "node:test";
import assert from "node:assert/strict";
import { captureHistoryResult, normalizeHistoryResult, restoreHistoryTimeline, legacyOpponentTimeline } from "../runtime/history-results-856.mjs";
import { createResultTimeline } from "../runtime/result-lab-840.mjs";

test("round-trip persists authoritative standings, partials and per-player timelines independently",()=>{
  const results=createResultTimeline(5), local={score:800000,accuracy:91,maxCombo:30,counts:{Marvelous:29,Miss:2},total:31,meanOffset:3.74};
  for(let seat=0;seat<4;seat++){
    results.add(seat,500,70000+seat,2,100);
    results.add(seat,1200,130000+seat,6,97);
  }
  const archive=captureHistoryResult(1,[
    {seat:3,name:"Biscuit",bot:true,strength:"easy",difficulty:"normal",result:{...local,score:854000},place:1,titles:["MVP"]},
    {seat:1,name:"Wuff",result:local,place:2},
    {seat:2,name:"Disconnected",state:"disconnected",departureReason:"left",partial:{score:80000,maxCombo:3,accuracy:51}},
    {seat:0,name:"No update",state:"disconnected"}
  ],results);
  const loaded=normalizeHistoryResult(JSON.parse(JSON.stringify(archive)));
  assert.equal(loaded.ownSeat,1);
  assert.deepEqual(loaded.players.map(row=>row.place),[1,2,null,null]);
  assert.equal(loaded.players[1].result.meanOffset,3.74);
  assert.equal(loaded.players[1].result.total,31);
  assert.equal(loaded.players[1].result.counts.Perfect,undefined);
  assert.equal(loaded.players[2].partial.score,80000);
  assert.equal(loaded.players[2].result,null);
  assert.equal(loaded.players[3].partial,null);
  const timelines=restoreHistoryTimeline(loaded.timeline);
  assert.deepEqual(timelines.get(3),[{t:500,score:70003,combo:2,accuracy:100},{t:1200,score:130003,combo:6,accuracy:97}]);
});
test("older replay stages remain measured data, cannot become final results, and tolerate optional accuracy",()=>{
 const group={seat:1,roster:[
   {seat:1,name:"You",difficulty:"normal"},
   {seat:0,name:"Peer",difficulty:"hard",frames:[null,
     {at:700,stage:{t:500,score:100,combo:1}},
     {at:1200,stage:{t:1000,score:200,combo:2,accuracy:100}},
     {at:2400,stage:{t:1000,score:222,combo:11,accuracy:100}}]}
 ]};
 const saved=legacyOpponentTimeline(group,5);
 assert.equal(saved.timeline.end,5000);
 assert.equal(saved.players[0].result,undefined);
 assert.deepEqual(saved.timeline.get(1),[]);
 assert.deepEqual(saved.timeline.get(0),[{t:500,score:100,combo:1,accuracy:null},{t:1000,score:200,combo:2,accuracy:100}]);
});
test("missing and malformed bundles fail closed",()=>{
 assert.equal(normalizeHistoryResult(),null);
 assert.equal(normalizeHistoryResult({version:1,ownSeat:4,players:[]}),null);
 assert.equal(normalizeHistoryResult({version:1,ownSeat:0,players:[null,{seat:0,name:"Tester",result:{score:1,accuracy:NaN,maxCombo:0}}]}),null);
 assert.equal(legacyOpponentTimeline({seat:0,roster:[]},NaN),null);
});
