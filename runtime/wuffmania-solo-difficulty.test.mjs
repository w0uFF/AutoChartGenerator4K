import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const runtime = readFileSync(process.env.WUFFBEAT_RUNTIME || new URL("./game-exp6-81.js",import.meta.url),"utf8");
const mod = runtime.slice(runtime.indexOf("function modifierAdjustedScore("),runtime.indexOf("// src/multiplayer-lobby-art.js"));
const duel = runtime.slice(runtime.indexOf("var RAW_MAX2 ="),runtime.indexOf("function meetsCoopTarget"));
const solo = runtime.slice(runtime.indexOf("function soloFinalScore("),runtime.indexOf("function modifierLabel("));
const {soloDifficultyBonus,soloFinalScore,soloRunDifficultyBonus,scoreWithDifficultyBonus,versusPoints,soloCampaignResultRow} =
  runInNewContext(mod+duel+solo+"; ({soloDifficultyBonus,soloFinalScore,soloRunDifficultyBonus,scoreWithDifficultyBonus,versusPoints,soloCampaignResultRow});", {
    RAW_MAX:1e6, GAMEPLAY_MODIFIERS:{standard:{scorePercent:0},wide:{scorePercent:-20},tight:{scorePercent:20}},
    gameplayModifier: id => ["wide","tight"].includes(id)?id:"standard",
  });

test("Solo and Multiplayer add identical tier points without changing Solo's base grade score",()=>{
  for(const [tier,expected] of [["easy",0],["normal",10000],["hard",20000],["expert",30000]]){
    assert.equal(soloDifficultyBonus(1e6,tier,"standard",false),expected);
    for(const modifier of ["standard","wide","tight"]) {
      assert.equal(soloFinalScore(891383,modifier,false)+soloDifficultyBonus(891383,tier,modifier,false),versusPoints(891383,tier,modifier));
      assert.equal(soloFinalScore(891383,modifier,true)+soloDifficultyBonus(891383,tier,modifier,true),Math.round(versusPoints(891383,tier,modifier)/2));
    }
  }
});

test("Existing replays and History keep their numbers; only newly earned points are added",()=>{
  const base={mode:"free",diff:"expert",modifier:"standard",prefs:{}};
  assert.equal(soloRunDifficultyBonus(base,800000),24000);
  assert.equal(soloRunDifficultyBonus({...base,replay:{}},800000),0);
  assert.equal(soloRunDifficultyBonus({...base,replay:{difficultyBonus:24000}},800000),24000);
  assert.equal(soloRunDifficultyBonus({...base,group:{}},800000),0);
  assert.equal(soloRunDifficultyBonus({...base,online:{}},800000),0);
  assert.equal(scoreWithDifficultyBonus({score:800000}),800000);
  assert.equal(scoreWithDifficultyBonus({score:800000,difficultyBonus:24000}),824000);
});

test("Solo Campaign gives both sides the same tier without altering the input or places",()=>{
  const player={place:1,result:{score:1e6}}, rival={place:2,result:{score:999999}};
  const p=soloCampaignResultRow(player,"hard"),r=soloCampaignResultRow(rival,"hard");
  assert.equal(p.result.score,1020000);
  assert.equal(r.result.score,1019999);
  assert.equal(player.result.score,1e6);
  assert.equal(p.place,player.place);
  assert.equal(r.place,rival.place);
  assert.equal(soloCampaignResultRow(player,null),player);
});
