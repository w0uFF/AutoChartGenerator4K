import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {officialPlaybackEnd} from "./official-outro.mjs";

const asset = path => JSON.parse(readFileSync(new URL("../assets/"+path,import.meta.url),"utf8"));
const measured = asset("tracks-empire-gaming.json").find(row=>row.id==="empire-gaming-11");
const track={...measured,official:true,charts:asset("charts/empire-gaming-11.json")};

test("the verified built-in outro ends roughly fifteen seconds sooner without losing any note",()=>{
  const duration=193.68,end=officialPlaybackEnd(track,duration);
  assert.equal(end,178.43);
  assert.ok(duration-end>15);
  for(const level of Object.values(track.charts))
    assert.ok(level.notes.every(n=>Math.max(n.t,n.end??0)+1<=end));
});
test("last holds in any difficulty get a full extra second",()=>{
  const late={official:true,terminalSilence:{from:20,duration:31},
    charts:{easy:{notes:[{t:14}]},expert:{notes:[{t:17,end:25.123}]}}};
  assert.equal(officialPlaybackEnd(late,31),26.13);
  assert.equal(officialPlaybackEnd({...late,charts:{expert:{notes:[{t:17,end:30.2}]}}},31),null);
});
test("unmeasured, short, malformed and changed audio stays at its full length",()=>{
  assert.equal(officialPlaybackEnd({...track,official:false},193.68),null);
  assert.equal(officialPlaybackEnd({...track,terminalSilence:null},193.68),null);
  assert.equal(officialPlaybackEnd({...track,terminalSilence:{from:191,duration:193.68}},193.68),null);
  assert.equal(officialPlaybackEnd(track,194.01),null);
  assert.equal(officialPlaybackEnd({...track,charts:{easy:{notes:[{t:1,end:"bad"}]}}},193.68),null);
});
