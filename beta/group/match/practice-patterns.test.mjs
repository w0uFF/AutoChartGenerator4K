import test from "node:test";
import assert from "node:assert/strict";
import {classifyPracticePatterns, DOG_SPECIALTY, practiceSpecialty} from "./practice-patterns.mjs";
import {preparePracticeBot} from "./practice-bot.mjs";
const chart=(sequence,gap=.11)=>sequence.flatMap((lanes,i)=>[...String(lanes)].map(lane=>({lane:+lane,t:1+gap*i})));
const has=(notes,pattern)=>notes.some(note=>classifyPracticePatterns(notes,150).get(note)?.has(pattern));
test("recognizes distinct mania patterns without counting slow repetitions",()=>{
 for(const [name,sequence] of Object.entries({rolls:[0,1,2,3],trills:[1,3,1,3],jacks:[2,2,2],chordjacks:['01','03','02'],anchors:[0,1,0,2,0,3,0],jumpstreams:[1,'12',0,2,'23',0,1],handstreams:[1,'123',0,2,'013',0,1]}))assert.ok(has(chart(sequence),name),name);
 assert.ok(!has(chart([2,2,2],.6),"jacks"));
 const hold=chart([2,2]);hold[1].end=2;
 assert.ok(has(hold,"holds"));assert.ok(has(hold,"shields"));
 assert.equal(classifyPracticePatterns(hold),classifyPracticePatterns(hold));
});
test("all dogs have distinct real specialties; a specialist misses fewer matching notes on identical seeds",()=>{
 assert.equal(new Set(Object.values(DOG_SPECIALTY)).size,9);
 assert.ok(Object.keys(DOG_SPECIALTY).every(dog=>practiceSpecialty(dog)?.length===2));
 const notes=chart(Array(128).fill(2));
 const trials=Array.from({length:36},(_,seed)=>seed);
 const hits=(dogId,difficulty)=>trials.reduce((sum,seed)=>sum+preparePracticeBot(notes,{difficulty,seed,dogId,bpm:150}).filter(x=>x.down).length,0);
 assert.ok(hits("malinois","normal")>hits("beauceron","normal"));
 assert.ok(hits("malinois","expert")>hits("malinois","easy"));
});
test("Bloom specializes in taps during a hold, not a held note by itself",()=>{
 const hold={t:1,lane:0,end:1.9};
 const same={t:1.12,lane:0}, start={t:1,lane:3}, tail={t:1.9,lane:2}, outside={t:2.1,lane:1};
 const tap={t:1.2,lane:1}, another={t:1.36,lane:2}, overlappingHold={t:1.33,lane:3,end:1.6};
 const input=[outside,tail,same,start,hold,another,tap,overlappingHold];
 const tags=classifyPracticePatterns(input,150);
 for(const note of [hold,tap,another,overlappingHold])assert.ok(tags.get(note)?.has("lnLayering"),JSON.stringify(note));
 for(const note of [same,start,tail,outside])assert.ok(!tags.get(note)?.has("lnLayering"),JSON.stringify(note));
 const heldOnly=Array.from({length:48},(_,i)=>({t:1+i*3,end:2.3+i*3,lane:0}));
 const layered=heldOnly.flatMap(held=>[held,{t:held.t+.25,lane:1},{t:held.t+.57,lane:2}]);
 let bloom=0, baseline=0, bloomDropped=0, baselineDropped=0;
 for(let seed=0;seed<36;seed++){
  const config={difficulty:"normal",seed,bpm:150};
  assert.deepEqual(preparePracticeBot(heldOnly,{...config,dogId:"collie"}),preparePracticeBot(heldOnly,{...config,dogId:"unknown"}));
  const b=preparePracticeBot(layered,{...config,dogId:"collie"}),u=preparePracticeBot(layered,{...config,dogId:"unknown"});
  bloom+=b.filter(x=>x.down&&x.lane!==0).length;
  baseline+=u.filter(x=>x.down&&x.lane!==0).length;
  const early=a=>a.filter(x=>x.lane===0&&!x.down&&Math.abs((x.t-2.3)%3)>.01).length;
  bloomDropped+=early(b);baselineDropped+=early(u);
 }
 assert.ok(bloom>baseline,"Bloom misses fewer taps during holds");
 assert.ok(bloomDropped<baselineDropped,"Bloom releases fewer overlapping holds early");
});

test("Billie's shields include the tap before a hold and the retap after release in the same lane",()=>{
 const before={t:.9,lane:1}, hold={t:1,lane:1,end:1.75}, during={t:1.25,lane:2};
 const reverse={t:1.85,lane:1}, late={t:2.55,lane:1}, otherLane={t:1.85,lane:3};
 for(const [notes,expected] of [
  [[before,hold,during,reverse,late,otherLane],[before,hold,reverse]],
  [[hold,reverse],[hold,reverse]],
  [[hold,{t:1.74,lane:1} ],[]],
  [[hold,{t:1.75,lane:1} ],[]],
  [[hold,{t:1.86,end:2.2,lane:1} ],[]],
  [[hold,late,otherLane],[]],
 ]){
  const tags=classifyPracticePatterns(notes,150);
  assert.deepEqual(notes.filter(n=>tags.get(n)?.has("shields")),expected);
 }
 assert.equal(practiceSpecialty("staffie")[0],"Shields & Reverse Shields");
});

test("Billie bot benefits on quick retaps after holds but not isolated holds",()=>{
 const holds=Array.from({length:64},(_,i)=>({t:1+i*3,end:1.5+i*3,lane:1}));
 const reverse=holds.flatMap(n=>[n,{t:n.end+.10,lane:1}]);
 let billieHits=0, baselineHits=0;
 for(let seed=0;seed<36;seed++){
  const config={difficulty:"normal",seed,bpm:150};
  const actions=(notes,dogId)=>preparePracticeBot(notes,{...config,dogId});
  assert.deepEqual(actions(holds,"staffie"),actions(holds,"unknown"));
  billieHits+=actions(reverse,"staffie").filter(x=>x.down).length;
  baselineHits+=actions(reverse,"unknown").filter(x=>x.down).length;
 }
 assert.ok(billieHits>baselineHits);
});
