import {test} from "node:test";
import assert from "node:assert/strict";
import {bossChallenge,splitEmpireProgress,EMPIRE_FIRST,EMPIRE_SECOND} from "./campaign-route-871.mjs";
const ids=Array.from({length:14},(_,i)=>'empire-gaming-'+String(i+1).padStart(2,'0'));
test("the finale chart and Purrgath’s strength are independent",()=>{
 assert.deepEqual(['easy','normal','hard','expert'].map(v=>bossChallenge(v).difficulty),['normal','hard','expert','expert']);
 assert.equal(bossChallenge('hard').modifier,'standard');
 for(const level of ['easy','normal','hard']) {
   const boss=bossChallenge(level);
   assert.equal(boss.rivalLevel,level);
   assert.ok(boss.rivalBlend>0 && boss.rivalBlend<1);
 }
 assert.deepEqual(bossChallenge('expert'),{difficulty:'expert',rivalLevel:'expert',rivalBlend:0,modifier:'boss-timing',window:.8});
 assert.equal(bossChallenge('bad'),null);
});
test("existing album progress is split without discarding history or duplicating awards",()=>{
 const wins=ids.slice(0,9).map(track=>({track,score:830000,accuracy:90}));
 const legacy={seed:"first",run:{id:'old',tracks:ids,attempts:10,wins},records:[]};
 const progress={level:'normal',buckets:{'empire-gaming/normal':legacy},legacyCleared:[]};
 const next=splitEmpireProgress(progress,ids);
 assert.deepEqual(next.buckets['empire-gaming/normal'],legacy);
 assert.deepEqual(next.buckets[EMPIRE_FIRST+'/normal'].run.wins,wins.slice(0,7));
 assert.deepEqual(next.buckets[EMPIRE_SECOND+'/normal'].run.wins,wins.slice(7));
 assert.deepEqual(next.legacyCleared,ids.slice(0,7));
 next.buckets[EMPIRE_FIRST+'/normal']={seed:'new',run:null,records:[]};
 assert.equal(splitEmpireProgress(next,ids).buckets[EMPIRE_FIRST+'/normal'].run,null);
});
