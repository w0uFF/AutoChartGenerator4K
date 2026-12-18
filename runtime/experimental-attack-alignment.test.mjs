import test from "node:test";
import assert from "node:assert/strict";
import { EXPERIMENTAL_VERSION, alignTapRows, detectAttackAnchors } from "./experimental-attack-alignment.mjs";

const chart=(notes,difficulty="hard")=>({difficulty,duration:12,notes,version:"stable"});
const a=(t,strength=5)=>({t,strength});
test("attaches a tap to measured audio and never makes notes from extra accents",()=>{
 const value=chart([{t:1,lane:1},{t:2,lane:3}]);
 const out=alignTapRows(value,[a(.4),a(1.025),a(8)]);
 assert.equal(out.version,EXPERIMENTAL_VERSION);
 assert.deepEqual(out.notes,[{t:1.025,lane:1},{t:2,lane:3}]);
 assert.deepEqual(value.notes,[{t:1,lane:1},{t:2,lane:3}]);
});
test("a near-identical pair claims the same hit only once, keeping the closer note",()=>{
 const input=chart([{t:1,lane:1},{t:1.015,lane:2},{t:1.30,lane:3}]);
 for(const level of ["easy","normal","hard","expert"]){
  const out=alignTapRows(input,[a(1.015),a(1.30)],level);
  assert.deepEqual(out.notes,input.notes.slice(1));assert.equal(out.attackLab.merged,1);
 }
});
test("keeps all hold heads, tails, intended chords, and separate fast onsets",()=>{
 const notes=[{t:1,end:3,lane:0},{t:1.015,lane:1},{t:2,lane:1},{t:2,lane:3},{t:2.060,lane:2},{t:3.080,lane:0}];
 const out=alignTapRows(chart(notes),[a(1),a(2.01),a(2.06),a(3.017)]);
 assert.deepEqual(out.notes,notes);
 assert.equal(out.attackLab.merged,0);
});
test("never moves a tap into a same-lane hold or across the next row",()=>{
 const notes=[{t:1,end:3,lane:0},{t:3.051,lane:0},{t:3.103,lane:2}];
 const out=alignTapRows(chart(notes),[a(2.999),a(3.016),a(3.089)]);
 assert.deepEqual(out.notes,notes);
});
test("silence is not a timing grid",()=>{
 assert.deepEqual(detectAttackAnchors(new Float32Array(2*22050)),[]);
});
