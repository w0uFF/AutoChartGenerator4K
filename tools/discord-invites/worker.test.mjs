import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createWorker,COMMAND} from "./worker.mjs";

const origin="https://wuffbeat.org", prefix="/api/discord-invites";
const owner="1583217492950646858", friend="1583217492950646859", app="1583217492950646857", dm="1583217492950646861";
const toHex=b=>Buffer.from(b).toString("hex");

async function fixture(t) {
  const keys=await crypto.subtle.generateKey("Ed25519",true,["sign","verify"]);
  const db=new DatabaseSync(":memory:"); t.after(()=>db.close());
  db.exec(readFileSync(new URL("./schema.sql",import.meta.url),"utf8"));
  const limit={success:true};
  const env={
    DISCORD_INVITES_ENABLED:"true",DISCORD_APP_ID:app,DISCORD_PUBLIC_KEY:toHex(await crypto.subtle.exportKey("raw",keys.publicKey)),
    INVITES_DB:{prepare(sql){return {bind(...args){const s=db.prepare(sql);return {
      first:async()=>s.get(...args),
      run:async()=>({meta:{changes:Number(s.run(...args).changes)}}),
    };}};}},
    PAIR_LIMIT:{limit:async()=>limit},
  };
  let now=1800000000;
  const worker=createWorker({clock:()=>now});
  const run=(path,init)=>worker.fetch(new Request(origin+prefix+path,init),env);
  const browser=(path,{method="GET",token,body,from=origin}={})=>run(path,{method,
    headers:{Origin:from,...(token&&{Authorization:"Bearer "+token}),...(body&&{"Content-Type":"application/json"})},
    ...(body&&{body:JSON.stringify(body)}),
  });
  async function signed(input,{timestamp=String(now),tamper=false}={}) {
    const body=JSON.stringify(input), sig=await crypto.subtle.sign("Ed25519",keys.privateKey,Buffer.from(timestamp+body));
    return run("/interactions",{method:"POST",headers:{"X-Signature-Ed25519":toHex(sig),"X-Signature-Timestamp":timestamp},body:tamper?body+" ":body});
  }
  const action={type:2,application_id:app,context:2,user:{id:owner},channel_id:dm,channel:{type:1},
    authorizing_integration_owners:{"1":owner},data:{type:2,name:COMMAND,target_id:friend,resolved:{users:{[friend]:{id:friend}}}}};
  const pair=(code,make=action)=>signed({...make,type:5,data:{custom_id:"wuffbeat_pair_v1",components:[{type:18,component:{type:4,custom_id:"pair_code",value:code}}]}});
  const start=async()=>await (await browser("/pair/start",{method:"POST"})).json();
  return {env,limit,browser,signed,action,pair,start,advance(sec){now+=sec;}};
}

test("only signed Discord interactions get responses, and a valid ping can verify the route",async t=>{
  const f=await fixture(t);
  const p=await f.signed({type:1});
  assert.deepEqual(await p.json(),{type:1});
  assert.equal((await f.signed(f.action,{tamper:true})).status,401);
  assert.equal((await f.signed({...f.action,application_id:friend})).status,401);
  assert.equal((await f.signed(f.action,{timestamp:"1799999000"})).status,401);
  f.env.DISCORD_INVITES_ENABLED="false";
  assert.equal((await f.browser("/capabilities")).status,503);
});

test("pair, choose the DM friend, serve one URL button, and expire the lobby",async t=>{
  const f=await fixture(t);
  const {token,code,expiresIn}=await f.start();
  assert.match(code,/^[A-F0-9]{12}$/);assert.match(token,/^[a-f0-9]{64}$/);assert.equal(expiresIn,300);
  assert.deepEqual(await (await f.browser("/pair/status",{token})).json(),{status:"pending"});
  const modal=await (await f.signed(f.action)).json();
  assert.equal(modal.type,9);
  assert.equal((await (await f.pair(code)).json()).data.flags,64);
  assert.deepEqual(await (await f.browser("/pair/status",{token})).json(),{status:"linked"});
  assert.equal((await f.browser("/lobby",{method:"POST",token,body:{code:"ABC234"}})).status,204);
  const reply=await (await f.signed(f.action)).json();
  assert.equal(reply.type,4);assert.equal(reply.data.flags,undefined);
  assert.deepEqual(reply.data.allowed_mentions,{parse:[]});
  assert.deepEqual(reply.data.components[0].components,[{type:2,style:5,label:"Join WuffBeat lobby",url:origin+"/invite/#group=ABC234"}]);
  f.advance(45);
  assert.match((await (await f.signed(f.action)).json()).data.content,/No open/);
});

test("blocks server, group DM, unresolved recipients, missing user installation and non-owner links",async t=>{
  const f=await fixture(t); const {token,code}=await f.start(); await f.pair(code);
  await f.browser("/lobby",{method:"POST",token,body:{code:"ABC234"}});
  for (const invalid of [{...f.action,context:0},{...f.action,channel:{type:3}},
    {...f.action,authorizing_integration_owners:{"1":friend}},
    {...f.action,data:{...f.action.data,resolved:{}}},
    {...f.action,channel:{type:1,recipients:[{id:app}]}},
    {...f.action,data:{...f.action.data,target_id:owner}},
  ]) {
    const m=await (await f.signed(invalid)).json();assert.equal(m.data.flags,64);assert.ok(!m.data.components);
  }
  const other=await (await f.signed({...f.action,user:{id:friend},authorizing_integration_owners:{"1":friend},
    data:{...f.action.data,target_id:owner,resolved:{users:{[owner]:{id:owner}}}}})).json();
  assert.equal(other.type,9);
});

test("origin, token, body, revocation, expired codes and replacement are enforced",async t=>{
  const f=await fixture(t); const {token,code}=await f.start(); await f.pair(code);
  for (const invalid of [{code:"https://example.net"},{code:"ABC234",target:friend},{code:"ABC234?"},{}]) {
    assert.equal((await f.browser("/lobby",{method:"POST",token,body:invalid})).status,400);
  }
  assert.equal((await f.browser("/lobby",{method:"POST",token,body:{code:"ABC234"},from:"https://example.net"})).status,403);
  assert.equal((await f.browser("/lobby",{method:"POST",token,body:{code:null}})).status,204);
  assert.match((await (await f.signed(f.action)).json()).data.content,/No open/);
  const fresh=await f.start(); await f.pair(fresh.code);
  assert.equal((await f.browser("/pair/status",{token})).status,404);
  assert.equal((await f.browser("/unlink",{method:"POST",token:fresh.token})).status,204);
  const stale=await f.start();f.advance(301);
  assert.match((await (await f.pair(stale.code)).json()).data.content,/expired/);
  assert.equal((await f.browser("/pair/status",{token:stale.token})).status,404);
  f.limit.success=false;
  assert.equal((await f.browser("/pair/start",{method:"POST"})).status,429);
});
