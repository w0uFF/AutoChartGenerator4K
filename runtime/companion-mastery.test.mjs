import test from "node:test";
import assert from "node:assert/strict";
import {
  awardCompanionMastery, companionMasteryAllows, companionMasteryStatus,
  COMPANION_MASTERY_IDS, COMPANION_MASTERY_TIERS, COMPANION_MASTERY_VERSION,
  emptyCompanionMastery, readCompanionMastery
} from "./companion-mastery.mjs";

const result = (overrides = {}) => ({companionId:"beauceron",trackId:"mon-petit",goals:["precision","combo","clean"],
  mode:"campaign",human:true,...overrides});

test("Campaign and Co-op share the played companion's progress but separate different companions and profiles",()=>{
  const profileA=emptyCompanionMastery(),profileB=emptyCompanionMastery();
  const solo=awardCompanionMastery(profileA,result({won:false}));
  const coop=awardCompanionMastery(solo.state,result({trackId:"dog-goofy-dog",mode:"coop"}));
  const otherDog=awardCompanionMastery(coop.state,result({companionId:"staffie"}));
  assert.equal(solo.earned,3);
  assert.deepEqual(coop.opened,["background"]);
  assert.equal(companionMasteryStatus(otherDog.state,"beauceron").points,6);
  assert.equal(companionMasteryStatus(otherDog.state,"staffie").points,3);
  assert.equal(companionMasteryStatus(profileB,"beauceron").points,0);
  assert.deepEqual(profileA,emptyCompanionMastery());
});

test("the same track goals do not farm points on retries or different difficulties",()=>{
  const first=awardCompanionMastery(null,result({difficulty:"easy"}));
  const replay=awardCompanionMastery(first.state,result({difficulty:"expert",mode:"coop",goals:["precision","combo","holds","clean"]}));
  assert.equal(replay.earned,0);
  assert.equal(replay.state,first.state);
  const one=awardCompanionMastery(null,result({goals:["precision","precision"]}));
  assert.equal(one.earned,1);
  assert.equal(awardCompanionMastery(one.state,result({mode:"coop"})).earned,2);
});

test("the four cosmetic purchase gates open in order regardless of view",()=>{
  let state;
  const check=(role,expected)=>assert.equal(companionMasteryAllows(state,"beauceron",role),expected);
  assert.deepEqual(COMPANION_MASTERY_TIERS.map(({points})=>points),[4,10,18,30]);
  for(let i=1;i<=10;i++){
    state=awardCompanionMastery(state,result({trackId:"song-"+i})).state;
    for(const {role,points} of COMPANION_MASTERY_TIERS)check(role,i*3>=points);
  }
  assert.equal(companionMasteryStatus(state,"beauceron").next,null);
  assert.equal(companionMasteryStatus(state,"cat-boss").valid,false);
  assert.equal(COMPANION_MASTERY_IDS.length,9);
  assert.deepEqual(readCompanionMastery(JSON.parse(JSON.stringify(state)),{strict:true}),state);
});

test("no mastery for bots, non-Campaign matches, or unknown values",()=>{
  const empty=emptyCompanionMastery();
  for(const invalid of [{human:false},{human:undefined},{mode:"free"},{mode:"replay"},{mode:"ffa"},
      {goals:["score"]},{companionId:"cat-boss"},{trackId:"../foo"},{trackId:"empty:key"}]){
    assert.equal(awardCompanionMastery(empty,result(invalid)).earned,0);
  }
});

test("strict import protects against malformed ledgers and future versions are not overwritten",()=>{
  const damaged={version:COMPANION_MASTERY_VERSION,dogs:{beauceron:["one:precision","one:precision","oops"],cat:["two:combo"]}};
  assert.throws(()=>readCompanionMastery(damaged,{strict:true}),/invalid companion mastery/i);
  assert.deepEqual(readCompanionMastery(damaged),{version:1,dogs:{beauceron:["one:precision"]}});
  const newer={version:2,dogs:{}};
  assert.equal(awardCompanionMastery(newer,result()).state,newer);
  assert.equal(awardCompanionMastery(newer,result()).earned,0);
  assert.deepEqual(readCompanionMastery(undefined,{strict:true}),emptyCompanionMastery());
});

test("Free Play credits only new A–SSS thresholds per dog and song, across difficulties",async()=>{
  const {awardFreePlayMastery}=await import("./companion-mastery.mjs");
  const input={companionId:"beauceron",trackId:"dog-force",eligible:true};
  const first=awardFreePlayMastery(null,{...input,rank:"A"});
  assert.equal(first.earned,.5);
  assert.equal(first.medalPoints,2);
  assert.equal(awardFreePlayMastery(first.state,{...input,rank:"B"}).saved,undefined);
  assert.equal(awardFreePlayMastery(first.state,{...input,rank:"A"}).medalPoints,0);
  assert.equal(awardFreePlayMastery(first.state,{...input,rank:"SSS",eligible:false}).medalPoints,0);
  const higher=awardFreePlayMastery(readCompanionMastery(first.state,{strict:true}),{...input,rank:"S"});
  assert.equal(higher.earned,.5);
  assert.equal(higher.medalPoints,2);
  assert.equal(companionMasteryStatus(higher.state,input.companionId).points,1);
  assert.equal(awardFreePlayMastery(higher.state,{...input,companionId:"staffie",rank:"A"}).earned,.5);
});

test("Campaign and Free Play on the same song count the larger share, not both",async()=>{
  const {awardFreePlayMastery}=await import("./companion-mastery.mjs");
  const input={companionId:"beauceron",trackId:"dog-force",eligible:true};
  const practice=awardFreePlayMastery(null,{...input,rank:"SSS"});
  assert.equal(practice.earned,2);
  const partial=awardCompanionMastery(practice.state,{...input,mode:"campaign",human:true,goals:["combo"]});
  assert.equal(partial.saved,true);
  assert.equal(partial.earned,0);
  const done=awardCompanionMastery(partial.state,{...input,mode:"coop",human:true,goals:["precision","holds"]});
  assert.equal(done.earned,1);
  assert.equal(companionMasteryStatus(done.state,input.companionId).points,3);
  assert.throws(()=>readCompanionMastery({...done.state,practice:{beauceron:{"dog-force":5}}},{strict:true}));
});
