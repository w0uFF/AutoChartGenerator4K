import test from "node:test";
import assert from "node:assert/strict";
import {createRogueRun,createSoloRevenge,emptyRogueBucket,newSoloExpedition,readRogueProgress,rogueActiveIndex,rogueGoals,rogueResult,settleSoloExpedition} from "./campaign-roguelike-860.mjs";

const route=["opening","middle","finale","cat-boss-finale"];
const stage={index:1,rivals:[
  {id:"rival-1-1",track:"middle",dog:"coast",pattern:"Long notes"},
  {id:"rival-1-2",track:"finale",dog:"polo",pattern:"Fast sections"}
],rival:null,perks:["pressure","prime","double-down"],perk:null};
const bucket=run=>({run,records:[],seed:"session"});
const checkpoint=run=>({level:"hard",buckets:{"route-3/hard":bucket(run)},legacyCleared:[]});
const won={track:"opening",score:90e4,accuracy:91};

test("pre-expedition saves load with exact track order and progress",()=>{
  const legacy={...createRogueRun("session",route),attempts:1,wins:[won]};
  const restored=readRogueProgress(checkpoint(legacy),{strict:true});
  assert.deepEqual(restored.buckets["route-3/hard"].run,legacy);
  assert.equal(rogueActiveIndex(restored.buckets["route-3/hard"],route),1);
});

test("checkpoint round-trip preserves offers, selection and one-track perk",()=>{
  const legacy={...createRogueRun("session",route),attempts:1,wins:[won]};
  const undecided={...legacy,expedition:{...newSoloExpedition("high-stakes"),stages:[stage]}};
  assert.deepEqual(readRogueProgress(structuredClone(checkpoint(undecided)),{strict:true}).buckets["route-3/hard"].run,undecided);
  const picked={...undecided,tracks:["opening","finale","middle","cat-boss-finale"],
    expedition:{...undecided.expedition,stages:[{...stage,rival:"rival-1-2",perk:"double-down"}]}};
  assert.deepEqual(readRogueProgress(structuredClone(checkpoint(picked)),{strict:true}).buckets["route-3/hard"].run,picked);
  assert.throws(()=>readRogueProgress(checkpoint({...picked,tracks:route}),{strict:true}),/Invalid Campaign/);
});

test("loss ends the run except for one Second Chance",()=>{
  assert.equal(settleSoloExpedition(newSoloExpedition(),false).lost,true);
  assert.equal(settleSoloExpedition(newSoloExpedition("high-stakes"),false).lost,true);
  const revived=settleSoloExpedition(newSoloExpedition("second-chance"),false);
  assert.equal(revived.lost,false);
  assert.equal(revived.secondChanceUsed,true);
  assert.equal(settleSoloExpedition(revived,true),revived);
  assert.equal(settleSoloExpedition(revived,false).lost,true);
});

test("solo objectives are chart-relative and failure still earns qualifying marks",()=>{
  const chart={notes:Array.from({length:50},(_,t)=>({t,lane:t%4}))};
  assert.deepEqual(rogueGoals("easy",chart),rogueGoals("expert",chart));
  assert.equal(rogueGoals("expert",chart)[2].id,"clean");
  const run={...createRogueRun("session",route),expedition:newSoloExpedition()};
  const loss=rogueResult(emptyRogueBucket(),run,route[0],chart,"expert",
    {score:620e3,accuracy:88,maxCombo:30,completedHolds:0,counts:{Great:40}},[690e3]);
  assert.equal(loss.won,false);
  assert.deepEqual(loss.earned,["precision","combo","clean"]);
});

test("completed records retain whether the run actually used an aid",()=>{
  const chart={notes:[{t:0,lane:1,end:0}]};
  const run={...createRogueRun("session",route),attempts:4,wins:route.slice(0,-1).map(track=>({...won,track})),
    expedition:{...newSoloExpedition("second-chance"),secondChanceUsed:true,stages:[]}};
  const result=rogueResult(bucket(run),run,route.at(-1),chart,"normal",
    {score:980e3,accuracy:99,maxCombo:1,completedHolds:0,counts:{Perfect:1}},[860e3]);
  const restored=readRogueProgress({level:"normal",buckets:{"route-3/normal":result.bucket},legacyCleared:[]},{strict:true});
  assert.equal(restored.buckets["route-3/normal"].records[0].assisted,true);
});

test("revenge carries the exact track order and dog lineup but no rewards, perks or attempts",()=>{
  const previous={...createRogueRun("session",route),attempts:5,wins:route.map(track=>({...won,track})),
    expedition:{...newSoloExpedition("second-chance"),secondChanceUsed:true,stages:[{...stage,rival:"rival-1-1",perk:"pressure"}]}};
  const lineup=[["beauceron"],["coast"],["polo"],["purrgath"]];
  const revenge=createSoloRevenge("revenge",previous,lineup);
  assert.deepEqual(revenge.tracks,previous.tracks);
  assert.deepEqual(revenge.expedition,{...newSoloExpedition(),lineup});
  assert.equal(revenge.attempts,0);
  assert.deepEqual(revenge.wins,[]);
  assert.deepEqual(readRogueProgress(checkpoint(revenge),{strict:true}).buckets["route-3/hard"].run,revenge);
  assert.equal(createSoloRevenge("session",previous,lineup),null);
  assert.equal(createSoloRevenge("early",{...previous,wins:[won]},lineup),null);
  assert.equal(createSoloRevenge("invalid",previous,lineup.slice(0,3)),null);
});
