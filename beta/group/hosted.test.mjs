import test from "node:test";
import assert from "node:assert/strict";
import worker from "./hosted.mjs";
import {memoryBinding} from "./server/memory-worker.mjs";
const origin="https://beta.wuffbeat.org", secret="test-invite-key-000000000000000000000000", invite="__Host-wuff_group_invite="+secret;
const env={GROUP_INVITE_KEY:secret,ALLOWED_ORIGINS:origin,ROOMS:memoryBinding(),ASSETS:{fetch:async r=>new Response("Test asset "+new URL(r.url).pathname)}};
const get=(path,headers)=>worker.fetch(new Request(origin+path,{headers}),env);
test("hosted beta denies unnamed domains, default access and misconfigured secrets",async()=>{
 assert.equal((await worker.fetch(new Request("https://wuffbeat.org/"),env)).status,404);
 assert.equal((await get("/")).status,403);
 assert.equal((await get("/assets/sample.png")).status,403);
 assert.equal((await worker.fetch(new Request(origin),{...env,GROUP_INVITE_KEY:""})).status,503);
});
test("private invite redirects to test page and sets a host-scoped cookie",async()=>{
 const redirect=await get("/?test-invite="+secret);
 assert.equal(redirect.status,303);
 assert.equal(redirect.headers.get("location"),"/?group-beta=1");
 assert.match(redirect.headers.get("set-cookie"),/^__Host-wuff_group_invite=.+; Path=\/; Secure; HttpOnly; SameSite=Lax$/);
 const asset=await get("/assets/test.css",{cookie:invite});
 assert.equal(asset.status,200);
 assert.equal(await asset.text(),"Test asset /assets/test.css");
 assert.equal(asset.headers.get("cache-control"),"private, no-store");
});
test("hosted private endpoint rejects missing cookies and accepts three same-origin players",async()=>{
 const post=(body,withCookie,from=origin)=>worker.fetch(new Request(origin+"/v2/room",{
  method:"POST",headers:{origin:from,"content-type":"application/json",...(withCookie?{cookie:invite}:{})},body:JSON.stringify(body)
 }),env);
 assert.equal((await post({op:"create",name:"Host"},false)).status,403);
 assert.equal((await post({op:"create",name:"Host"},true,"https://outside.example")).status,403);
 const created=await (await post({op:"create",name:"Host"},true)).json();
 const joined=await (await post({op:"join",code:created.code,name:"Guest 1"},true)).json();
 const third=await (await post({op:"join",code:created.code,name:"Guest 2"},true)).json();
 assert.equal(created.seat,0);assert.equal(joined.seat,1);assert.equal(third.seat,2);
});
