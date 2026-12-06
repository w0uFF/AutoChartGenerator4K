import test from "node:test";
import assert from "node:assert/strict";
import {createGroupReplayCapture,createGroupReplayPlayer} from "./group-replay.mjs";

const roster=[
  {seat:0,name:"Host",difficulty:"normal"},
  {seat:1,name:"Guest",difficulty:"hard"},
  {seat:3,name:"Third",difficulty:"easy"}
], charts=Object.fromEntries(roster.map(row=>[row.difficulty,{notes:[{t:0,lane:1}]}]));
const valid=stage=>Number.isSafeInteger(stage?.t);
const snap=t=>({t,score:t,combo:2,pressed:2,judged:[1,3],holds:[-1,-1,-1,-1]});

test("capture scopes to opponent seats and preserves arrival time per track",()=>{
  const capture=createGroupReplayCapture(roster,1);
  capture.add(1,snap(100),.11);
  capture.add(0,snap(100),.12);
  capture.add(0,snap(100),.15);
  assert.equal(capture.snapshot(),null);
  capture.add(3,snap(80),.16);
  capture.add(0,snap(400),.35);
  const loaded=createGroupReplayPlayer({mode:"ffa",seat:1,roster:capture.snapshot(),showDogs:true},valid,charts,"hard");
  assert.deepEqual(loaded.roster,roster);
  const updates=[],board={update:(seat,frame)=>updates.push([seat,frame.t]),draw(){}};
  loaded.draw(board,.15);
  assert.deepEqual(updates,[[0,100]]);
  loaded.draw(board,.16);
  assert.deepEqual(updates,[[0,100],[3,80]]);
  loaded.draw(board,.4);
  assert.deepEqual(updates,[[0,100],[3,80],[0,400]]);
});

test("reject malformed or incomplete replay records",()=>{
  const good={mode:"coop",seat:0,roster:[roster[0],{...roster[1],frames:[{at:50,stage:snap(40)}]}]};
  assert.ok(createGroupReplayPlayer(good,valid,charts,"normal"));
  for (const edit of [
    g=>g.mode="duel", g=>g.seat=2, g=>g.roster[0].difficulty="easy",
    g=>g.roster[1].difficulty="missing", g=>g.roster[1].seat=0,
    g=>g.roster[1].frames[0].at=30, g=>g.roster[1].frames.push({at:55,stage:snap(30)})
  ]) {
    const group=structuredClone(good);edit(group);
    assert.equal(createGroupReplayPlayer(group,valid,charts,"normal"),null);
  }
});
