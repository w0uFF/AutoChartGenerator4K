import test from "node:test";
import assert from "node:assert/strict";
import {rivalOffers,applyRivalOffer,perkOffers,roguePerk,roguePerkPoints,roguePerkDescription,roguePerkReward,rogueRivalPressure,rogueRivalPressureWindow,rogueRivalScoreBonus,roguePlayerModifier,replaceRetiredRisk,validPerkDraft,ghostNoteCutoff} from "./rogue-intermission.mjs";
import {BOSS_TRACK} from "./campaign-procedural-872.mjs";

const ids=["alpha","beta","gamma","delta","epsilon","zeta","eta","theta"];
const levels=Object.fromEntries(ids.map((id,i)=>[id,{chapter:i<4?"one":"two",levels:{normal:{
  density:2+i*.18,peak:3+i*.3,holdsOutOf:.11,patterns:{rolls:.09,lnLayering:.14,trills:.04}
}}}]));
const dogs=["beauceron","collie","aussie","swiss","staffie"];
const base={seed:"dog-battle",index:1,order:[...ids.slice(0,5),BOSS_TRACK],pool:[...ids,BOSS_TRACK],trackInfo:levels,difficulty:"normal",dogs};

test("opponents are deterministic after reload and do not replay used tracks or the companion",()=>{
  const config={...base,avoidDogs:["collie","aussie"]};
  const cards=rivalOffers(config);
  assert.equal(cards.length,2);
  assert.deepEqual(rivalOffers(structuredClone(config)),cards);
  assert.equal(new Set(cards.map(row=>row.dog)).size,2);
  for(const card of cards){
    assert.notEqual(card.track,ids[0]);
    assert.notEqual(card.track,BOSS_TRACK);
    assert.ok(!config.avoidDogs.includes(card.dog));
    const order=applyRivalOffer(config.order,1,card);
    assert.equal(order[0],ids[0]);
    assert.equal(order[1],card.track);
    assert.equal(order.at(-1),BOSS_TRACK);
    assert.equal(new Set(order).size,config.order.length);
  }
  assert.equal(applyRivalOffer(base.order,1,{track:ids[0]}),null);
});
test("all tracks still offers different rivals when only one song remains",()=>{
  const config={...base,index:ids.length-1,order:[...ids,BOSS_TRACK]};
  const cards=rivalOffers(config);
  assert.equal(cards.length,2);
  assert.ok(cards.every(row=>row.track===ids.at(-1)));
  assert.notEqual(cards[0].dog,cards[1].dog);
  assert.deepEqual(rivalOffers({...config,index:ids.length}),[]);
});
test("perk drafts guarantee an upgrade and a risk, with a possible neutral third card",()=>{
  const counts=new Map(), seen=new Set();
  for(let turn=0;turn<2400;turn++){
    const options={seed:"test-"+turn,index:2+(turn%7)};
    const cards=perkOffers(options),kinds=cards.map(card=>card.kind);
    assert.equal(cards.length,3);
    assert.equal(new Set(cards.map(row=>row.id)).size,3);
    assert.deepEqual(perkOffers(structuredClone(options)),cards);
    assert.ok(kinds.includes("risk")&&kinds.includes("upgrade"));
    const split=kinds.sort().join(",");
    counts.set(split,(counts.get(split)??0)+1);
    for(const card of cards)seen.add(card.id);
  }
  assert.deepEqual(new Set(counts.keys()),new Set(["risk,upgrade,upgrade","risk,risk,upgrade","neutral,risk,upgrade"]));
  assert.ok([...counts.values()].every(count=>count>650&&count<950));
  assert.deepEqual(seen,new Set(["pressure","cold-start","wide-window","double-down","head-start","combo-chase","tight-window","ghost-notes","prime","clean","combo","closer"]));
});
test("perk effects are bounded and apply to rival performance, not chart rules",()=>{
  assert.ok(rogueRivalPressure("double-down")<1&&rogueRivalPressure("pressure")>1);
  assert.equal(rogueRivalPressureWindow("pressure"),undefined);
  assert.equal(rogueRivalPressureWindow("constructor"),undefined);
  assert.deepEqual(rogueRivalPressureWindow("cold-start"),{phase:"opening",multiplier:1.29});
  assert.deepEqual(rogueRivalPressureWindow("final-rush"),{phase:"closing",multiplier:.77});
  assert.equal(rogueRivalPressure("cold-start"),1);
  assert.equal(rogueRivalPressure("final-rush"),1);
  assert.equal(roguePerkReward("double-down"),7);
  assert.equal(roguePerkReward("final-rush"),6);
  assert.equal(roguePerkReward("cold-start"),0);
});
test("saved bonus objectives remain playable and keep exactly their legacy payouts",()=>{
  for(const id of ["prime","clean","combo","closer"])assert.equal(roguePerk(id)?.kind,"neutral");
  assert.equal(roguePerkReward("prime"),3);
  assert.equal(roguePerkReward("clean",{accuracy:90}),4);
  assert.equal(roguePerkReward("combo",{maxCombo:40,notes:100}),4);
  assert.equal(roguePerkReward("combo",{maxCombo:39,notes:100}),0);
  assert.equal(roguePerkReward("closer",{margin:30000}),4);
});


test("difficulty scales displayed and paid rewards without inverting the risk ladder",()=>{
  const levels=["easy","normal","hard","expert"], basePoints={pressure:0,"cold-start":0,prime:3,clean:4,combo:4,closer:4,"final-rush":6,"double-down":7};
  for(const [index,level] of levels.entries()) {
    for(const [id,base] of Object.entries(basePoints)){
      const expected=base?base+index-1:0;
      assert.equal(roguePerkPoints(id,level),expected);
      assert.equal(roguePerkReward(id,{level,accuracy:90,maxCombo:40,notes:100,margin:30000}),expected);
      const description=roguePerkDescription(id,level);
      if(expected)assert.ok(description.endsWith("for "+expected+" extra medal points."));
      else assert.doesNotMatch(description,/medal points/);
    }
    assert.ok(roguePerkPoints("clean",level)<roguePerkPoints("final-rush",level));
    assert.ok(roguePerkPoints("final-rush",level)<roguePerkPoints("double-down",level));
  }
  assert.equal(roguePerkPoints("double-down","__proto__"),7);
  assert.equal(roguePerkReward("clean",{level:"expert",accuracy:89.99}),0);
  assert.equal(roguePerkReward("closer",{level:"expert",margin:29999}),0);
  assert.equal(roguePerkDescription("closer","expert"),"Win by at least 30,000 score for 6 extra medal points.");
  assert.equal(roguePerkDescription("missing","expert"),"");
});

test("Neutral is random until a missed draft makes it mandatory, including for the finale",()=>{
  for(let turn=0;turn<500;turn++){
    let previousHadNeutral;
    for(let index=1;index<=7;index++){
      const options={seed:"streak-"+turn,index,boss:index===7,previousHadNeutral};
      const draft=perkOffers(options);
      assert.deepEqual(perkOffers(structuredClone(options)),draft);
      assert.equal(draft.filter(card=>card.kind==="neutral").length,
        Number(previousHadNeutral===false||perkOffers({...options,previousHadNeutral:undefined}).some(card=>card.kind==="neutral")));
      assert.equal(new Set(draft.map(card=>card.id)).size,3);
      assert.ok(draft.some(card=>card.kind==="upgrade")&&draft.some(card=>card.kind==="risk"));
      if(index===7)assert.ok(draft.every(card=>card.id!=="closer"));
      previousHadNeutral=draft.some(card=>card.kind==="neutral");
    }
  }
});

test("rival risks produce distinct, bounded scores and preserve old committed Final Rush",()=>{
  assert.equal(rogueRivalScoreBonus("head-start","normal",500,0),18000);
  assert.equal(rogueRivalScoreBonus("head-start","normal",500,499),18000);
  assert.equal(rogueRivalScoreBonus("combo-chase","normal",500,4),0);
  assert.ok(rogueRivalScoreBonus("combo-chase","easy",1100,12)>0);
  assert.equal(rogueRivalScoreBonus("combo-chase","normal",20,10),30000);
  assert.equal(rogueRivalScoreBonus("combo-chase","normal",1,1),30000);
  assert.equal(rogueRivalScoreBonus("combo-chase","normal",500,40),15000);
  assert.equal(rogueRivalScoreBonus("combo-chase","expert",500,999),42000);
  assert.equal(rogueRivalScoreBonus("double-down","expert",500,499),0);
  assert.match(roguePerkDescription("combo-chase","hard"),/36,000.*8 extra medal points/);
  const old=["cold-start","final-rush","double-down"], replacement=replaceRetiredRisk(old,"same-seed",2);
  assert.ok(["head-start","combo-chase"].includes(replacement[1]));
  assert.deepEqual(replacement,replaceRetiredRisk(old,"same-seed",2));
  assert.equal(replacement[2],"double-down");
  assert.equal(old[1],"final-rush");
  assert.equal(roguePerkReward("final-rush"),6);
});

test("player timing does not double-apply when the host already supplied the modifier",()=>{
  assert.equal(roguePlayerModifier("standard","wide-window"),"perk-wide");
  assert.equal(roguePlayerModifier("boss-timing","tight-window"),"boss-perk-tight");
  assert.equal(roguePlayerModifier("boss-perk-tight","tight-window"),"boss-perk-tight");
  assert.equal(roguePlayerModifier("boss-timing","ghost-notes"),"boss-timing");
  assert.ok(ghostNoteCutoff(12,.5)-12>.16);
  assert.ok(ghostNoteCutoff(12,2)-12<.25);
});

test("one fresh opponent can be offered with different songs without forcing repeat dogs",()=>{
  const cards=rivalOffers({...base,dogs:["staffie"]});
  assert.equal(cards.length,2);
  assert.equal(new Set(cards.map(row=>row.track)).size,2);
  assert.ok(cards.every(row=>row.dog==="staffie"));
});


test("boss drafts have exactly one exclusive card of each kind; legacy IDs stay understood",()=>{
  const legacy=perkOffers({seed:"old",index:3});
  const boss=perkOffers({seed:"one",index:3,boss:true});
  assert.deepEqual(boss.map(card=>card.id),["boss-signal-jam","boss-clean-signal","boss-kibble-boost"]);
  assert.deepEqual(boss.map(card=>card.kind),["upgrade","neutral","risk"]);
  assert.deepEqual(perkOffers({seed:"different",index:7,boss:true,previousHadNeutral:true}),boss);
  assert.ok(validPerkDraft(boss,{boss:true}));
  assert.ok(!validPerkDraft(boss,{boss:false}));
  assert.ok(!validPerkDraft(legacy,{boss:true}));
  assert.ok(validPerkDraft(legacy));
});

test("boss effects work through existing simulation and difficulty-scaled rewards",()=>{
  assert.deepEqual(rogueRivalPressureWindow("boss-signal-jam"),{phase:"closing",multiplier:1.26});
  assert.equal(roguePerkReward("boss-signal-jam"),0);
  assert.equal(roguePerkReward("boss-clean-signal",{level:"hard",accuracy:89.99}),0);
  assert.equal(roguePerkReward("boss-clean-signal",{level:"hard",accuracy:90}),5);
  assert.equal(rogueRivalScoreBonus("boss-kibble-boost","hard",300,0),34000);
  assert.equal(roguePerkReward("boss-kibble-boost",{level:"hard"}),9);
  assert.match(roguePerkDescription("boss-kibble-boost","hard"),/34,000.*9 extra medal points/);
});
