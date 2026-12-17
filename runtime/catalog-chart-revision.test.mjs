import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const src = readFileSync(new URL("./game-exp6-81.js",import.meta.url),"utf8");
const policy = src.slice(src.indexOf("const archivedReplayTracks"), src.indexOf('var tab = "home";',src.indexOf("const archivedReplayTracks")));
const replay = src.slice(src.indexOf("function replayTrack("),src.indexOf("var storedDuelIds"));
const solo = src.slice(src.indexOf("function profileFreePlayScores("),src.indexOf("function rankedLibraryResult("));
const print = src.slice(src.indexOf("function chartFingerprint("),src.indexOf("// src/opponent-playout.js"));
const fixture = version => ({version,difficulty:"hard",duration:20,notes:[{t:1,lane:1}]});
function setup() {
  const original=fixture("old");
  const remap=fixture("new");
  const track={id:"test",title:"Test song",official:true,legacyChart:"assets/charts/old.json",charts:{hard:remap}};
  const oldStore=new Map([[track.id,[{score:990000}]]]);
  let requests=0;
  let history=[];
  const bindings={
    tracks:[track],custom:[],tab:"home",game:null,validAsset:x=>x==="assets/charts/old.json",
    fetch:async()=>{requests++;return {ok:true,json:async()=>({hard:original})};},
    readRunHistory:()=>history,renderScores(){},
    store:{campaignSaves:{slots:[]}},getSeasonScores:id=>oldStore.get(id)??[],
    personalFreeRankRuns:()=>new Map([["test/hard",history]]),getCampaignScores:()=>[]
  };
  const api = new Function(...Object.keys(bindings),print+policy+replay+solo+"\nreturn {chartFingerprint,replayTrack,findReplayChart,chartScoreId,profileFreePlayScores,loadPreviousOfficialCharts};")(...Object.values(bindings));
  const pending=(chart,score)=>({trackId:"test",difficulty:"hard",score,fingerprint:api.chartFingerprint(chart),events:[]});
  history=[pending(original,990000),pending(remap,800000)];
  return {api,original,remap,track,oldStore,history,requests:()=>requests};
}
test("a previous chart is loaded once and must match the old replay exactly",async()=>{
  const {api,track,original,history,requests}=setup();
  assert.equal(api.replayTrack(history[0]),null);
  assert.equal(api.replayTrack(history[1]),track);
  const old=await Promise.all([api.findReplayChart(history[0]),api.findReplayChart(history[0])]);
  assert.equal(requests(),1);
  assert.equal(old[0].charts.hard,original);
  assert.equal(old[0].id,track.id);
  assert.equal(await api.findReplayChart({...history[0],fingerprint:"pf1-incorrect"}),null);
  assert.equal(await api.findReplayChart({...history[0],fingerprint:""}),null);
});
test("new bests use the new score bucket and never inherit the old chart rating",()=>{
  const {api,track,oldStore}=setup();
  assert.equal(api.chartScoreId(track),"test-chart855");
  assert.deepEqual(api.profileFreePlayScores(track,"hard").map(x=>x.score),[800000]);
  oldStore.set(api.chartScoreId(track),[{score:810000}]);
  assert.deepEqual(api.profileFreePlayScores(track,"hard").map(x=>x.score),[810000,800000]);
  assert.equal(oldStore.get(track.id)[0].score,990000);
  assert.equal(api.chartScoreId({...track,official:false}),track.id);
});
