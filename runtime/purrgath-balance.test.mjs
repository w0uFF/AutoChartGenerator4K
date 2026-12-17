import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { bossChallenge, BOSS_RIVAL, coopBossRivalSkill } from "./campaign-route-871.mjs";
import { previewRivalVariant } from "../beta/group/match/practice-bot.mjs";
import { campaignGuitarChart, createCampaignGuitarRival } from "../wuffhero/campaign-rivals.mjs";
const charts = JSON.parse(readFileSync(new URL("../assets/charts/cat-boss-finale.json", import.meta.url)));
const runtime = readFileSync(new URL("./game-exp6-81.js", import.meta.url), "utf8");
const modifiers = {
  standard: { id: "standard", windowScale: 1, releaseGrace: .075, scorePercent: 0 },
  "boss-timing": { id: "boss-timing", windowScale: .8, releaseGrace: .075, scorePercent: 0 },
};
const JudgeEngine = runInNewContext(runtime.slice(runtime.indexOf("var WINDOWS ="), runtime.indexOf("var AudioClock ="))+"; JudgeEngine", {
  GAMEPLAY_MODIFIERS: modifiers, gameplayModifier: m => Object.hasOwn(modifiers,m) ? m : "standard",
});
const seeds = Array.from({length: 12}, (_,i) => (Math.imul(i+1, 0x9e3779b9) >>> 0));
const mean = a => a.reduce((x,y)=>x+y,0)/a.length;
for(const level of ["easy","normal","hard","expert"]) {
  const boss=bossChallenge(level);
  for(const mode of ["Mania","Hero 4K","Hero 5K"]) {
    test(mode+" "+level+" on the official finale chart", t => {
      const chart=mode==="Mania"?charts[boss.difficulty]:campaignGuitarChart({charts},boss.difficulty,mode.endsWith("4K")?4:5);
      const result=(difficulty,levelBlend,seed) => mode==="Mania"
        ? previewRivalVariant(chart,{difficulty,levelBlend,seed,dogId:BOSS_RIVAL,windowScale:boss.window},1,JudgeEngine,
          {modifier:boss.modifier,holdScoring:"head-keeps-combo-v1",emptyPressScoring:"gap-taps-v2"}).result
        : createCampaignGuitarRival(chart,{difficulty,levelBlend,seed,windowScale:boss.window}).finish();
      const coop=coopBossRivalSkill(BOSS_RIVAL,boss.difficulty,level);
      assert.deepEqual(coop,{difficulty:boss.rivalLevel,levelBlend:boss.rivalBlend});
      assert.deepEqual(coopBossRivalSkill("staffie",boss.difficulty,level),{difficulty:boss.difficulty,levelBlend:0});
      const bossScores=seeds.map(seed=>result(coop.difficulty,coop.levelBlend,seed));
      const oldScores=seeds.map(seed=>result(boss.difficulty,undefined,seed));
      if(level==="expert") return assert.deepEqual(bossScores,oldScores);
      const baseScores=seeds.map(seed=>result(level,undefined,seed));
      const scores=[baseScores,bossScores,oldScores].map(rs=>mean(rs.map(r=>r.score)));
      const accuracy=[baseScores,bossScores,oldScores].map(rs=>mean(rs.map(r=>r.accuracy)));
      t.diagnostic("mean accuracy: "+accuracy.map(n=>n.toFixed(2)).join(" < ")+"; mean score: "+scores.map(Math.round).join(" < "));
      assert(scores[0]<scores[1] && scores[1]<scores[2]);
      assert(accuracy[0]<accuracy[1] && accuracy[1]<accuracy[2]);
    });
  }
}
