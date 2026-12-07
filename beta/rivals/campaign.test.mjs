import test from "node:test";
import assert from "node:assert/strict";
import {rivalFinish,rivalProgress,rivalSeed,RIVAL_STAGES} from "./campaign.mjs";
test("per-level wins unlock one stage, ties and losses do not",()=>{
 const zero=rivalProgress(null);
 assert.equal(rivalFinish(zero,"normal",1,100,[80]).won,false);
 assert.equal(rivalFinish(zero,"normal",0,80,[80]).won,false);
 assert.equal(rivalFinish(zero,"normal",0,78,[80]).won,false);
 const first=rivalFinish(zero,"normal",0,81,[80]).next;
 assert.equal(first.cleared.normal,1);assert.equal(first.cleared.hard,0);
 const second=rivalFinish(first,"normal",1,81,[80]).next;
 assert.equal(rivalFinish(second,"normal",2,81,[70,81]).won,false);
 assert.equal(rivalFinish(second,"normal",2,82,[70]).won,false);
 assert.equal(rivalFinish(second,"normal",2,82,[70,81]).next.cleared.normal,3);
 assert.equal(rivalFinish(second,"normal",0,82,[70]).next.cleared.normal,2);
});
test("retry seeds are stable and differ by track, opponent and level",()=>{
 const values=RIVAL_STAGES.flatMap(stage=>stage.dogs.flatMap(dog=>["easy","normal","hard","expert"].map(level=>rivalSeed(stage.track,dog,level))));
 assert.equal(new Set(values).size,16);
 assert.equal(rivalSeed("mon-petit","aussie","hard"),rivalSeed("mon-petit","aussie","hard"));
});
