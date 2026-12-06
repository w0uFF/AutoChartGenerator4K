import {ROOM_CODE,TOKEN,DEVICE,PROTOCOL,MAX_FRAME,HEX,createRoom,admit,changeRole,findSeat,expire,roster,bind,pause,remove,ban,deadline,route} from "./room-state.mjs";

const PATH="/v3/room", ALLOWED=new Set(["https://wuffbeat.org","https://www.wuffbeat.org"]);
const encoder=new TextEncoder();
const hash=async token=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(token))),x=>x.toString(16).padStart(2,"0")).join("");
const response=(status,body)=>Response.json(body,{status,headers:{"cache-control":"no-store"}});
const error=(status,text)=>response(status,{error:text});
const allowed=(origin,env)=>ALLOWED.has(origin)||env.ALLOW_LOCAL_ORIGIN==="true"&&/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin??"");
async function smallBody(request){
 const reader=request.body?.getReader();
 if(!reader)throw Error("Missing body");
 try{
  let size=0;const chunks=[];
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>4096){await reader.cancel();throw Error("Body too large");}
   chunks.push(value);
  }
  const bytes=new Uint8Array(size);
  let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.byteLength;}
  const data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Invalid body");
  return data;
 }finally{reader.releaseLock();}
}
export default {async fetch(request,env){
 const url=new URL(request.url), origin=request.headers.get("origin");
 if(!allowed(origin,env)){if(env.DEBUG_ROOM==="true")console.log("rejected origin",origin,request.method);return error(403,"origin_not_allowed");}
 const cors={"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS","access-control-allow-headers":"content-type","vary":"Origin"};
 if(url.pathname!==PATH&&url.pathname!==PATH+"/ws")return error(404,"not_found");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(url.pathname.endsWith("/ws")){
  const code=url.searchParams.get("code")??"";
  if(!ROOM_CODE.test(code)||request.headers.get("upgrade")?.toLowerCase()!=="websocket")return error(400,"invalid_socket");
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
 }
 if(request.method!=="POST")return error(405,"method_not_allowed");
 let input;try{input=await smallBody(request);}catch{return new Response(JSON.stringify({error:"invalid_request"}),{status:400,headers:{...cors,"content-type":"application/json"}});}
 const code=input.op==="create"?HEX(12):input.code;
 const ip=request.headers.get("CF-Connecting-IP")??"unknown";
 if(!ROOM_CODE.test(code??""))return new Response(JSON.stringify({error:"invalid_room"}),{status:400,headers:{...cors,"content-type":"application/json"}});
 if(env.ROOM_RATE&&["create","join"].includes(input.op)){
  const {success}=await env.ROOM_RATE.limit({key:input.op+":"+ip});
  if(!success)return new Response(JSON.stringify({error:"slow_down"}),{status:429,headers:{...cors,"content-type":"application/json"}});
 }
 const result=await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request(new URL(PATH,request.url),{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...input,code})
 }));
 return new Response(result.body,{status:result.status,headers:{...Object.fromEntries(result.headers),...cors}});
}};

export class WuffStableRoom{
 constructor(ctx,env){
  this.debug=env?.DEBUG_ROOM==="true";
  this.ctx=ctx;this.room=null;this.loaded=ctx.blockConcurrencyWhile(async()=>{this.room=await ctx.storage.get("room")??null;});
  this.budgets=new WeakMap();
 }
 sockets(){return this.ctx.getWebSockets().filter(ws=>ws.readyState===1);}
 send(ws,value){try{ws?.send(JSON.stringify(value));}catch{}}
 socketFor(seat,binding){
  return this.ctx.getWebSockets("seat-"+seat).find(ws=>ws.readyState===1&&ws.deserializeAttachment()?.binding===binding);
 }
 async commit(){
  if(this.room)await this.ctx.storage.put("room",this.room);else await this.ctx.storage.delete("room");
  const next=deadline(this.room);
  if(Number.isFinite(next))await this.ctx.storage.setAlarm(next);
  else await this.ctx.storage.deleteAlarm();
 }
 fanout(){
  if(!this.room)return;
  const snapshot=roster(this.room);
  for(const socket of this.sockets()){
   const attachment=socket.deserializeAttachment();
   const p=this.room.players[attachment?.seat];
   if(p&&p.binding===attachment?.binding)this.send(socket,{op:"roster",...snapshot,seat:attachment.seat,id:p.id});
  }
 }
 async end(reason){
  this.room=null;await this.commit();
  for(const ws of this.sockets()){this.send(ws,{op:"end",reason});try{ws.close(4001,reason);}catch{}}
 }
 async prune(){
  const {room,removed}=expire(this.room,Date.now());
  if(!removed.length)return;
  if(!room){await this.end("host_left");return;}
  this.room=room;await this.commit();this.fanout();
 }
 async fetch(request){
  await this.loaded;
  const url=new URL(request.url), socket=url.pathname.endsWith("/ws");
  let input;
  if(socket){
   const protocols=(request.headers.get("sec-websocket-protocol")??"").split(",").map(x=>x.trim());
   const key=protocols.find(x=>x.startsWith("auth."))?.slice(5);
   if(!protocols.includes(PROTOCOL)||!TOKEN.test(key??""))return error(401,"not_authorized");
   input={op:"socket",token:key};
  }else input=await request.json();
  const issued=["create","join"].includes(input.op)?HEX(32):null;
  const token=issued??input.token;
  const digest=TOKEN.test(token??"")?await hash(token):null;
  const deviceHash=issued&&DEVICE.test(input.device??"")?await hash(input.code+":"+input.device):null;
  if(issued&&!deviceHash)return error(400,"invalid_device");

  return this.ctx.blockConcurrencyWhile(async()=>{
   await this.prune();
   const now=Date.now();
   if(input.op==="create"){
    if(this.room)return error(409,"collision");
    this.room=createRoom(input.code,input.name,digest,now,deviceHash);
    await this.commit();return response(201,{code:this.room.code,seat:0,token:issued});
   }
   if(!this.room)return error(404,"room_closed");
   if(input.op==="join"){
    const seat=admit(this.room,input.name,digest,now,deviceHash,input.role??"player");
    if(seat===-3)return error(400,"invalid_role");
    if(seat===-2)return error(403,"room_banned");
    if(seat<0)return error(409,input.role==="spectator"?"spectators_full":"players_full");
    await this.commit();this.fanout();
    return response(200,{code:this.room.code,seat,role:input.role??"player",token:issued});
   }
   const seat=digest?findSeat(this.room,digest):-1;
   if(seat<0){if(this.debug)console.log("seat unavailable",input.op,this.room.players.map(p=>p?p.binding?"online":p.until-Date.now():null));return error(403,"seat_unavailable");}
   const p=this.room.players[seat];
   if(input.op==="role"){
    if(!p.binding)return error(403,"seat_unavailable");
    const revision=this.room.revision, reason=changeRole(this.room,seat,input.role);
    if(reason)return error(reason==="invalid_role"?400:409,reason);
    if(this.room.revision!==revision){await this.commit();this.fanout();}
    return response(200,{role:input.role});
   }
   if(input.op==="leave"){if(this.debug)console.log("explicit leave",seat);await this.leave(seat);return response(200,{closed:true});}
   if(input.op==="kick"||input.op==="ban"){
    if(seat!==0||!Number.isInteger(input.seat)||this.room.players[input.seat]?.id!==input.id||input.seat===0)return error(403,"not_authorized");
    if(input.op==="ban"){
     const seats=ban(this.room,input.seat);
     if(!seats.length)return error(409,"ban_unavailable");
     for(const target of seats)await this.leave(target,"banned");
    }else await this.leave(input.seat,"kicked");
    return response(200,{removed:true});
   }
   if(!socket)return error(400,"invalid_operation");
   const binding=HEX(12);
   if(!bind(this.room,seat,binding,now)){if(this.debug)console.log("grace ended",seat);return error(403,"grace_ended");}
   if(this.debug)console.log("socket bind",seat);
   const [client,server]=Object.values(new WebSocketPair());
   server.serializeAttachment({seat,binding});
   this.ctx.acceptWebSocket(server,["seat-"+seat]);
   for(const old of this.ctx.getWebSockets("seat-"+seat))if(old!==server){try{old.close(4002,"replaced");}catch{}}
   await this.commit();this.fanout();
   return new Response(null,{status:101,webSocket:client,headers:{"sec-websocket-protocol":PROTOCOL}});
  });
 }
 async leave(seat,reason="left"){
  if(seat===0){await this.end("host_left");return;}
  const ws=this.socketFor(seat,this.room?.players[seat]?.binding);
  if(!this.room||!remove(this.room,seat))return;
  await this.commit();this.fanout();
  this.send(ws,{op:"end",reason});try{ws?.close(4001,reason);}catch{}
 }
 async webSocketClose(ws,code,reason){
  try{ws.close(code===1000||(code>=3000&&code<=4999)?code:1000,reason??"");}catch{}
  await this.loaded;
  const {seat,binding}=ws.deserializeAttachment()??{};
  await this.ctx.blockConcurrencyWhile(async()=>{
   if(!this.room||!pause(this.room,seat,binding,Date.now()))return;
   if(this.debug)console.log("socket paused",seat);
   await this.commit();this.fanout();
  });
 }
 async webSocketError(ws){await this.webSocketClose(ws);}
 async webSocketMessage(ws,text){
  await this.loaded;
  if(typeof text!=="string"||text.length>MAX_FRAME){try{ws.close(1009,"frame_too_large");}catch{}return;}
  const a=ws.deserializeAttachment();
  if(!this.room||!a||this.room.players[a.seat]?.binding!==a.binding)return;
  const now=Date.now(), previous=this.budgets.get(ws);
  const budget=previous&&now-previous.started<1000?previous:{count:0,started:now};
  this.budgets.set(ws,budget);if(++budget.count>1200){try{ws.close(1008,"rate_limit");}catch{}return;}
  let input;try{input=JSON.parse(text);}catch{return;}
  if(input?.op==="ping"){this.send(ws,{op:"pong"});return;}
  const forwarded=route(this.room,a.seat,a.binding,input);
  if(forwarded)this.send(this.socketFor(input.to,input.toBinding),forwarded);
 }
 async alarm(){
  await this.loaded;
  await this.ctx.blockConcurrencyWhile(async()=>{await this.prune();});
 }
}

