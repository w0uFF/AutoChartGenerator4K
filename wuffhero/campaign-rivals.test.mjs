import {test} from "node:test";
import assert from "node:assert/strict";
import {campaignGuitarChart,createCampaignGuitarRival,guitarCampaignGoals,guitarCampaignStats} from "./campaign-rivals.mjs";

const source=Array.from({length:400},(_,i)=>({t:1+i*.11,lane:i%4}));
const track={charts:{expert:{duration:46,bpm:140,notes:source}}};
test("4K and 5K rivals play the same guitar chart as their player",()=>{
  for(const frets of [4,5]){
    const chart=campaignGuitarChart(track,"expert",frets);
    assert.equal(chart.frets,frets);
    assert.equal(chart.notes.some(note=>note.frets.includes(4)),frets===5);
    const rival=createCampaignGuitarRival(chart,{seed:"first-stage"});
    const result=rival.finish();
    assert.equal(result.hits+result.misses,chart.notes.length);
    assert.equal(result.overstrums,0);
    assert.ok(result.score>1000);
  }
});
test("rival result is deterministic across frame rates and can use existing campaign pressure",()=>{
  const chart=campaignGuitarChart(track,"expert",5);
  const a=createCampaignGuitarRival(chart,{seed:"same-encounter"});
  for(let t=0;t<46;t+=.037)a.advance(t);
  const b=createCampaignGuitarRival(chart,{seed:"same-encounter"});
  assert.deepEqual(a.finish(),b.finish());
  const easier=createCampaignGuitarRival(chart,{seed:"same-encounter",pressure:.78}).finish();
  assert.ok(easier.hits<b.finish().hits);
});
test("campaign metrics use guitar judgments, not WuffMania timing tiers",()=>{
  const chart={notes:Array.from({length:10},(_,i)=>({t:i,end:i+Number(i<5)}))};
  const stats=guitarCampaignStats(chart,{score:1450,hits:9,misses:1,overstrums:2,bestCombo:6,completedHolds:4});
  assert.equal(stats.accuracy,75);
  assert.equal(stats.maxCombo,6);
  assert.equal(stats.score,1450);
  assert.equal(stats.counts,undefined);
  assert.deepEqual(guitarCampaignGoals(chart).map(goal=>[goal.metric,goal.target]),[["accuracy",85],["maxCombo",5],["completedHolds",4]]);
});
