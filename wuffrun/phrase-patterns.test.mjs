import test from "node:test";
import assert from "node:assert/strict";
import {phrasePatternPreferences} from "./phrase-patterns.mjs";

const notes=(count,step=.5,start=.75)=>Array.from({length:count},(_,i)=>({t:start+i*step,action:"jump"}));
function map(rows,difficulty,bands){
  const accents=new Map(rows.map(({t},i)=>[t,bands[i]]));
  return phrasePatternPreferences(rows,{difficulty,accentAt:t=>accents.get(t),beatAt:()=>.5});
}
const soft={s:2,band:2}, low={s:3,band:0}, high={s:5.5,band:4};

test("a distinctly accented third sound selects Paw within a phrase",()=>{
  const rows=notes(3);
  const preferred=map(rows,"normal",[low,low,high]);
  assert.deepEqual([...preferred.values()].map(x=>x.action),["jump","jump","paw"]);
  assert.equal(preferred.get(rows[2].t).accent,true);
});
test("third notes are not injected into soft or uniform passages",()=>{
  const rows=notes(4);
  const preferred=map(rows,"hard",[low,soft,soft,low]);
  assert.ok([...preferred.values()].every(x=>x.action!=="paw"));
  assert.ok([...preferred.values()].some(x=>x.action==="slide"));
});
test("long rests and holds break the phrase without touching the hold",()=>{
  const opening=notes(2);
  const hold={t:2.5,action:"jump",hold:1};
  const ending=notes(3,.5,4.75);
  const rows=[...opening,hold,...ending];
  const preferred=map(rows,"expert",[low,low,high,soft,low,high]);
  assert.equal(preferred.has(hold.t),false);
  assert.equal(preferred.get(ending.at(-1).t).action,"paw");
});
