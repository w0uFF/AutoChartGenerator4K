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
