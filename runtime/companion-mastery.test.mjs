import test from "node:test";
import assert from "node:assert/strict";
import {
  awardCompanionMastery, companionMasteryAllows, companionMasteryStatus,
  COMPANION_MASTERY_IDS, COMPANION_MASTERY_TIERS, COMPANION_MASTERY_VERSION,
  emptyCompanionMastery, readCompanionMastery, coopBossMasteryFinish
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

test("Boss Finale awards all newly cleared difficulties and never pays twice across Solo and Co-op",()=>{
  const boss=result({trackId:"cat-boss-finale",goals:[],bossWon:true});
  const expert=awardCompanionMastery(null,{...boss,difficulty:"expert"});
  assert.equal(expert.earned,4);
  assert.deepEqual(expert.opened,["background"]);
  for(const difficulty of ["easy","normal","hard","expert"]){
    assert.equal(awardCompanionMastery(expert.state,{...boss,mode:"coop",difficulty}).earned,0);
  }
  const easy=awardCompanionMastery(expert.state,{...boss,companionId:"staffie",difficulty:"easy"});
  assert.equal(easy.earned,1);
  const hard=awardCompanionMastery(easy.state,{...boss,companionId:"staffie",mode:"coop",difficulty:"hard"});
  assert.equal(hard.earned,2);
  assert.equal(companionMasteryStatus(hard.state,"staffie").points,3);
  assert.equal(companionMasteryStatus(hard.state,"beauceron").points,4);
  assert.deepEqual(readCompanionMastery(JSON.parse(JSON.stringify(hard.state)),{strict:true}),hard.state);
});

test("Existing Boss Finale credit stays earned, without guessing a higher difficulty",()=>{
  const legacy={...emptyCompanionMastery(),finale:{beauceron:true}};
  assert.equal(companionMasteryStatus(legacy,"beauceron").points,1);
  const boss=result({trackId:"cat-boss-finale",goals:[],bossWon:true});
  assert.equal(awardCompanionMastery(legacy,{...boss,difficulty:"easy"}).earned,0);
  const expert=awardCompanionMastery(legacy,{...boss,difficulty:"expert"});
  assert.equal(expert.earned,3);
  assert.equal(companionMasteryStatus(expert.state,"beauceron").points,4);
  assert.throws(()=>readCompanionMastery({...legacy,finale:{beauceron:"nightmare"}},{strict:true}));
});

test("Boss credit requires a real win on an eligible Campaign difficulty",()=>{
  const boss=result({trackId:"cat-boss-finale",goals:[],bossWon:true,difficulty:"expert"});
  for(const overrides of [{bossWon:false},{human:false},{mode:"free"},{trackId:"other"},
      {difficulty:undefined},{difficulty:"insane"}]){
    assert.equal(awardCompanionMastery(null,{...boss,...overrides}).earned,0);
  }
});

test("All four expedition formats award separate, weighted mastery milestones",()=>{
  const boss=result({trackId:"cat-boss-finale",goals:[],bossWon:true,difficulty:"expert"});
  let state={...emptyCompanionMastery(),finale:{beauceron:true}};
  for(const [route,points] of [["route-3",4],["route-5",5],["route-7",6],["route-all",7]]){
    const first=awardCompanionMastery(state,{...boss,route});
    assert.equal(first.earned,points);
    assert.equal(awardCompanionMastery(first.state,{...boss,route,mode:"coop"}).earned,0);
    assert.equal(awardCompanionMastery(first.state,{...boss,route,difficulty:"normal"}).earned,0);
    state=readCompanionMastery(JSON.parse(JSON.stringify(first.state)),{strict:true});
  }
  assert.equal(companionMasteryStatus(state,"beauceron").points,23);
  assert.equal(companionMasteryStatus(state,"staffie").points,0);
});

test("An upgrade pays only newly unlocked difficulties on its own route",()=>{
  const boss=result({trackId:"cat-boss-finale",goals:[],bossWon:true,route:"route-5"});
  const normal=awardCompanionMastery(null,{...boss,difficulty:"normal"});
  assert.equal(normal.earned,2.5);
  assert.equal(awardCompanionMastery(normal.state,{...boss,difficulty:"hard",mode:"coop"}).earned,1.25);
  assert.equal(awardCompanionMastery(normal.state,{...boss,difficulty:"normal",route:"route-7"}).earned,3);
  assert.equal(awardCompanionMastery(null,{...boss,difficulty:"expert",route:"route-9"}).earned,0);
  assert.throws(()=>readCompanionMastery({version:1,dogs:{},finaleRoutes:{beauceron:{"route-9":"expert"}}},{strict:true}));
});

test("Co-op route mastery uses the lowest full-run setting, never a late guest's final setting",()=>{
  const team={strategic:true,won:true,done:true,collection:"route-all",fullRunSeats:[0,1],careerLevels:{0:"hard",1:"normal"}};
  assert.deepEqual(coopBossMasteryFinish(team,0,"expert"),{difficulty:"hard",route:"route-all"});
  assert.deepEqual(coopBossMasteryFinish(team,1,"expert"),{difficulty:"normal",route:"route-all"});
  assert.deepEqual(coopBossMasteryFinish(team,2,"expert"),{difficulty:"expert",route:null});
  assert.deepEqual(coopBossMasteryFinish({...team,done:false},0,"expert"),{difficulty:"expert",route:null});
  assert.deepEqual(coopBossMasteryFinish({...team,collection:"boss-finale"},0,"expert"),{difficulty:"expert",route:null});
});
