import test from "node:test";
import assert from "node:assert/strict";
import {createDiscordPresence, normalizePresence, playingPresence, presenceInviteCode} from "./discord-presence.mjs";

import {parseRoomInvite} from "../invite/room-link.mjs";
const settle = () => new Promise(resolve => setImmediate(resolve));
const appCode = "A".repeat(22), nextCode = "B".repeat(22);
const session = "b575cf25-6e25-4bfc-b58a-08906897c12e";
function fixture({initial={context:"menu"}, pair=true, response, post, channel=null}={}) {
  const values = {state:initial,time:0,focus:true,paired:pair};
  const doc = Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>values.focus});
  const win = Object.assign(new EventTarget(),{navigator:{},...(channel&&{BroadcastChannel:channel})});
  const sent=[], available=[], probes=[];
  const presence = createDiscordPresence({
    setup: async ({signal})=>{probes.push(signal);return response?.(probes.length)??{status:"ready",discordPresence:true,code:appCode};},
    paired:()=>values.paired, getState:()=>values.state, onAvailable:n=>available.push(n),
    request:async (url,options)=>{
      sent.push({url,options,body:JSON.parse(options.body)});
      return post?.(sent.at(-1),sent.length)??{ok:true};
    },
    window:win, document:doc, session, clock:()=>values.time, setTimer:()=>0, clearTimer:()=>{},
  });
  return {values,presence,sent,available,probes,win,doc};
}
test("payload is allowlisted; no lobby secrets in play, track selection, or clears",()=>{
  assert.deepEqual(normalizePresence({context:"menu",joinCode:"ABC234",track:"Selected song"}),{context:"menu"});
  assert.deepEqual(normalizePresence({context:"lobby",mode:"WuffMania",multiplayer:"Free-for-All",joinCode:"ABC234",track:"A",roomId:"secret"}),{context:"lobby",mode:"WuffMania",multiplayer:"Free-for-All",joinCode:"ABC234"});
  assert.deepEqual(normalizePresence({context:"lobby",joinCode:"123456"}),{context:"lobby"});
  assert.deepEqual(normalizePresence({context:"playing",mode:"WuffBeatVR",track:"Midnight \u0000Sky",difficulty:"Hard",joinCode:"ABC234",url:"https://site.test/a",roomId:"secret"}),{context:"playing",mode:"WuffBeatVR",track:"Midnight Sky",difficulty:"Hard"});
  assert.deepEqual(playingPresence("WuffHero","C:\\Music\\private.ogg","Expert","Versus"),{context:"playing",mode:"WuffHero",track:"Custom track",difficulty:"Expert",multiplayer:"Versus"});
  assert.deepEqual(normalizePresence({context:"clear", joinCode:"ABC234"}),{context:"clear"});
});
test("an invite must come from an available seat in a current host lobby",()=>{
  const ready={host:true,waiting:true,full:false,refreshing:false,codes:["","UVM234","ABC234","MNOI12"]};
  assert.equal(presenceInviteCode(ready),"UVM234");
  for(const settings of [{host:false},{waiting:false},{full:true},{refreshing:true},{codes:["123456","AAABBI"]}])
    assert.equal(presenceInviteCode({...ready,...settings}),"");
});
test("Discord join button route is the standard same-origin WuffBeat invitation",()=>{
  const code=presenceInviteCode({host:true,waiting:true,full:false,codes:["ABC234"]});
  const base="https://wuffbeat.org";
  assert.deepEqual(parseRoomInvite(base+"/invite/#group="+code,base),{code,host:""});
  assert.equal(parseRoomInvite("https://elsewhere.test/invite/#group="+code,base),null);
});
test("paired heartbeat only, and immediate state change from menu to lobby to track to clear",async ()=>{
  const f=fixture({pair:false});
  await settle();
  assert.equal(f.probes.length,0);
  f.values.paired=true;f.presence.changed();await settle();
  assert.deepEqual(f.available,[true]);
  assert.deepEqual(f.sent[0].body,{session,context:"menu"});
  assert.equal(f.sent[0].url,"http://127.0.0.1:8937/v2/discord-presence");
  assert.equal(f.sent[0].options.headers["X-PulseFour-Code"],appCode);
  assert.equal(f.sent[0].options.credentials,"omit");
  f.values.time=14999; f.presence.changed();await settle(); assert.equal(f.sent.length,1);
  f.values.time=15000; f.presence.changed();await settle(); assert.equal(f.sent.length,2);
  f.values.state={context:"lobby",mode:"WuffHero",multiplayer:"Campaign Co-op",joinCode:"ABC234"};
  f.presence.changed();await settle();assert.equal(f.sent.at(-1).body.joinCode,"ABC234");
  f.values.state=playingPresence("WuffHero","Track","Expert","Campaign Co-op");
  f.presence.changed();await settle();assert.deepEqual(f.sent.at(-1).body,{session,context:"playing",mode:"WuffHero",track:"Track",difficulty:"Expert",multiplayer:"Campaign Co-op"});
  f.win.dispatchEvent(new Event("pagehide"));
  assert.equal(f.sent.at(-1).options.keepalive,true);
  assert.deepEqual(f.sent.at(-1).body,{session,context:"clear"});
  f.presence.dispose();
});
test("never publish to an older or unconfigured bridge",async ()=>{
  const f=fixture({response:()=>({status:"ready",code:appCode})});
  await settle();
  assert.equal(f.probes.length,1);
  assert.equal(f.sent.length,0);
  f.values.time=30000;f.presence.changed();await settle();assert.equal(f.probes.length,1);
  f.presence.dispose();
});
test("refresh in-memory pairing after session change without hammering the bridge",async ()=>{
  const f=fixture({response:n=>({status:"ready",discordPresence:true,code:n===1?appCode:nextCode}),post:(_,n)=>({ok:n!==1})});
  await settle();
  assert.deepEqual(f.available,[true,false]);
  f.values.time=14999;f.presence.changed();await settle();assert.equal(f.probes.length,1);
  f.values.time=15000;f.presence.changed();await settle();assert.equal(f.probes.length,2);
  assert.equal(f.sent.at(-1).options.headers["X-PulseFour-Code"],nextCode);
  f.presence.dispose();
});
test("alt-tab keeps lobby visible; focusing another WuffBeat tab makes this tab yield",async ()=>{
  let bus;
  class MockChannel extends EventTarget {constructor(){super();bus=this;}postMessage(){}close(){}}
  const f=fixture({channel:MockChannel,initial:{context:"lobby",mode:"WuffMania"}});
  await settle();
  f.values.focus=false;f.doc.hidden=true;
  f.win.dispatchEvent(new Event("blur"));
  f.values.time=15000;f.presence.changed();await settle();
  assert.equal(f.sent.at(-1).body.context,"lobby");
  bus.dispatchEvent(new MessageEvent("message",{data:{session:"different-tab"}}));
  await settle();
  assert.equal(f.sent.at(-1).body.context,"clear");
  f.values.time=30000;f.presence.changed();await settle();
  assert.equal(f.sent.at(-1).body.context,"clear");
  f.presence.dispose();
});

test("uses a private fallback rather than sending a file path or a malformed playing activity", () => {
  assert.deepEqual(normalizePresence({context:"playing",mode:"WuffMania",track:"C:\\Music\\private.mp3"}), {
    context:"playing", mode:"WuffMania", track:"Custom track", difficulty:"Custom",
  });
  assert.deepEqual(normalizePresence({context:"playing",mode:"Unknown",track:"Title"}),{context:"menu"});
  assert.equal(normalizePresence({context:"lobby",joinCode:"ABC234"}).joinCode,undefined);
});

test("opening WuffBeat before the Bridge retries the initial menu quickly, without a click", async () => {
  const f=fixture({response:n=>{
    if(n===1)throw Error("Bridge not running");
    if(n===2)return {status:"installing",discordPresence:true};
    return {status:"ready",discordPresence:true,code:appCode};
  }});
  await settle();
  assert.equal(f.probes.length,1);
  f.values.time=999;f.presence.changed();await settle();
  assert.equal(f.probes.length,1);
  f.values.time=1000;f.presence.changed();await settle();
  assert.equal(f.probes.length,2);
  assert.deepEqual(f.sent,[]);
  f.values.time=2499;f.presence.changed();await settle();
  assert.equal(f.probes.length,2);
  f.values.time=2500;f.presence.changed();await settle();
  assert.equal(f.probes.length,3);
  assert.deepEqual(f.sent.at(-1).body,{session,context:"menu"});
  f.presence.dispose();
});
test("a confirmed setup can end an offline probe wait, but only on a paired browser", async () => {
  const f=fixture({pair:false,response:n=>{
    if(n<4)throw Error("Bridge not running");
    return {status:"ready",discordPresence:true,code:appCode};
  }});
  await settle();
  f.presence.bridgeReady();await settle();
  assert.equal(f.probes.length,0);
  f.values.paired=true;f.presence.changed();await settle();
  f.values.time=1000;f.presence.changed();await settle();
  f.values.time=3000;f.presence.changed();await settle();
  assert.equal(f.probes.length,3);
  f.values.time=4000;f.presence.bridgeReady();await settle();
  assert.equal(f.probes.length,4);
  assert.equal(f.sent.at(-1).body.context,"menu");
  f.presence.dispose();
});
test("a stale code renews immediately once and keeps the initial menu payload",async()=>{
  const f=fixture({response:n=>({status:"ready",discordPresence:true,code:n===1?appCode:nextCode}),
    post:(_,n)=>({status:n===1?401:204,ok:n!==1})});
  await settle();
  assert.equal(f.probes.length,2);
  assert.equal(f.sent.length,2);
  assert.equal(f.sent[1].options.headers["X-PulseFour-Code"],nextCode);
  assert.deepEqual(f.sent[1].body,{session,context:"menu"});
  f.presence.dispose();

  const stale=fixture({post:()=>({status:401,ok:false})});
  await settle();
  assert.equal(stale.probes.length,2);
  assert.equal(stale.sent.length,2);
  stale.presence.dispose();
});
