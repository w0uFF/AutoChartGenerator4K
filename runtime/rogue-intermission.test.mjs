import test from "node:test";
import assert from "node:assert/strict";
import {rivalOffers,applyRivalOffer,perkOffers,roguePerkReward,rogueRivalPressure} from "./rogue-intermission.mjs";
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
test("perks draw three distinct options, pressure never changes chart rules",()=>{
  const seen=new Set();
  for(let turn=0;turn<40;turn++){
    const options={seed:"test-"+turn,index:2,boss:turn%2===0};
    const cards=perkOffers(options);
    assert.equal(new Set(cards.map(row=>row.id)).size,3);
    assert.deepEqual(perkOffers(options),cards);
    for(const card of cards)seen.add(card.id);
  }
  assert.ok(seen.has("double-down"));
  assert.ok(rogueRivalPressure("double-down")<1&&rogueRivalPressure("pressure")>1);
  assert.equal(roguePerkReward("double-down"),7);
  assert.equal(roguePerkReward("combo",{maxCombo:40,notes:100}),4);
  assert.equal(roguePerkReward("combo",{maxCombo:39,notes:100}),0);
  assert.equal(roguePerkReward("closer",{margin:30000}),4);
});
