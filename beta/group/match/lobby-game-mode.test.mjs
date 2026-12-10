import test from "node:test";
import assert from "node:assert/strict";
import {lobbyGameModeChange} from "./lobby-game-mode.mjs";

const player=(seat,place=seat,overrides={})=>({seat,place,connected:true,...overrides});
const room=(members,extra={})=>({hostSeat:0,phase:"lobby",mode:"ffa",members,...extra});
const switchToVR=(members,extra)=>lobbyGameModeChange(room(members,extra),0,"kibble-run");

test("one or two players can switch to VR without replacing their seats",()=>{
  for(const rows of [[player(0,3)],[player(0,3),player(2,2)]])assert.deepEqual(switchToVR(rows),{ok:true});
});
test("third player blocks VR until the seat is freed",()=>{
  const roster=[player(0),player(1),player(2,2,{connected:false})];
  assert.equal(switchToVR(roster).reason,"too-many-players");
  assert.deepEqual(switchToVR(roster.slice(0,2)),{ok:true});
});
test("a spectator, stale roster or bot must not be silently removed",()=>{
  assert.equal(switchToVR([player(0),player(1,4)]).reason,"spectators");
  assert.equal(switchToVR([player(0),player(1,99)]).reason,"roster-changing");
  assert.equal(switchToVR([player(0),player(1,1,{bot:true})]).reason,"practice-bots");
});
test("only the current host can change mode, and only between matches",()=>{
  const roster=[player(0),player(1)];
  assert.equal(lobbyGameModeChange(room(roster,{hostSeat:1}),0,"kibble-run").reason,"host-only");
  assert.deepEqual(lobbyGameModeChange(room(roster,{hostSeat:1}),1,"kibble-run"),{ok:true});
  assert.equal(switchToVR(roster,{phase:"syncing"}).reason,"round-active");
  assert.equal(switchToVR(roster,{phase:"playing"}).reason,"round-active");
  assert.equal(switchToVR(roster,{mode:"coop"}).reason,"campaign-active");
});
test("an active immersive session prevents switching both players out of VR",()=>{
  assert.equal(lobbyGameModeChange(room([player(0),player(1)],{vrPresent:[1]}),0,"pulsefour").reason,"round-active");
});
