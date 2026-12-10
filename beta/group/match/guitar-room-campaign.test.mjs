import test from "node:test";
import assert from "node:assert/strict";
import {cleanCoopCheckpoint,readCoopCheckpoint,saveCoopCheckpoint,listCoopCheckpoints} from "./coop-checkpoint.mjs";
import {coopCampaignAdvance} from "../../../runtime/coop-campaign.mjs";

test("co-op guitar wins retain raw scores, and separate saves survive changing fret count",()=>{
  const keys=["12345678-1000-1000-1000-123456789012","12345678-1000-1000-1000-123456789013"];
  const given={v:1,id:"12345678-1000-1000-1000-123456789014",created:1,version:0,
    founders:keys.map((key,i)=>({key,name:"Dog "+i})),collection:"route-3",difficulty:"normal",seed:"test",status:"active",
    order:["first","second"],index:1,attempts:1,lastRound:1,wins:[{track:"first",score:700_000,accuracy:95}],
    eligible:keys,minLevels:{},teamChanged:false,loadout:{kind:"none",owner:keys[0],stake:0,used:false}};
  const entries=new Map(),storage={get length(){return entries.size;},key:i=>[...entries.keys()][i],
    getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value)};
  const hero={...given,gameMode:"wuffhero",frets:4,wins:[{track:"first",score:1_300_000,accuracy:95}]};
  assert.ok(saveCoopCheckpoint(given,keys[0],storage));
  assert.ok(saveCoopCheckpoint(hero,keys[0],storage));
  assert.ok(saveCoopCheckpoint({...hero,frets:5,version:1},keys[0],storage));
  assert.equal(readCoopCheckpoint(keys,storage).wins[0].score,700_000);
  assert.equal(readCoopCheckpoint(keys,storage,"wuffhero").wins[0].score,1_300_000);
  assert.equal(listCoopCheckpoints(keys[0],storage,"wuffhero")[0].frets,5);
  assert.equal(cleanCoopCheckpoint({...hero,frets:6}),null);
  const course={team:["p1","p2"],difficulty:"normal",stages:[{track:"first",rivals:["dog"]},{track:"second",rivals:["dog"]}]};
  const run={index:1,attempts:1,lastRound:1,wins:hero.wins};
  const score=id=>({id,score:1_390_000,accuracy:95,finished:true});
  const round={id:2,track:"second",difficulty:"normal",players:["p1","p2"].map(score),rivals:[{...score("dog"),score:1_380_000}]};
  assert.equal(coopCampaignAdvance(course,run,round),null);
  const advanced=coopCampaignAdvance(course,run,{...round,gameMode:"wuffhero"});
  assert.ok(advanced.done&&advanced.result.won);
  assert.equal(advanced.result.score,1_390_000);
});
