import test from "node:test";
import assert from "node:assert/strict";
import {preferredLobbyDifficulty} from "./lobby-difficulty.mjs";
const all=["easy","normal","hard","expert"];
test("the five latest completed difficulties are averaged and only available charts can be selected",()=>{
  assert.equal(preferredLobbyDifficulty(["hard","hard","expert","hard","normal","easy","easy"],all),"hard");
  assert.equal(preferredLobbyDifficulty(["easy","easy","easy","hard","normal"],all),"normal");
  assert.equal(preferredLobbyDifficulty(["expert","expert","expert","expert","expert"],all),"expert");
  assert.equal(preferredLobbyDifficulty(["easy","easy","easy","easy","easy"],all),"easy");
  assert.equal(preferredLobbyDifficulty([],all),"normal");
  assert.equal(preferredLobbyDifficulty([],["easy","hard"]),"easy");
  assert.equal(preferredLobbyDifficulty(["expert"],["normal","hard"]),"hard");
  assert.equal(preferredLobbyDifficulty([],[]),"");
});
