import {test} from "node:test";
import assert from "node:assert/strict";
import {
  CAMPAIGN_COSMETICS,emptyCampaignEconomy,readCampaignEconomy,migrateCampaignEconomy,campaignObjectiveGoals,
  earnedCampaignObjectives,campaignTierAllows,quoteCampaignLoadout,buyCampaignLoadout,awardCampaignEconomy
} from "./campaign-economy.mjs";

const play = (wallet, extra={}) => awardCampaignEconomy(wallet, {
  runId:"route-a", stageIndex:0, trackId:"dog-force", level:"normal", won:true, boss:false, fullRun:false, ...extra
});
test("performance goals scale within the chart, not another difficulty ladder", () => {
  const objective=chart=>Object.fromEntries(campaignObjectiveGoals(chart).map(goal=>[goal.id,goal.target]));
  const short={notes:[{t:0},{t:1,end:3}]}, full={notes:Array.from({length:100},(_,t)=>t%2?{t,end:t+1}:{t})};
  assert.deepEqual(objective(short),{precision:85,combo:1,clean:2});
  assert.deepEqual(objective(full),{precision:85,combo:46,holds:39});
  assert.deepEqual(earnedCampaignObjectives(short,{accuracy:92,maxCombo:1,counts:{Marvelous:1,Great:1}}),["precision","combo","clean"]);
  assert.deepEqual(earnedCampaignObjectives(full,{accuracy:86,maxCombo:80,completedHolds:20}),["precision","combo"]);
  assert.deepEqual(campaignObjectiveGoals({notes:[]}),[]);
});
test("legacy points and medals migrate without paying for the same achievement twice", () => {
  const wallet=migrateCampaignEconomy({"dog-force/easy":["precision"],"dog-force/hard":["precision","holds"]},50);
  assert.deepEqual(wallet.goals,["dog-force:precision","dog-force:holds"]);
  const loss=play(wallet,{won:false,earned:["precision","holds","clean"]});
  assert.deepEqual(loss.newGoals,["clean"]);
  assert.equal(loss.points,4);
  assert.equal(play(wallet,{won:false,level:"expert",earned:["clean"]}).points,0);
  assert.equal(wallet.earned,54);
});
test("wins pay once per run leg, even after serialization and returning to the route", () => {
  const wallet=emptyCampaignEconomy();
  assert.equal(play(wallet,{earned:["combo"],perk:3}).points,18);
  const loaded=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
  assert.equal(play(loaded,{earned:["combo"],perk:3}).points,0);
  assert.equal(play(loaded,{stageIndex:1,trackId:"next",level:"hard"}).points,13);
  assert.equal(play(loaded,{runId:"new-route"}).points,11);
});
test("purchased stakes pay once only on boss victory, using the fixed launch quote", () => {
  const wallet=emptyCampaignEconomy();wallet.earned=100;
  const quote=quoteCampaignLoadout(wallet,"high-stakes","hard",4);
  assert.equal(quote.cost,23);assert.equal(quote.payout,29);
  assert.equal(quoteCampaignLoadout(wallet,"high-stakes","hard",6).payout,46);
  assert.equal(quoteCampaignLoadout(wallet,"high-stakes","hard",8).payout,54);
  assert.equal(quoteCampaignLoadout(wallet,"high-stakes","hard",25).payout,69);
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","hard",4).ok,true);
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","hard",4).unchanged,true);
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","hard",25).reason,"started");
  assert.equal(buyCampaignLoadout(wallet,"route-a","second-chance","hard",4).reason,"started");
  assert.equal(wallet.spent,23);
  assert.equal(play(wallet).stakePayout,0);
  const final={stageIndex:3,trackId:"cat-boss-finale",won:true,boss:true,fullRun:true,length:4,level:"hard"};
  assert.equal(play(wallet,final).stakePayout,29);
  assert.equal(play(wallet,final).points,0);
  assert.equal(wallet.tier,"hard");
  assert.equal(campaignTierAllows(wallet,"normal"),true);
  assert.equal(campaignTierAllows(wallet,"expert"),false);
});
test("terminal defeat loses a paid stake; spending insufficient funds changes nothing", () => {
  const wallet=emptyCampaignEconomy();
  assert.equal(buyCampaignLoadout(wallet,"route-a","second-chance","expert",8).ok,false);
  assert.equal(wallet.spent,0);
  wallet.earned=100;
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","normal",8).ok,true);
  assert.equal(play(wallet,{won:false,ended:true,earned:["precision"]}).points,4);
  assert.equal(play(wallet,{stageIndex:3,trackId:"cat-boss-finale",won:true,boss:true,fullRun:true}).points,0);
  assert.equal(wallet.tier,null);
});
test("an invited late finisher earns their boss points, not a full-run tier", () => {
  const wallet=emptyCampaignEconomy();
  assert.equal(play(wallet,{stageIndex:7,trackId:"cat-boss-finale",won:true,boss:true,fullRun:false,level:"expert"}).points,30);
  assert.equal(wallet.tier,null);
  assert.equal(play(wallet,{runId:"route-b",stageIndex:7,trackId:"cat-boss-finale",won:true,boss:true,fullRun:true,level:"expert",length:8}).points,49);
  assert.equal(wallet.tier,"expert");
  assert.equal(campaignTierAllows(wallet,"easy"),true);
});
test("cosmetics have separate explicit tiers and prices", () => {
  assert.deepEqual(CAMPAIGN_COSMETICS["starter-signal-highway"],[20,"easy"]);
  assert.deepEqual(CAMPAIGN_COSMETICS["pack-paws-highway"],[50,"expert"]);
});
