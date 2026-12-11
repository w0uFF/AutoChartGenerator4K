import test from "node:test";
import assert from "node:assert/strict";
import {normalizeWuffRunResult} from "../runtime/wuffrun-history.mjs";

const chart={version:4,difficulty:"normal",duration:8,route:[{t:0,dir:1,level:0}],obstacles:[{t:1,action:"jump"},{t:2,action:"slide",hold:.8},{t:4,action:"paw"}]};
const raw={track:{id:"dog-force",title:"Dog Force"},failed:false,score:{accuracy:100,score:1e6,maxCombo:3,total:3,perfect:3,good:0,miss:0},
  replay:{version:1,difficulty:"normal",chart,events:[{t:1,action:"jump",down:true}],endedAt:8,failed:false}};
test("runner results are Free Play, not shared with mania results",()=>{
  const data=normalizeWuffRunResult(raw);
  assert.equal(data.mode,"free");
  assert.equal(data.gameMode,"wuffrun");
  assert.equal(data.score,1e6);
  assert.equal(data.runnerStats.perfect,3);
  assert.equal(data.trackId,"dog-force");
});
test("reject malformed chart, timing, event order and summary",()=>{
  assert.equal(normalizeWuffRunResult({...raw,score:{...raw.score,total:2}}),null);
  assert.equal(normalizeWuffRunResult({...raw,replay:{...raw.replay,chart:{...chart,obstacles:[]}}}),null);
  assert.equal(normalizeWuffRunResult({...raw,replay:{...raw.replay,events:[{t:1,action:"jump",down:true},{t:.8,action:"jump",down:false}]}}),null);
  assert.equal(normalizeWuffRunResult({...raw,replay:{...raw.replay,events:[{t:9,action:"jump",down:true}]}}),null);
});
