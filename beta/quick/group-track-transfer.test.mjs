import test from "node:test";
import assert from "node:assert/strict";
import {createGroupTrackTransfer,GROUP_TRACK_PROTOCOL,MAX_GROUP_TRACK_BYTES} from "./group-track-transfer.mjs";
const DATA={title:"Local Song",levels:["hard","normal"],audioKey:"a".repeat(64),setKey:"b".repeat(64)};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,timeout=3000){
  const expires=performance.now()+timeout;
  do{const result=fn();if(result)return result;await delay(12);}while(performance.now()<expires);
  assert.fail("Timed out waiting for expected transfer state.");
}
function harness(t,{drop=()=>false, mutate=p=>p,local=()=>null,required=()=>true}={}){
  const events=[[],[],[],[]], clients=[], messages=[];
  let queued=0;
  for(let i=0;i<4;i++)clients.push(createGroupTrackTransfer({
    clock:()=>performance.now()*7,
    send(to,m){
      assert.ok(JSON.stringify(m).length<8_000);
      assert.match(m.key,/^[a-f0-9]{64}$/);
      if(queued>5)return false;
      messages.push([i,to,m]);
      if(drop(i,to,m))return true;
      queued++;
      setTimeout(()=>{queued--;clients[to].receive(i,mutate(m,i,to));},2);
      return true;
    },
    inspect:async(blob,meta)=>({title:meta.title,bytes:new Uint8Array(await blob.arrayBuffer())}),
    authorize:(from,meta)=>required(i,from,meta),
    resolveLocal:(meta,from)=>local(i,meta,from),
    onOffer:ev=>events[i].push({kind:"offer",...ev}),
    onReady:ev=>events[i].push({kind:"ready",...ev}),
    onStatus:ev=>events[i].push({kind:"status",...ev}),
    onError:ev=>events[i].push({kind:"error",...ev})
  }));
  t.after(()=>clients.forEach(c=>c.close()));
  const find=(seat,kind,state)=>events[seat].find(e=>e.kind===kind&&(!state||e.state===state));
  return {clients,messages,find,events};
}
test("a guest can share one package with two other guests without the relay owner receiving the file",async t=>{
  const lost=new Set();
  const {clients,messages,find}=harness(t,{drop:(from,to,p)=>{
    const id=from+"-"+to+"-"+p.op;
    if((p.op==="done"||p.op==="chunk"&&p.index===3)&&!lost.has(id)){lost.add(id);return true;}
    return false;
  }});
  const data=Uint8Array.from({length:5_100*26+2},(_,i)=>i%221);
  const meta=await clients[1].register(new Blob([data]),DATA);
  assert.deepEqual(meta.levels,["normal","hard"]);
  assert.ok(clients[1].offer(2,meta.key));assert.ok(clients[1].offer(3,meta.key));
  const offer=await waitFor(()=>find(2,"offer"));
  const other=await waitFor(()=>find(3,"offer"));
  assert.equal(messages.some(row=>row[2].op==="chunk"),false);
  assert.equal(offer.from,1);
  assert.ok(offer.accept());assert.ok(other.accept());
  const r=await waitFor(()=>find(2,"ready"));
  assert.deepEqual(r.track.bytes,data);assert.equal(r.cached,false);
  assert.deepEqual((await waitFor(()=>find(3,"ready"))).track.bytes,data);
  await waitFor(()=>find(1,"status","complete"));
  assert.equal(messages.some(([from,to])=>from===0||to===0),false);
  assert.equal(find(0,"offer"),undefined);
  assert.equal(lost.size,4);
});
test("a verified exact local copy skips both prompt and transmission; a decline downloads nothing",async t=>{
  const {clients,messages,find}=harness(t,{local:(to,meta)=>to===1?{title:meta.title}:null});
  const meta=await clients[0].register(new Blob(["bytes"]),DATA);
  clients[0].offer(1,meta.key);clients[0].offer(2,meta.key);
  assert.equal((await waitFor(()=>find(1,"ready"))).cached,true);
  assert.equal(find(1,"offer"),undefined);
  const pending=await waitFor(()=>find(2,"offer"));
  assert.ok(pending.decline());
  await waitFor(()=>find(0,"status","declined"));
  assert.equal(messages.some(row=>row[2].op==="chunk"),false);
});
test("receiver refuses unauthorized offers and never installs a damaged package",async t=>{
  const {clients,find}=harness(t,{required:(seat,from)=>seat!==1||from===2,
    mutate:p=>p.op==="chunk"&&p.index===0?{...p,data:(p.data[0]==="A"?"B":"A")+p.data.slice(1)}:p});
  const bad={protocol:GROUP_TRACK_PROTOCOL,session:"aaabbb00-1234-4300-9000-abcdefffffff",
    op:"offer",key:"c".repeat(64),meta:{...DATA,size:12,key:"c".repeat(64)}};
  assert.equal(clients[1].receive(3,bad),false);
  assert.equal(clients[1].receive(2,{...bad,key:"d".repeat(64)}),false);
  assert.equal(find(1,"offer"),undefined);
  const meta=await clients[2].register(new Blob(["this is a song"]),DATA);
  clients[2].offer(1,meta.key);
  assert.ok((await waitFor(()=>find(1,"offer"))).accept());
  assert.match((await waitFor(()=>find(1,"error"))).error.message,/checksum/);
  assert.equal(find(1,"ready"),undefined);
});
test("the 32 MB bound is enforced and disconnect cancels outstanding consent",async t=>{
  const {clients,find}=harness(t);
  await assert.rejects(clients[0].register(new Blob([new Uint8Array(MAX_GROUP_TRACK_BYTES+1)]),DATA),/32 MB/);
  const meta=await clients[0].register(new Blob(["x"]),DATA);
  assert.ok(clients[0].offer(1,meta.key));
  const pending=await waitFor(()=>find(1,"offer"));
  clients[0].cancelPeer(1);
  await waitFor(()=>find(1,"status","cancelled"));
  assert.equal(pending.accept(),false);
});
