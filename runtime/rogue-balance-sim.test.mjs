import test from "node:test";
import assert from "node:assert/strict";
import {awardCampaignEconomy,buyCampaignLoadout,emptyCampaignEconomy,quoteCampaignLoadout} from "./campaign-economy.mjs";

const tiers = ["easy","normal","hard","expert"];
const scenarios = {
  "learning Normal":[[.96,.83],[.86,.72],[.63,.48],[.40,.30]],
  "comfortable on Hard":[[.995,.97],[.97,.92],[.93,.83],[.73,.60]],
  "consistent on Expert":[[.998,.99],[.992,.97],[.978,.91],[.936,.84]]
};
const base = 1000, runId = "balance-sim";
const prizeWallet = () => ({...emptyCampaignEconomy(), earned:base});

/**
 * Exact expectation under an explicit, independent per-attempt win model.
 * Fresh run results flow through the production economy. Excludes one-time
 * objectives, downtime, upgrades, chart length variance and skill changes.
 * Cash points only: retained gear is not counted as points or a cash refund.
 */
function simulate({level, length, chances, loadout="none", resetAfter=Infinity, songMinutes=3, bonusPerk=0}) {
  const started = prizeWallet();
  const purchase = buyCampaignLoadout(started, runId, loadout, level,length+1);
  assert.ok(purchase.ok);
  const out = {points:0, minutes:0, clear:0, retry:0, stakePaid:0};
  function path(wallet, j, attempt, life, probability, minutes) {
    if (probability <= 0) return;
    if (j === resetAfter && j <= length) {
      awardCampaignEconomy(wallet,{runId,stageIndex:j,trackId:"sim-abandon",level,won:false,ended:true});
      end(wallet, probability, minutes, false);
      return;
    }
    const boss = j === length;
    let p = chances[Number(boss)];
    // The intervention here is a scenario assumption, not the live bot model.
    if (loadout==="high-stakes" && j >= Math.ceil(length/2)) p = Math.max(0, p - (boss ? .08 : .06));
    const winWallet = structuredClone(wallet), loseWallet = structuredClone(wallet);
    const played = minutes + songMinutes;
    const trackId = boss ? "sim-boss" : "sim-song-"+j;
    const report = {runId,stageIndex:j,trackId,level,boss,fullRun:true,length:length+1};
    const win = awardCampaignEconomy(winWallet,{...report,won:true,ended:boss,perk:j>0&&!boss?bonusPerk:0});
    if (boss) {
      end(winWallet, probability*p, played, true);
      out.stakePaid += win.stakePayout * probability*p;
    } else {
      path(winWallet,j+1,0,life,probability*p,played);
    }
    awardCampaignEconomy(loseWallet,{...report,won:false,retried:life,ended:!life});
    if (life) {
      assert.equal(attempt,0);
      out.retry += probability*(1-p);
      path(loseWallet,j,attempt+1,false,probability*(1-p),played);
    } else {
      end(loseWallet,probability*(1-p),played,false);
    }
  }
  function end(wallet, probability, minutes, cleared) {
    out.points += probability*(wallet.earned-wallet.spent-base);
    out.minutes += probability*minutes;
    out.clear += probability*Number(cleared);
  }
  path(started,0,0,loadout==="second-chance",1,0);
  return {...out, ppm:out.points/out.minutes, cost:purchase.cost};
}
const fixed = number => Math.round(number*1000)/1000;

test("matched-skill 5-track case studies: reliable harder play can out-earn Easy",()=>{
  for (const [label, rows] of Object.entries(scenarios)) {
    const results=rows.map((chances,i)=>simulate({level:tiers[i],length:5,chances}));
    const best=tiers[results.indexOf(results.reduce((a,b)=>a.ppm>b.ppm?a:b))];
    if(process.env.WUFF_BALANCE_REPORT) console.log(label, "repeatable points/min", Object.fromEntries(tiers.map((level,i)=>[level,fixed(results[i].ppm)])), "best:",best,
      "clear rate",Object.fromEntries(tiers.map((level,i)=>[level,fixed(results[i].clear)])));
    assert.ok(results.every(x=>Number.isFinite(x.ppm) && x.ppm>0 && x.clear>=0 && x.clear<=1));
    if (label==="comfortable on Hard") assert.ok(results[2].ppm>results[0].ppm, "A player comfortable on Hard should not have to farm Easy.");
    if (label==="consistent on Expert") assert.ok(results[3].ppm>results[0].ppm, "A player consistent on Expert should not have to farm Easy.");
  }
});

test("takes a real stake and pays only on boss victory, not on deliberate first-leg resets",()=>{
  for (const [i,level] of tiers.entries()) {
    const checks=[3,5,7,24].map(length=>{
      const quote=quoteCampaignLoadout(prizeWallet(),"high-stakes",level,length+1);
      const expectedBonus=Math.round([10,11,13,15][i]*(length+2)*.30);
      const payout=quote.stakeReturn+expectedBonus;
      const threshold=quote.cost/payout;
      assert.equal(quote.bonusPercent,30);
      assert.equal(quote.stakeReturn,0,"The item returns worn, not as a points refund");
      assert.ok(threshold>0);
      if(length===3)assert.ok(threshold>1,"A single short-run win cannot repay the item's whole purchase price in bonus points alone");
      const chances=scenarios["consistent on Expert"][i];
      const plain=simulate({level,length,chances}), stakes=simulate({level,length,chances,loadout:"high-stakes"});
      const reset=simulate({level,length,chances,resetAfter:1});
      const gambleReset=simulate({level,length,chances,resetAfter:1,loadout:"high-stakes"});
      assert.equal(gambleReset.stakePaid,0);
      assert.ok(gambleReset.ppm<reset.ppm);
      assert.ok(Math.abs(stakes.stakePaid-payout*stakes.clear)<1e-8);
      return {length,plain:fixed(plain.ppm),stakes:fixed(stakes.ppm),reset:fixed(reset.ppm),clearWithStake:fixed(stakes.clear),payoutBreakEven:fixed(threshold)};
    });
    if(process.env.WUFF_BALANCE_REPORT) console.log(level, "stake and plain scenarios",checks);
  }
});

test("a paid second chance helps a developing player without multiplying payouts",()=>{
  const results=[3,5,7,24].map(length=>{
    const level="normal", chances=scenarios["learning Normal"][1];
    const plain=simulate({level,length,chances}), protectedRun=simulate({level,length,chances,loadout:"second-chance"});
    assert.ok(protectedRun.clear>plain.clear);
    assert.ok(protectedRun.retry>0 && protectedRun.retry<1);
    assert.equal(protectedRun.stakePaid,0);
    return {length,plain:fixed(plain.ppm),protected:fixed(protectedRun.ppm),
      clear:fixed(plain.clear),protectedClear:fixed(protectedRun.clear)};
  });
  if(process.env.WUFF_BALANCE_REPORT) console.log("Normal second chance",results);
});

test("reports the best repeatable route across all lengths, tiers and loadouts",()=>{
  for (const [label, rows] of Object.entries(scenarios)) {
    const choices=[];
    for (const [i,level] of tiers.entries()) {
      for (const length of [3,5,7,24]) {
        for (const loadout of ["none","second-chance","high-stakes"]) {
          choices.push({level,length,loadout,...simulate({level,length,chances:rows[i],loadout})});
        }
      }
      choices.push({level,length:3,loadout:"reset-after-first",...simulate({level,length:3,chances:rows[i],resetAfter:1})});
    }
    const best=choices.sort((a,b)=>b.ppm-a.ppm)[0];
    assert.notEqual(best.loadout,"reset-after-first","A first-leg reset should not be the best farm in these scenarios.");
    if(process.env.WUFF_BALANCE_REPORT)
      console.log(label,"best tested strategy",`${best.level} · ${best.length}+boss · ${best.loadout}`,
        `${fixed(best.ppm)} pts/min, ${fixed(best.clear*100)}% boss wins`);
  }
});

test("short-run High Stakes is not the best farm for all modeled players",()=>{
  for (const [label, rows] of Object.entries(scenarios)) {
    const choices=[];
    for (const [i,level] of tiers.entries()) {
      for (const length of [3,5,7,24]) {
        const chances=rows[i];
        for(const loadout of ["none","high-stakes"])choices.push({level,length,loadout,...simulate({level,length,chances,loadout})});
      }
    }
    const best=choices.sort((a,b)=>b.ppm-a.ppm)[0];
    const expected=label==="learning Normal"?"easy":label==="comfortable on Hard"?"hard":"expert";
    assert.equal(best.level,expected);
    assert.ok(!(best.length===3&&best.loadout==="high-stakes"));
  }
});
