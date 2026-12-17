import test from "node:test";
import assert from "node:assert/strict";
import {createDiscordInvitesClient, eligibleDiscordInvite, mountDiscordChatInvites, previewDiscordInvites} from "./discord-chat-invites.mjs";

const settle=()=>new Promise(resolve=>setImmediate(resolve)), token="c".repeat(64), pairing="85B8345D46A2";
const lobby={host:true,waiting:true,open:true,codes:["ABC234","STU369"]};
const reply=(status,json={})=>({status,ok:status<300,json:async()=>json});
function fixture({preview=true,stored=null,available=true}={}) {
  const values={clock:0,advanced:false};
  const calls=[],writes=[];
  const root={hidden:true,querySelector(selector){return nodes[selector.slice(14,-1)];}};
  const nodes=Object.fromEntries(["pair","unlink","install","notice","code"].map(id=>[id,new EventTarget()]));
  const win=Object.assign(new EventTarget(),{location:{href:"https://wuffbeat.org/"+(preview?"?preview=discord-invites":"")},
    setInterval(fn){win.tick=fn;return 1;},clearInterval(){},
  });
  const storage={
    getItem(){return stored;},
    setItem(key,value){writes.push([key,value]);},
    removeItem(key){writes.push([key,null]);},
  };
  const client=createDiscordInvitesClient({baseURL:"https://fixture.test/api/discord-invites/",request:async (url,options)=>{
    const path=new URL(url).pathname.replace("/api/discord-invites","");
    calls.push({path, ...options, body:options.body===undefined?undefined:JSON.parse(options.body)});
    if(path==="/capabilities")return reply(200,{available});
    if(path==="/pair/start")return reply(200,{token,code:pairing,expiresIn:300});
    if(path==="/pair/status")return reply(200,{status:values.advanced?"linked":"pending"});
    if(path==="/unlink"||path==="/lobby")return reply(204);
    throw Error(path);
  }});
  const ui=mountDiscordChatInvites(root,{client,win,storage,now:()=>values.clock});
  return {values,calls,writes,root,nodes,win,ui};
}
test("gate requires explicit preview and an available service",async ()=>{
  assert.equal(previewDiscordInvites("https://wuffbeat.org/?foo=discord-invites"),false);
  assert.equal(previewDiscordInvites("https://wuffbeat.org/?preview=discord-invites"),true);
  const a=fixture({preview:false}), b=fixture({available:false});
  a.ui.setLobby(lobby);b.ui.setLobby(lobby);await settle();
  assert.equal(a.calls.length,0);
  assert.equal(a.root.hidden,true);
  assert.equal(b.root.hidden,true);
  assert.deepEqual(b.calls.map(c=>c.path),["/capabilities"]);
  b.ui.destroy();
});
test("only an eligible waiting host may send an active WuffBeat lobby code",()=>{
  assert.equal(eligibleDiscordInvite(lobby),"ABC234");
  for(const settings of [{host:false},{waiting:false},{open:false},{refreshing:true},{codes:["https://x/","123456","ABCD01"]}])
    assert.equal(eligibleDiscordInvite({...lobby,...settings}),null);
});
test("pair code stays in memory and only the linked bearer is persisted",async ()=>{
  const f=fixture();f.ui.setLobby(lobby);await settle();
  assert.equal(f.root.hidden,false);
  assert.match(f.nodes.install.href,/scope=applications.commands$/);
  f.nodes.pair.dispatchEvent(new Event("click"));await settle();
  assert.equal(f.nodes.code.textContent,pairing);
  assert.deepEqual(f.writes,[]);
  f.values.clock=3000;f.win.tick();await settle();
  assert.deepEqual(f.writes,[]);
  assert.equal(f.calls.at(-1).headers.Authorization,"Bearer "+token);
  f.values.advanced=true;f.values.clock=6000;f.win.tick();await settle();
  assert.equal(f.nodes.code.textContent,"");
  assert.deepEqual(f.writes,[["wuffbeat-discord-chat-link-v1",token]]);
  assert.equal(f.calls.at(-1).path,"/lobby");
  assert.deepEqual(f.calls.at(-1).body,{code:"ABC234"});
  assert.equal(f.calls.at(-1).credentials,"omit");
  assert.equal(f.calls.at(-1).redirect,"error");
  assert.deepEqual([...new Set(f.calls.map(c=>c.path))],["/capabilities","/pair/start","/pair/status","/lobby"]);
  f.ui.destroy();
});
test("linked lobby heartbeats, clears on match start and exit, and unlinks on command",async ()=>{
  const f=fixture({stored:token});f.ui.setLobby(lobby);await settle();
  assert.deepEqual(f.calls.at(-1).body,{code:"ABC234"});
  f.values.clock=13000;f.win.tick();await settle();
  assert.equal(f.calls.filter(c=>c.path==="/lobby").length,1);
  f.values.clock=14000;f.win.tick();await settle();
  assert.equal(f.calls.filter(c=>c.path==="/lobby").length,2);
  f.ui.setLobby({...lobby,waiting:false});await settle();
  assert.deepEqual(f.calls.at(-1).body,{code:null});
  f.ui.setLobby(lobby);await settle();
  f.win.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(f.calls.at(-1).body,{code:null});
  assert.equal(f.calls.at(-1).keepalive,true);
  f.win.dispatchEvent(new Event("pageshow"));await settle();
  assert.deepEqual(f.calls.at(-1).body,{code:"ABC234"});
  f.nodes.unlink.dispatchEvent(new Event("click"));await settle();
  assert.equal(f.calls.at(-1).path,"/unlink");
  assert.deepEqual(f.writes,[["wuffbeat-discord-chat-link-v1",null]]);
  f.ui.destroy();
});
test("inactive preview tab does not clear unrelated lobby when closed",async ()=>{
  const f=fixture({stored:token});f.ui.setLobby({...lobby,host:false});await settle();
  f.win.dispatchEvent(new Event("pagehide"));
  assert.deepEqual(f.calls.map(c=>c.path),["/capabilities"]);
  f.ui.destroy();
});
