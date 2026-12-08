import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignActiveEffects, soloHighStakesActive } from "./campaign-active-effects.mjs";

test("the selected stage card and its difficulty-scaled condition are visible together", () => {
  const view=campaignActiveEffects({perkId:"clean",level:"hard"});
  assert.deepEqual(view.effects,[{kind:"neutral",scope:"This track",name:"Clean Take",
    detail:"Win with at least 90% accuracy for 5 extra medal points."}]);
  assert.equal(campaignActiveEffects({perkId:"ghost-notes"}).summary[0],"Ghost notes on");
  assert.match(campaignActiveEffects({pending:true}).empty,/No card locked in/);
});

test("combined boss and player timing use the effective window, not added percentages", () => {
  const view=campaignActiveEffects({perkId:"wide-window",bossWindow:.8});
  assert.deepEqual(view.summary,["Hit windows 10.4% narrower"]);
  assert.deepEqual(view.effects.map(x=>x.kind),["upgrade","rule"]);
  assert.equal(campaignActiveEffects({perkId:"tight-window",stageAvailable:false}).summary.length,0);
});

test("a run's equipped gear remains distinct from the upcoming card", () => {
  const view=campaignActiveEffects({perkId:"head-start",rivalLevels:["easy","expert"],
    loadout:"second-chance",retryUsed:true,coop:true});
  assert.match(view.effects[0].detail,/14,000–26,000-point lead/);
  assert.match(view.effects[1].detail,/already used/);
  assert.equal(view.effects[1].inactive,true);
  assert.equal(view.effects[1].scope,"Whole run");
});

test("High Stakes summarizes the real activation point and boss-win-only payout", () => {
  const expedition={modifier:"high-stakes"};
  assert.equal(soloHighStakesActive(expedition,1,4),false);
  assert.equal(soloHighStakesActive(expedition,2,4),true);
  const view=campaignActiveEffects({loadout:expedition.modifier,stakeActive:true,coop:true});
  assert.match(view.effects[0].detail,/tougher on this track/);
  assert.match(view.effects[0].detail,/sponsor gets the stake back plus 30%.*if the team beats the boss/);
});

test("future permanent effects can appear without creating any default permanent buff", () => {
  assert.deepEqual(campaignActiveEffects().effects,[]);
  const view=campaignActiveEffects({permanent:[{name:"Example",detail:"Configured permanent effect."}]});
  assert.equal(view.effects[0].scope,"Permanent");
});
