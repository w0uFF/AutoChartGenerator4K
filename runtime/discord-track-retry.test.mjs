import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playingPresence} from "./discord-presence.mjs";
const bundle=readFileSync(new URL("./game-exp6-81.js",import.meta.url),"utf8");
// Run the real restart handler and presence selector while holding preparation
// at the asynchronous boundary; deterministic audio/render/network doubles.
const compile=()=>{
 const functions = bundle.slice(bundle.indexOf("let richPlayback=null"),bundle.indexOf("const discordPresence=createDiscordPresence"));
 const restart = bundle.slice(bundle.indexOf("function restart(nextDifficulty)"),bundle.indexOf("function exitGame()"));
 const source = `
 let selected=null, diff="normal", game={started:true,track:{title:"Quel luxe au matin"},diff:"normal"};
 let clock=0, events=[], complete;
 const performance={now:()=>clock};
 const discordPresence={changed(){events.push(currentDiscordPresence());}};
 const isCampaignDevGroup=()=>false, difficultyName=(_t,d)=>({hard:"Hard",normal:"Normal"}[d]);
 const pauseDifficultySlots=()=>["normal","hard"];
 ${functions}
 const exitGame=()=>{game=null;discordPresence.changed();};
 const watchReplay=()=>{};
 function start(){return new Promise(resolve=>{complete=ok=>{
   if(ok){game={started:true,track:selected,diff};discordPresence.changed();}
   resolve();
 };});}
 ${restart}
 return {restart,events,state:currentDiscordPresence,
   finish:ok=>complete(ok), setTime:t=>{clock=t;}, exitGame,
   blockGame:flag=>{game[flag]=true;}};
 `;
 return new Function("playingPresence",source)(playingPresence);
};
const flush=()=>new Promise(setImmediate);

test("pause difficulty restart keeps playing presence during preparation, then publishes the new difficulty",async()=>{
 const x=compile();
 x.restart("hard");
 assert.deepEqual(x.events,[{context:"playing",mode:"WuffMania",track:"Quel luxe au matin",difficulty:"Normal"}]);
 assert.equal(x.state().difficulty,"Normal");
 x.finish(true);
 await flush();
 assert.deepEqual(x.state(),{context:"playing",mode:"WuffMania",track:"Quel luxe au matin",difficulty:"Hard"});
 assert.ok(x.events.every(p=>p.context==="playing"));
 x.exitGame();
 assert.deepEqual(x.state(),{context:"menu"});
});

test("failed preparation clears handoff; bounded during stalled preparation",async()=>{
 const x=compile();
 x.restart("hard");
 x.setTime(8001);
 assert.deepEqual(x.state(),{context:"menu"});
 x.finish(false);
 await flush();
 assert.deepEqual(x.events.at(-1),{context:"menu"});
});

test("saved replay and studio retries do not advertise activity",()=>{
 const replay=compile();
 replay.blockGame("replay");
 replay.restart("hard");
 assert.deepEqual(replay.events,[{context:"menu"}]);
 const studio=compile();
 studio.blockGame("studioReturn");
 studio.restart("hard");
 assert.deepEqual(studio.events,[{context:"menu"}]);
});
