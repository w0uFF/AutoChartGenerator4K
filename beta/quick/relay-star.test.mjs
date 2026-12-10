import assert from "node:assert/strict";
import {makeRelayStarFactory} from "./relay-star.mjs";
const rooms=new Map();
let number=2;
const signal=async(op,fields)=>{
  const {code,token,offer,answer}=fields;
  if(op==="create"){
    const serial=number++;
    const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code="WUFF"+alphabet[Math.floor(serial/alphabet.length)]+alphabet[serial%alphabet.length];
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
for(let n=0;n<6;n++) clients.push(factory({onRoster:v=>{updates[n]=v},onData:(seat,p)=>incoming.push([n,seat,p.op]),onError:e=>errors.push(e.message)}));
try{
 const invite=await clients[0].create("Host");
 const codes=invite.code.split(" / ");assert.equal(codes.length,5);
 const assigned=await Promise.all(clients.slice(1).map((client,i)=>client.join(invite.code,"Guest "+i)));
 assert.deepEqual(assigned.map(entry=>entry.code).sort(),[...codes].sort());
 const extra=factory();
 await assert.rejects(extra.join(invite.code,"Overflow"),/room is full/);
 await extra.close();
 for(let i=0;i<100&&updates.some(r=>r?.peers?.length!==6);i++)await new Promise(r=>setTimeout(r,4));
 assert.deepEqual(clients[0].getOpenSeats(),[1,2,3,4,5]);
 for(let i=1;i<6;i++){
  assert.equal(updates[i].seat,codes.indexOf(assigned[i-1].code)+1);
  assert.equal(updates[i].peers.length,6);
  assert.equal(clients[i].send(0,{protocol:"wuffbeat-group-1",op:"ready"}),true);
  assert.equal(clients[i].send(i===1?2:1,{protocol:"wuffbeat-group-1",op:"ready"}),false);
  assert.equal(clients[0].send(i,{protocol:"wuffbeat-group-1",op:"start"}),true);
 }
 await new Promise(r=>setTimeout(r,2));
 assert.equal(incoming.length,10);
 assert.deepEqual(incoming.filter(r=>r[0]===0).map(r=>r[1]).sort(),[1,2,3,4,5]);
 assert.deepEqual(errors,[]);
 console.log("PASS host and five guests pair over separate v1 rooms, receive the same roster, and route gameplay by bound seat");
}finally{
 for(const c of clients.reverse())await c.close();
 assert.equal(rooms.size,0);
}

const wait=async(predicate,label)=>{
 for(let i=0;i<350;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10));}
 throw Error('Timed out: '+label);
};
{
 const one=makeRelayStarFactory({signal,openRelay,makeDescription:async t=>t,pauseFor:()=>new Promise(r=>setTimeout(r,1)),
   guestLimit:1,roomKind:'kibble-run-1v1'});
 let roster;
 const host=one({onRoster:value=>{roster=value}});
 const guest=one();
 const later=one();
 const denied=one();
 try{
  const {code}=await host.create('Host');
  assert.match(code,/^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(rooms.size,1);
  const old=code;
  const refresh=await host.refreshInvites(true);
  assert.deepEqual(refresh,{refreshed:1,available:1});
  const current=roster.invites[0];
  assert.notEqual(current,old);
  assert.ok(!rooms.has(old));
  assert.equal(rooms.size,1);
  await assert.rejects(denied.join(old,'Expired guest'));
  await guest.join(current,'Guest');
  await wait(()=>host.getOpenSeats().length===1,'first guest paired');
  await assert.rejects(denied.join(current,'Overflow'));
  assert.deepEqual(host.getOpenSeats(),[1]);
  assert.deepEqual(await host.refreshInvites(true),{refreshed:0,available:0});
  assert.deepEqual(host.getOpenSeats(),[1]);
  assert.ok(rooms.has(current));
  await guest.close();
  await wait(()=>Boolean(roster.invites?.[0]),'replacement invite');
  const replacement=roster.invites[0];
  assert.notEqual(replacement,current);
  assert.ok(!rooms.has(current));
  assert.equal(rooms.size,1);
  await later.join(replacement,'Replacement');
  await wait(()=>host.getOpenSeats().length===1,'replacement guest paired');
  assert.deepEqual(roster.peers.map(p=>p.name),['Host','Replacement']);
  console.log('PASS 1v1 allocates one relay lease; manual refresh invalidates old code without replacing room; full room never kicks guest; reconnect shares a fresh invite.');
 }finally{
  await denied.close();await later.close();await guest.close();await host.close();
  assert.equal(rooms.size,0);
 }
 const hostType=one();
 const generalGuest=factory();
 let rejection;
 const different=factory();
 const normal=await different.create('PulseFour');
 const isolated=one({onError:error=>{rejection=error.message;}});
 try{
  const {code}=await hostType.create('VR');
  await generalGuest.join(code,'Other mode');
  await isolated.join(normal.code.split(' / ')[0],'Wrong room',null,{allowLegacyKind:true});
  await wait(()=>Boolean(rejection),'wrong mode refusal');
  assert.deepEqual(hostType.getOpenSeats(),[]);
  assert.equal(rejection,'This invite is not for the same game mode.');
  console.log('PASS WuffbeatVR refuses a PulseFour room handshake and vice versa.');
 }finally{
  for(const client of [isolated,different,generalGuest,hostType])await client.close();
  assert.equal(rooms.size,0);
 }
}
{
 let vr=false,lastRoster,full;
 const host=factory({lobbyVR:true,onRoster:data=>{lastRoster=data;},admission:peers=>!vr||peers.length<2});
 const guest=factory({lobbyVR:true});
 const overflow=factory({lobbyVR:true,onError:error=>{full=error.message;}});
 try{
  const {code}=await host.create('Host');
  await guest.join(code,'Guest');
  await wait(()=>host.getOpenSeats().length===1,'first guest paired');
  vr=true;
  await overflow.join(code,'Overflow');
  await wait(()=>Boolean(full),'VR room refuses additional guests');
  assert.match(full,/room is full/);
  assert.deepEqual(lastRoster.peers.map(row=>[row.name,row.lobbyVR]),[['Host',true],['Guest',true]]);
  assert.equal(guest.send(0,{protocol:"wuffbeat-group-1",op:"keep-existing-link"}),true);
 }finally{
  await overflow.close();await guest.close();await host.close();
  assert.equal(rooms.size,0);
 }
}
