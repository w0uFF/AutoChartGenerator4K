import assert from "node:assert/strict";
import {makeRelayStarFactory} from "./relay-star.mjs";
const rooms=new Map();
let number=2;
const signal=async(op,fields)=>{
  const {code,token,offer,answer}=fields;
  if(op==="create"){
    const code="WUFFA"+number++;
    rooms.set(code,{offer,host:code+"-host",guest:code+"-guest",links:{}});
    return {code,host:rooms.get(code).host};
  }
  const r=rooms.get(code);
  if(op==="join"){if(!r||r.pending||r.approved)throw Error("Unavailable.");r.pending=true;return {guest:r.guest};}
  if(!r||(token!==r.host&&token!==r.guest))throw Error("Unauthorized.");
  if(op==="close"){assert.equal(token,r.host);rooms.delete(code);return {};}
  if(op==="status")return token===r.host?{pending:r.pending,answer:r.answer,relay:r.relay}:{offer:r.approved?r.offer:undefined,relay:r.relay};
  if(op==="approve"){assert.equal(token,r.host);r.pending=false;r.approved=true;return {};}
  if(op==="answer"){assert.equal(token,r.guest);assert.ok(r.approved);r.answer=answer;return {};}
  if(op==="relay"){assert.ok(r.answer);r.relay=true;return {};}
  throw Error(op);
};
function openRelay({code,token,role}){
  const r=rooms.get(code);assert.equal(r[role],token);assert.ok(r.relay);
  const c=new EventTarget();
  c.readyState="connecting";c.bufferedAmount=0;
  const peer=role==="host"?"guest":"host";
  c.send=data=>{assert.equal(c.readyState,"open");queueMicrotask(()=>r.links[peer].dispatchEvent(new MessageEvent("message",{data})));};
  c.close=()=>{if(c.readyState==="closed")return;c.readyState="closed";c.dispatchEvent(new Event("close"));r.links[peer]?.close();};
  r.links[role]=c;
  if(r.links[peer])queueMicrotask(()=>{
    c.readyState=r.links[peer].readyState="open";
    r.links[peer].dispatchEvent(new Event("open"));c.dispatchEvent(new Event("open"));
  });
  return c;
}
const factory=makeRelayStarFactory({signal,openRelay,makeDescription:async t=>t,pauseFor:()=>new Promise(r=>setTimeout(r,1))});
const clients=[];
const errors=[],updates=[],incoming=[];
for(let n=0;n<4;n++) clients.push(factory({onRoster:v=>{updates[n]=v},onData:(seat,p)=>incoming.push([n,seat,p.op]),onError:e=>errors.push(e.message)}));
try{
 const invite=await clients[0].create("Host");
 const codes=invite.code.split(" / ");assert.equal(codes.length,3);
 for(let i=1;i<4;i++)await clients[i].join(codes[i-1],"Guest "+i);
 for(let i=0;i<100&&updates.some(r=>r?.peers?.length!==4);i++)await new Promise(r=>setTimeout(r,4));
 assert.deepEqual(clients[0].getOpenSeats(),[1,2,3]);
 for(let i=1;i<4;i++){
  assert.equal(updates[i].seat,i);
  assert.equal(updates[i].peers.length,4);
  assert.equal(clients[i].send(0,{protocol:"wuffbeat-group-1",op:"ready"}),true);
  assert.equal(clients[i].send(i===1?2:1,{protocol:"wuffbeat-group-1",op:"ready"}),false);
  assert.equal(clients[0].send(i,{protocol:"wuffbeat-group-1",op:"start"}),true);
 }
 await new Promise(r=>setTimeout(r,2));
 assert.deepEqual(incoming.sort(),[[0,1,"ready"],[0,2,"ready"],[0,3,"ready"],[1,0,"start"],[2,0,"start"],[3,0,"start"]].sort());
 assert.deepEqual(errors,[]);
 console.log("PASS host and three guests pair over separate v1 rooms, receive the same roster, and route gameplay by bound seat");
}finally{
 for(const c of clients.reverse())await c.close();
 assert.equal(rooms.size,0);
}
