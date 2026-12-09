import {test} from "node:test";
import assert from "node:assert/strict";
import {
  CAMPAIGN_COSMETICS,emptyCampaignEconomy,readCampaignEconomy,migrateCampaignEconomy,campaignObjectiveGoals,
  earnedCampaignObjectives,campaignTierAllows,campaignShopProgress,recordCampaignShopClear,quoteCampaignGear,buyCampaignGear,quoteCampaignLoadout,buyCampaignLoadout,awardCampaignEconomy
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
test("High Stakes pays 30% of credited victories and perks once, excluding goals and full clear awards", () => {
  const wallet=emptyCampaignEconomy();wallet.earned=100;
  const quote=quoteCampaignLoadout(wallet,"high-stakes","hard",4);
  assert.equal(quote.cost,23);assert.equal(quote.bonusPercent,30);assert.equal(quote.stakeReturn,0);
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","hard",4).ok,true);
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","hard",4).unchanged,true);
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","hard",25).reason,"started");
  assert.equal(buyCampaignLoadout(wallet,"route-a","second-chance","hard",4).reason,"started");
  assert.equal(wallet.spent,23);
  assert.equal(play(wallet,{perk:4,earned:["precision"]}).stakePayout,0);
  assert.equal(play(wallet,{perk:4,earned:["precision"]}).points,0);
  const loaded=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
  assert.equal(loaded.runs["route-a"].loadout.stake.eligiblePoints,15);
  assert.equal(play(loaded,{stageIndex:1,trackId:"next",level:"easy"}).points,10);
  const final={stageIndex:3,trackId:"cat-boss-finale",won:true,boss:true,fullRun:true,length:4,level:"hard"};
  const result=play(loaded,final);
  assert.equal(result.stakeBonus,15);
  assert.equal(result.stakeReturn,0);
  assert.equal(result.stakePayout,15);
  assert.equal(result.stakeNextPercent,20);
  assert.equal(play(loaded,final).points,0);
  assert.equal(loaded.tier,"hard");
  assert.equal(campaignTierAllows(loaded,"normal"),true);
  assert.equal(campaignTierAllows(loaded,"expert"),false);
});

test("legacy committed stakes preserve fixed terms after save reload",()=>{
  for(const [length,payout] of [[4,29],[6,46],[8,54],[25,69]]){
    const wallet=readCampaignEconomy({earned:100,spent:23,tier:null,goals:[],runs:{
      "route-a":{claimed:1,ended:false,loadout:{kind:"high-stakes",level:"hard",length}}
    }},{strict:true});
    const retry=buyCampaignLoadout(wallet,"route-a","high-stakes","hard",length);
    assert.equal(retry.payout,payout);
    assert.equal(retry.bonusPercent,0);
    const final=play(wallet,{stageIndex:length-1,trackId:"cat-boss-finale",boss:true,length});
    assert.equal(final.stakePayout,payout);
    assert.equal(final.stakeBonus,0);
  }
});

test("terminal defeat loses a paid stake; spending insufficient funds changes nothing", () => {
  const wallet=emptyCampaignEconomy();
  assert.equal(buyCampaignLoadout(wallet,"route-a","second-chance","expert",8).ok,false);
  assert.equal(wallet.spent,0);
  wallet.earned=100;
  assert.equal(buyCampaignLoadout(wallet,"route-a","high-stakes","normal",8).ok,true);
  assert.equal(play(wallet,{perk:7}).points,18);
  const loss=play(wallet,{stageIndex:1,won:false,ended:true,earned:["precision"]});
  assert.equal(loss.points,4);
  assert.equal(loss.balance,102);
  assert.equal(loss.stakePayout,0);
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

test("Run Gear prepays a real tiered stash, while Standard is always free",()=>{
  const wallet=emptyCampaignEconomy();
  assert.equal(quoteCampaignLoadout(wallet,"none","expert",9).allowed,true);
  assert.equal(quoteCampaignGear(wallet,"none","expert").cost,0);
  assert.equal(quoteCampaignGear(wallet,"none","expert").owned,0);
  assert.equal(buyCampaignGear(wallet,"none","expert").ok,false);
  assert.equal(buyCampaignGear(wallet,"second-chance","expert").reason,"balance");
  assert.equal(wallet.gear,undefined);
  wallet.earned=60;
  assert.equal(buyCampaignGear(wallet,"second-chance","expert").exactOwned,1);
  assert.equal(wallet.spent,27);
  assert.equal(buyCampaignGear(wallet,"second-chance","easy").owned,2);
  assert.equal(wallet.spent,47);
  const resumed=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
  assert.deepEqual(resumed,wallet);
  assert.equal(quoteCampaignGear(resumed,"second-chance","normal").owned,1);
  assert.equal(quoteCampaignGear(resumed,"second-chance","easy").inventoryTier,"easy");
  assert.equal(quoteCampaignLoadout(resumed,"second-chance","hard",4).chargeOnLaunch,0);
  assert.equal(quoteCampaignGear(resumed,"high-stakes","easy").owned,0);
});

test("launch consumes exact then next eligible tier, never charges twice, never consumes a lower tier",()=>{
  const wallet=emptyCampaignEconomy();wallet.earned=71;
  for(const level of ["easy","hard","expert"])assert.ok(buyCampaignGear(wallet,"second-chance",level).ok);
  const spent=wallet.spent;
  assert.equal(buyCampaignLoadout(wallet,"route-a","second-chance","hard",4).inventoryTier,"hard");
  const resumed=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
  const retry=buyCampaignLoadout(resumed,"route-a","second-chance","hard",4);
  assert.equal(retry.unchanged,true);
  assert.equal(retry.chargeOnLaunch,0);
  assert.equal(retry.inventoryTier,"hard");
  assert.equal(quoteCampaignLoadout(resumed,"second-chance","hard",4).owned,1);
  assert.equal(buyCampaignLoadout(resumed,"route-b","second-chance","hard",4).inventoryTier,"expert");
  assert.equal(buyCampaignLoadout(resumed,"route-c","second-chance","expert",4).reason,"balance");
  assert.equal(resumed.spent,spent);
  assert.equal(quoteCampaignLoadout(resumed,"second-chance","easy",4).owned,1);
});

test("higher tier High Stakes token pays at run level, and direct launch still charges run-level cost",()=>{
  const wallet=emptyCampaignEconomy();wallet.earned=80;
  assert.ok(buyCampaignGear(wallet,"high-stakes","expert").ok);
  const launch=buyCampaignLoadout(wallet,"route-a","high-stakes","normal",9);
  assert.equal(launch.inventoryTier,"expert");
  assert.equal(launch.stakeReturn,0);
  assert.equal(wallet.spent,26);
  assert.equal(wallet.gear,undefined);
  assert.equal(play(wallet,{stageIndex:8,trackId:"cat-boss-finale",won:true,boss:true,fullRun:true,length:9,level:"hard"}).stakePayout,8);
  const reused=buyCampaignLoadout(wallet,"route-worn","high-stakes","hard",4);
  assert.equal(reused.bonusPercent,20);
  play(wallet,{runId:"route-worn",won:false,ended:true});
  const fallback=buyCampaignLoadout(wallet,"route-b","high-stakes","hard",4);
  assert.equal(fallback.inventoryTier,null);
  assert.equal(fallback.chargeOnLaunch,23);
  assert.equal(wallet.spent,49);
  assert.equal(buyCampaignLoadout(wallet,"route-b","high-stakes","hard",4).chargeOnLaunch,0);
  assert.equal(wallet.spent,49);
});

test("legacy wallets remain byte-shape compatible and malformed gear cannot import",()=>{
  const legacy=emptyCampaignEconomy();
  assert.deepEqual(readCampaignEconomy(legacy,{strict:true}),legacy);
  for(const gear of [null,[],{none:{easy:1}},{'second-chance':{master:1}},{'high-stakes':{easy:1.5}},{'high-stakes':{easy:10000}}])
    assert.throws(()=>readCampaignEconomy({...legacy,gear},{strict:true}),TypeError);
  const runs={"route-a":{claimed:0,ended:false,loadout:{kind:"high-stakes",level:"expert",length:4,inventoryTier:"easy"}}};
  assert.throws(()=>readCampaignEconomy({...legacy,runs},{strict:true}),TypeError);
});

test("quick-buy exposes only affordable bundle sizes and commits an entire bundle at once",()=>{
  const wallet=emptyCampaignEconomy();wallet.earned=110;
  const quote=quoteCampaignGear(wallet,"second-chance","normal");
  assert.deepEqual(quote.allowedQuantities,[1,5]);
  assert.equal(quote.maxPurchasable,5);
  const original=structuredClone(wallet);
  assert.equal(buyCampaignGear(wallet,"second-chance","normal",10).reason,"balance");
  for(const qty of [0,-5,1.5,2,"5",null])assert.equal(buyCampaignGear(wallet,"second-chance","normal",qty).reason,"invalid");
  assert.deepEqual(wallet,original);
  const purchase=buyCampaignGear(wallet,"second-chance","normal",5);
  assert.equal(purchase.ok,true);
  assert.equal(purchase.totalCost,110);
  assert.equal(purchase.exactOwned,5);
  assert.equal(purchase.balance,0);
  assert.deepEqual(purchase.allowedQuantities,[]);
  assert.equal(buyCampaignLoadout(wallet,"route-a","second-chance","normal",4).exactOwned,4);
  assert.equal(wallet.spent,110);
});

test("bundle purchases never partially exceed available stock capacity",()=>{
  const wallet=emptyCampaignEconomy();wallet.earned=10000;
  wallet.gear={"high-stakes":{hard:9995}};
  assert.deepEqual(quoteCampaignGear(wallet,"high-stakes","hard").allowedQuantities,[1]);
  const original=structuredClone(wallet);
  assert.equal(buyCampaignGear(wallet,"high-stakes","hard",5).reason,"limit");
  assert.deepEqual(wallet,original);
  assert.equal(buyCampaignGear(wallet,"high-stakes","hard").exactOwned,9996);
  assert.equal(wallet.spent,23);
});

test("Co-op sponsorship can only consume a real stocked token, never Medal Points",()=>{
  const wallet={...emptyCampaignEconomy(),earned:100};
  assert.equal(buyCampaignLoadout(wallet,"sponsor-run","second-chance","normal",4,{requireStock:true}).reason,"stock");
  assert.equal(wallet.spent,0);
  assert.equal(buyCampaignGear(wallet,"second-chance","hard",1).ok,true);
  const spendBefore=wallet.spent;
  const gear=buyCampaignLoadout(wallet,"sponsor-run","second-chance","normal",4,{requireStock:true});
  assert.equal(gear.ok,true);
  assert.equal(gear.inventoryTier,"hard");
  assert.equal(wallet.spent,spendBefore);
  assert.equal(buyCampaignLoadout(wallet,"sponsor-run","second-chance","normal",4,{requireStock:true}).unchanged,true);
  assert.equal(wallet.spent,spendBefore);
});

test("shop unlocks require distinct finished tracks and count harder finishes toward easier tiers",()=>{
  const wallet=emptyCampaignEconomy();
  assert.deepEqual(campaignShopProgress(wallet,"easy"),{level:"easy",completed:0,required:3,legacyUnlocked:false,unlocked:false});
  assert.equal(recordCampaignShopClear(wallet,"track-one","hard"),true);
  assert.equal(recordCampaignShopClear(wallet,"track-one","hard"),false);
  assert.equal(recordCampaignShopClear(wallet,"track-one","easy"),false);
  assert.equal(campaignShopProgress(wallet,"easy").completed,1);
  assert.equal(campaignShopProgress(wallet,"expert").completed,0);
  assert.equal(recordCampaignShopClear(wallet,"track-one","expert"),true);
  assert.equal(campaignShopProgress(wallet,"expert").completed,1);
  for(let n=2;n<=10;n++){
    assert.ok(recordCampaignShopClear(wallet,"track-"+n,"expert"));
    for(const [tier,required] of [["easy",3],["normal",5],["hard",7],["expert",10]]){
      const quote=campaignShopProgress(wallet,tier);
      assert.equal(quote.completed,n);
      assert.equal(quote.required,required);
      assert.equal(quote.unlocked,n>=required);
    }
  }
  assert.equal(campaignTierAllows(wallet,"easy"),false);
  assert.deepEqual(readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true}),wallet);
});

test("legacy boss tiers remain entitled; unrelated or invalid shop records cannot change them",()=>{
  const wallet=emptyCampaignEconomy();wallet.tier="hard";
  assert.deepEqual(campaignShopProgress(wallet,"hard"),{level:"hard",completed:0,required:7,legacyUnlocked:true,unlocked:true});
  assert.equal(campaignShopProgress(wallet,"expert").unlocked,false);
  assert.equal(wallet.shopClears,undefined);
  assert.equal(recordCampaignShopClear(wallet,"__proto__","expert"),false);
  assert.equal(recordCampaignShopClear(wallet,"valid","master"),false);
  assert.throws(()=>readCampaignEconomy({...wallet,shopClears:{valid:"master"}},{strict:true}));
  assert.throws(()=>readCampaignEconomy({...wallet,shopClears:[]},{strict:true}));
  const shopClears=Object.fromEntries(Array.from({length:8192},(_,i)=>["song-"+i,"easy"]));
  const capped=readCampaignEconomy({...wallet,shopClears},{strict:true});
  assert.equal(recordCampaignShopClear(capped,"new-song","hard"),false);
  assert.equal(recordCampaignShopClear(capped,"song-0","hard"),true);
  assert.throws(()=>readCampaignEconomy({...wallet,shopClears:{...shopClears,extra:"easy"}},{strict:true}));
});

test("unused Second Chance is reserved while active and unlocked once the run ends",()=>{
  let wallet=emptyCampaignEconomy();
  wallet.earned=100;
  assert.ok(buyCampaignGear(wallet,"second-chance","hard",1).ok);
  assert.ok(buyCampaignLoadout(wallet,"keep-retry","second-chance","normal",4,{requireStock:true}).ok);
  assert.equal(quoteCampaignGear(wallet,"second-chance","normal").owned,0);
  assert.equal(buyCampaignLoadout(wallet,"other-run","second-chance","normal",4,{requireStock:true}).reason,"stock");
  wallet=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
  const result={runId:"keep-retry",level:"normal",trackId:"cat-boss-finale",stageIndex:3,won:true,boss:true,fullRun:true};
  assert.equal(awardCampaignEconomy(wallet,result).secondChanceKept,true);
  assert.equal(awardCampaignEconomy(wallet,result).secondChanceKept,false);
  assert.equal(quoteCampaignGear(wallet,"second-chance","normal").owned,1);
});

test("Second Chance bought when a run starts is consumed only when a retry triggers",()=>{
  let wallet=emptyCampaignEconomy();
  wallet.earned=100;
  assert.ok(buyCampaignLoadout(wallet,"use-retry","second-chance","normal",4).ok);
  assert.equal(wallet.spent,22);
  const retry={runId:"use-retry",level:"normal",trackId:"starter-track",stageIndex:0,won:false,retried:true};
  awardCampaignEconomy(wallet,retry);
  wallet=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
  awardCampaignEconomy(wallet,retry);
  assert.equal(wallet.runs["use-retry"].loadout.retryStatus,"used");
  const result={runId:"use-retry",level:"normal",trackId:"cat-boss-finale",stageIndex:3,won:true,boss:true,fullRun:true};
  assert.equal(awardCampaignEconomy(wallet,result).secondChanceKept,false);
  assert.equal(quoteCampaignGear(wallet,"second-chance","normal").owned,0);
  assert.equal(wallet.spent,22);
});

test("ending a run before a retry returns directly purchased Second Chance to stock",()=>{
  const wallet=emptyCampaignEconomy();
  wallet.earned=100;
  assert.ok(buyCampaignLoadout(wallet,"abandon-run","second-chance","normal",4).ok);
  const abandon={runId:"abandon-run",level:"normal",trackId:"starter-track",stageIndex:0,won:false,ended:true};
  assert.equal(awardCampaignEconomy(wallet,abandon).secondChanceKept,true);
  assert.equal(quoteCampaignGear(wallet,"second-chance","normal").owned,1);
  assert.equal(wallet.spent,22);
});

test("High Stakes keeps a worn copy on each of its first two boss wins and breaks after the third",()=>{
  let wallet=emptyCampaignEconomy();
  wallet.earned=100;
  assert.ok(buyCampaignGear(wallet,"high-stakes","normal").ok);
  for(const [i,rate,bonus] of [[0,30,7],[1,20,4],[2,10,2]]){
    const runId="wear-"+i;
    assert.equal(quoteCampaignLoadout(wallet,"high-stakes","normal",4).bonusPercent,rate);
    assert.equal(buyCampaignLoadout(wallet,runId,"high-stakes","normal",4,{requireStock:true}).bonusPercent,rate);
    assert.equal(quoteCampaignGear(wallet,"high-stakes","normal").owned,0);
    wallet=readCampaignEconomy(JSON.parse(JSON.stringify(wallet)),{strict:true});
    const result={runId,stageIndex:3,trackId:"cat-boss-finale",won:true,boss:true,fullRun:true,length:4,level:"normal"};
    const reward=awardCampaignEconomy(wallet,result);
    assert.equal(reward.stakeBonus,bonus);
    assert.equal(reward.stakeBroke,rate===10);
    assert.equal(reward.stakeNextPercent,rate>10?rate-10:null);
    assert.equal(awardCampaignEconomy(wallet,result).stakeBonus,0);
    assert.equal(quoteCampaignGear(wallet,"high-stakes","normal").owned,rate>10?1:0);
  }
  assert.equal(wallet.spent,20);
});

test("High Stakes loss destroys only the equipped copy; a fresh purchase retains 30%",()=>{
  const wallet=emptyCampaignEconomy();
  wallet.earned=100;
  assert.ok(buyCampaignGear(wallet,"high-stakes","normal").ok);
  assert.ok(buyCampaignGear(wallet,"high-stakes","normal").ok);
  buyCampaignLoadout(wallet,"first","high-stakes","normal",4,{requireStock:true});
  play(wallet,{runId:"first",stageIndex:3,trackId:"cat-boss-finale",won:true,boss:true});
  assert.equal(buyCampaignLoadout(wallet,"worn","high-stakes","normal",4,{requireStock:true}).bonusPercent,20);
  assert.equal(play(wallet,{runId:"worn",won:false,ended:true}).stakeLost,true);
  assert.equal(quoteCampaignGear(wallet,"high-stakes","normal").owned,1);
  assert.equal(quoteCampaignLoadout(wallet,"high-stakes","normal",4).bonusPercent,30);
});

test("an already started pre-9.68 percentage stake keeps its original points refund",()=>{
  const wallet=readCampaignEconomy({earned:100,spent:20,tier:null,goals:[],runs:{"route-a":{claimed:0,ended:false,
    loadout:{kind:"high-stakes",level:"normal",length:4,stake:{returnPoints:20,bonusPercent:30,eligiblePoints:0}}}}},{strict:true});
  const result=play(wallet,{stageIndex:3,trackId:"cat-boss-finale",won:true,boss:true,level:"normal"});
  assert.equal(result.stakeReturn,20);
  assert.equal(result.stakeNextPercent,null);
});
