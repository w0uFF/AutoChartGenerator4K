import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createDiscordStartup, fetchDiscordSetup} from "./discord-presence-bootstrap.mjs";
import {createDiscordPresence} from "./discord-presence.mjs";
const settle=()=>new Promise(setImmediate);

test("startup publishes menu before the game attaches, then reuses one pairing and session",async()=>{
 const win=Object.assign(new EventTarget(),{navigator:{}});
 const doc=Object.assign(new EventTarget(),{hasFocus:()=>true});
 let setups=0, connections=0;
 const sent=[], availability=[];
 const attach=createDiscordStartup({paired:()=>true,
    setup:async()=>{setups++;return {status:"ready",discordPresence:true,code:"A".repeat(22)};},
    connect:options=>{connections++;return createDiscordPresence({...options,window:win,document:doc,
      request:async(_url,req)=>{sent.push(JSON.parse(req.body));return {ok:true};},
      session:"bootstrap-test",setTimer:()=>0,clearTimer:()=>{},
    });},
 });
 await settle();
 assert.deepEqual(sent,[{session:"bootstrap-test",context:"menu"}]);
 let state={context:"menu"};
 const controller=attach({getState:()=>state,onAvailable:value=>availability.push(value)});
 await settle();
 assert.equal(sent.length,1);
 assert.deepEqual(availability,[true]);
 state={context:"playing",mode:"WuffMania",track:"Ready",difficulty:"Hard"};
 controller.changed();await settle();
 assert.deepEqual(sent.at(-1),{session:"bootstrap-test",...state});
 assert.equal(setups,1);
 assert.equal(connections,1);
 controller.dispose();
});
test("bootstrap uses the same canonical script URL in the early HTML and game import",()=>{
 const index=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 const game=readFileSync(new URL("./game-exp6-81.js",import.meta.url),"utf8");
 const doc=index.match(/<script type="module" async src="runtime\/(discord-presence-bootstrap\.mjs[^"]+)"><\/script>/);
 assert.ok(doc&&doc.index<index.indexOf("runtime/game-exp6-81.js"));
 assert.ok(game.includes('from "./'+doc[1]+'"'));
});
test("bootstrap only queries the existing local setup with constrained request",async()=>{
 const res=await fetchDiscordSetup({request:async(url, options)=>{
   assert.equal(url,"http://127.0.0.1:8937/v2/setup");
   assert.equal(options.credentials,"omit");
   assert.equal(options.redirect,"error");
   assert.equal(options.targetAddressSpace,"loopback");
   return {ok:true,json:async()=>({version:2,status:"ready"})};
 }});
 assert.equal(res.status,"ready");
});
