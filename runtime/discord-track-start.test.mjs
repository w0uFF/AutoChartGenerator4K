import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playingPresence} from "./discord-presence.mjs";
const runtime=readFileSync(new URL("./game-exp6-81.js",import.meta.url),"utf8");

test("confirmed play advertises from the scheduled countdown, not waiting for a heartbeat or first note",()=>{
 const read=runtime.match(/getState\(\)\{\n(    if\(game\?\.started[\s\S]+?)\n  \}/)[1];
 const state=new Function("game","richPlayback","richLobby","isCampaignDevGroup","difficultyName","playingPresence",read);
 const game={started:true,clock:{now:()=>-2},track:{title:"Ready"},diff:"hard"};
 const call=(override={})=>state({...game,...override},null,{context:"menu"},()=>false,()=>"Hard",playingPresence);
 assert.deepEqual(call(),{context:"playing",mode:"WuffMania",track:"Ready",difficulty:"Hard"});
 for(const ignored of [{started:false},{ended:true},{replay:true},{editorPreview:true},{group:{spectating:true}}]){
  assert.equal(call(ignored).context,"menu");
 }
 assert.match(runtime,/clock\.start\(-remaining\);\s*armCountdown\(current, clock\.anchor, current\.countdownLead\);\s*discordPresence\.changed\(\)/);
 assert.match(runtime,/clock\.start\(-lead \* current\.countdownStep\);\s*armCountdown\(current, clock\.anchor, lead\);\s*discordPresence\.changed\(\)/);
});
