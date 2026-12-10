import test from "node:test";
import assert from "node:assert/strict";
import {multiplayerNickname,rememberMultiplayerNickname} from "./multiplayer-nickname.mjs";
const scope="/game/";
const store = init => {
  const values = new Map(Object.entries(init));
  return {getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,value)};
};
test("uses Player on a fresh browser and otherwise reads the main-menu nickname", () => {
  assert.equal(multiplayerNickname(store({}),scope), "Player");
  assert.equal(multiplayerNickname(store({"pulse-four-v1":JSON.stringify({settings:{nickname:" Élo "}})}),scope), "Élo");
});
test("reads the last actual multiplayer run for existing players without a separate saved name", () => {
  const old=store({"pulse-four-v1":JSON.stringify({settings:{nickname:"Menu"}}),
    ["pulse-four-run-history-v1:"+scope]:JSON.stringify([
      {mode:"free",nickname:"Solo name",date:"2026-12-10"},
      {mode:"multiplayer",nickname:"Older multiplayer",date:"2026-12-07"},
      {mode:"multiplayer",nickname:"Latest multiplayer",date:"2026-12-08"}
    ])});
  assert.equal(multiplayerNickname(old,scope),"Latest multiplayer");
  rememberMultiplayerNickname("  New player  ",old);
  assert.equal(multiplayerNickname(old,scope),"New player");
  assert.equal(multiplayerNickname(old,"/other/"),"New player");
});
test("storage errors and invalid content do not stop the lobby", () => {
  const denied={getItem(){throw Error();},setItem(){throw Error();}};
  assert.equal(multiplayerNickname(denied,scope),"Player");
  assert.equal(rememberMultiplayerNickname(" Guest ",denied),"Guest");
  assert.equal(multiplayerNickname(store({"pulse-four-v1": "malformed"}),scope),"Player");
});
