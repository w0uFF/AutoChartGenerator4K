import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectionObjectiveGoals, earnedCollectionObjectives, collectedObjectiveMedals } from "../runtime/campaign-collection-objectives.mjs";
import { awardCampaignEconomy, emptyCampaignEconomy, migrateCampaignEconomy } from "../runtime/campaign-economy.mjs";

const levels=["easy","normal","hard","expert"];
const chart=(count,holds=0)=>({notes:Array.from({length:count},(_,t)=>t<holds?{t,end:t+.5}:{t})});
const result=(noteCount,holds=0)=>({accuracy:100,maxCombo:noteCount,total:noteCount,completedHolds:holds,counts:{Marvelous:noteCount}});
test("stage choices vary by song while remaining repeatable and difficulty-aware",()=>{
 const fitted=chart(100);
 const ids=["dog-doggo-eye-joe","dog-good-dog","dog-force","dog-goofy-dog","maman-est-en-haut-06","empire-gaming-01","mon-petit"];
 const objectives=ids.map(id=>JSON.stringify(collectionObjectiveGoals(id,"normal",fitted)));
 assert.ok(new Set(objectives).size>4);
 assert.ok(new Set(ids.flatMap(id=>collectionObjectiveGoals(id,"normal",fitted).map(g=>g.metric))).size>=4);
 assert.equal(JSON.stringify(collectionObjectiveGoals(ids[0],"normal",fitted)),objectives[0]);
 assert.notDeepEqual(collectionObjectiveGoals(ids[0],"easy",fitted),collectionObjectiveGoals(ids[0],"expert",fitted));
});
test("target maxima fit actual heads and hold tails, including every stock chart",()=>{
 const levelsToCheck=[["tiny",chart(1)],["short-one-hold",chart(2,1)],["mostly-holds",chart(9,8)]];
 for(const file of ["starter-673","dog-campaign","empire-gaming","maman-est-en-haut","campaign-boss"]){
  const entries=JSON.parse(readFileSync(new URL("../assets/tracks-"+file+".json",import.meta.url)));
  for(const entry of entries){
   const charts=JSON.parse(readFileSync(new URL("../"+entry.chart,import.meta.url)));
   for(const difficulty of levels)levelsToCheck.push([entry.id,charts[difficulty],difficulty]);
  }
 }
 for(const [id,source,difficulty] of levelsToCheck){
  const count=source.notes.length,holds=source.notes.filter(n=>Number.isFinite(n.end)&&n.end>n.t).length;
  for(const level of difficulty?[difficulty]:levels){
   const goals=collectionObjectiveGoals(id,level,source);
   assert.equal(goals.length,3);
   for(const g of goals)assert.ok(g.target>0&&g.target<=(g.metric==="accuracy"?100:g.metric==="holds"?holds:count),id+" "+level);
   assert.deepEqual(earnedCollectionObjectives(id,level,source,result(count,holds)),goals.map(g=>g.id));
  }
 }
 assert.deepEqual(collectionObjectiveGoals("unknown","hard",chart(0)),[]);
 assert.deepEqual(collectionObjectiveGoals("unknown","impossible",chart(4)),[]);
});
test("never pays completion-free medals for a partial or empty result",()=>{
 const id="dog-force", source=chart(12);
 assert.deepEqual(earnedCollectionObjectives(id,"hard",source,{...result(12),counts:{Marvelous:0}}),[]);
 assert.deepEqual(earnedCollectionObjectives(id,"hard",source,{...result(12),counts:{Marvelous:2,Miss:1}}),[]);
 assert.deepEqual(earnedCollectionObjectives(id,"hard",source,{...result(12),counts:{Marvelous:13,Miss:5}}),[]);
 assert.deepEqual(earnedCollectionObjectives(id,"hard",source,{...result(12),accuracy:0,maxCombo:0,counts:{Miss:12}}),[]);
});
test("false promises are excluded: high heads alone cannot award a hold objective",()=>{
 const source=chart(20,17), goals=collectionObjectiveGoals("dog-force","hard",source);
 assert.equal(goals.find(g=>g.id==="holds").metric,"holds");
 assert.ok(!earnedCollectionObjectives("dog-force","hard",source,result(20,0)).includes("holds"));
});
test("existing saves keep legacy slots, and new definitions cannot mint another payment",()=>{
 const id="dog-force", old={ [id+"/easy"]:["precision","clean"], [id+"/hard"]:["holds"] };
 const wallet=migrateCampaignEconomy(old,28);
 const original=JSON.stringify(wallet);
 const existing=collectedObjectiveMedals(id,old,wallet.goals);
 assert.deepEqual([...existing],["precision","clean","holds"]);
 const earned=earnedCollectionObjectives(id,"expert",chart(50,9),result(50,9)).filter(goal=>!existing.has(goal));
 assert.equal(awardCampaignEconomy(wallet,{trackId:id,level:"expert",earned}).points,5);
 assert.equal(awardCampaignEconomy(wallet,{trackId:id,level:"expert",earned}).points,0);
 assert.ok(wallet.goals.includes(id+":clean")&&wallet.goals.includes(id+":holds"));
 assert.deepEqual([...collectedObjectiveMedals(id,old,[])],["precision","clean","holds"]);
 assert.deepEqual(JSON.parse(original).earned,28);
 assert.equal(emptyCampaignEconomy().earned,0);
});
