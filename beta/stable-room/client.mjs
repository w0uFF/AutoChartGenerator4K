import {GRACE_MS,ROOM_CODE,TOKEN,DEVICE,HEX,PROTOCOL,ROOM_SEATS} from "./room-state.mjs";

const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0)).buffer;
const encode=value=>btoa(String.fromCharCode(...new Uint8Array(value)));

function deviceKey(){
 const key="wuffbeat-room-device-v1";
 try{
  const existing=localStorage.getItem(key);
  if(DEVICE.test(existing??""))return existing;
  const fresh=HEX(16);localStorage.setItem(key,fresh);return fresh;
 }catch{return HEX(16);}
}
export function stableRoomFactory({endpoint,makeCrypto,Socket=WebSocket,request=fetch,device=deviceKey}){
 const http=new URL(endpoint,location.href);
 const wsURL=new URL(http.href);
 wsURL.protocol=http.protocol==="https:"?"wss:":"ws:";
 wsURL.pathname=http.pathname.replace(/\/$/,"")+"/ws";
 async function api(input,{keepalive=false}={}){
  const res=await request(http.href,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(input),
   cache:"no-store",credentials:"omit",redirect:"error",keepalive,...!keepalive&&{signal:AbortSignal.timeout(6000)}});
  const data=await res.json();
  if(!res.ok){
   const code=data.error;
   throw new Error(({room_full:"This room is full.",players_full:"All four playing spots are taken. You can try joining as a spectator.",spectators_full:"Both spectator spots are taken.",room_closed:"The host closed this room.",room_banned:"You are banned from this room.",slow_down:"Too many join attempts. Try again shortly."})[code]??"The room service could not complete the request.");
  }
  return data;
 }
 return ({onRoster=()=>{},onPeerState=()=>{},onData=()=>{},onReconnect=()=>{},onTerminal=()=>{}}={})=>{
  let socket=null,generation=0,seat=null,room="",token="",roster=null,ended=false,connected=false,retry=null,deadline=0,expire=null,onlineOnce=false;
  const peers=new Map(), ready=new Set();
  const live=ws=>socket===ws&&!ended;
  const open=()=>socket?.readyState===1&&connected;
  function clearTimer(){clearTimeout(retry);clearTimeout(expire);retry=expire=null;}
  function sendSocket(payload){
   if(!open()||socket.bufferedAmount>128000)return false;
   try{socket.send(JSON.stringify(payload));return true;}catch{return false;}
  }
  function frame(peer,kind,body){
   if(peers.get(peer.seat)!==peer)return false;
   return sendSocket({op:"frame",kind,body,to:peer.seat,toId:peer.id,toBinding:peer.binding});
  }
  function notify(s,state){onPeerState(s,state);}
  function suspend(){
   for(const [remote,peer] of peers)if(ready.delete(remote))notify(remote,"suspended");
   peers.clear();
  }
  function end(reason){
   if(ended)return;
   ended=true;connected=false;clearTimer();suspend();
   const old=socket;socket=null;try{old?.close();}catch{}
   onReconnect(null);onTerminal(reason);
  }
  function restore(){
   if(ended)return;
   if(!deadline){deadline=Date.now()+GRACE_MS;expire=setTimeout(()=>end("Reconnect timed out. The room or seat was released."),GRACE_MS);}
   onReconnect({until:deadline});
   if(!retry)retry=setTimeout(()=>{retry=null;reconnect();},700);
  }
  function lost(ws){
   if(!live(ws))return;
   connected=false;socket=null;suspend();
   try{ws.close();}catch{}
   restore();
  }
  function addPeer(other,binding){
    const peer={...other,link:binding,box:null,tail:Promise.resolve(),outbox:Promise.resolve(),accepted:false};
    peers.set(other.seat,peer);
    peer.key=makeCrypto("stable."+room+"."+binding,seat===0?"host":"guest");
    if(seat===0)void peer.key.then(box=>{
      peer.box=box;
      if(peers.get(other.seat)===peer)frame(peer,"key",box.ownHello);
    }).catch(()=>{});
  }
  function update(snapshot){
   if(snapshot.code!==room||snapshot.seat!==seat||!Array.isArray(snapshot.peers)||snapshot.peers.length>ROOM_SEATS||
     !snapshot.peers.some(p=>p.seat===seat&&p.id===snapshot.id))return;
   const self=snapshot.peers.find(p=>p.seat===seat);
   if(!self.binding)return;
   connected=true;onlineOnce=true;deadline=0;clearTimer();onReconnect(null);
   const other=snapshot.peers.filter(p=>seat===0?p.seat!==0:p.seat===0);
   const old=roster;
   roster=snapshot;
   onRoster({code:"s-"+room,invites:["s-"+room],seat,revision:snapshot.revision,peers:snapshot.peers});
   for(const p of other){
    const previous=peers.get(p.seat);
    const link=seat===0?self.binding+"."+p.binding:p.binding+"."+self.binding;
    if(!p.binding||previous&&previous.link!==link){
      peers.delete(p.seat);
      if(ready.delete(p.seat))notify(p.seat,"suspended");
    }
    if(!p.binding){if(seat!==0)onReconnect({until:p.until,waitingForHost:true});continue;}
    if(!peers.has(p.seat))addPeer(p,link);
   }
   for(const previous of old?.peers??[])if(previous.seat!==seat&&(seat===0||previous.seat===0)&&!other.some(p=>p.seat===previous.seat&&p.id===previous.id)){
    if(peers.get(previous.seat)?.id===previous.id)peers.delete(previous.seat);
    ready.delete(previous.seat);notify(previous.seat,"closed");
   }
  }
  function receive(m){
   const peer=peers.get(m.from);
   if(!peer||peer.id!==m.fromId||peer.binding!==m.fromBinding)return;
   peer.tail=peer.tail.then(async()=>{
    if(peers.get(peer.seat)!==peer)return;
    const box=peer.box??await peer.key;peer.box=box;
    if(peers.get(peer.seat)!==peer)return;
    if(m.kind==="key"&&!peer.accepted){
      await box.accept(m.body);peer.accepted=true;
      if(peers.get(peer.seat)!==peer)return;
      if(seat!==0)frame(peer,"key",box.ownHello);
      ready.add(peer.seat);notify(peer.seat,"open");
    }else if(m.kind==="data"&&peer.accepted&&typeof m.body==="string"){
      const decoded=await box.decrypt(decode(m.body));
      if(peers.get(peer.seat)===peer&&typeof decoded==="string")onData(peer.seat,JSON.parse(decoded));
    }
   }).catch(()=>{if(peers.get(peer.seat)===peer)lost(socket);});
  }
  const terminalMessage=reason=>reason==="kicked"?"The host removed you from the room.":
    reason==="banned"?"The host banned you from this room.":"The host closed the room.";
  function reconnect(force=false){
   if(ended||(!token)||(!force&&socket?.readyState===0)||open())return;
   if(socket){const previous=socket;socket=null;try{previous.close();}catch{}}
   const run=++generation, url=new URL(wsURL.href);
   url.searchParams.set("code",room);
   const ws=new Socket(url.href,[PROTOCOL,"auth."+token]);socket=ws;
   ws.addEventListener("message",event=>{
    if(!live(ws)||run!==generation||typeof event.data!=="string"||event.data.length>13000)return;
    let m;try{m=JSON.parse(event.data);}catch{return;}
    if(m.op==="roster")update(m);
    else if(m.op==="frame"&&connected)receive(m);
    else if(m.op==="end")end(terminalMessage(m.reason));
   });
   ws.addEventListener("close",event=>{
    if(!live(ws))return;
    if(event.code===4001)end(terminalMessage(event.reason));
    else lost(ws);
   });
   ws.addEventListener("error",()=>lost(ws));
   if(!onlineOnce&&!deadline){
    deadline=Date.now()+GRACE_MS;
    expire=setTimeout(()=>end("Could not connect to the room."),GRACE_MS);
   }
  }
  async function enter(op,code,name,role="player"){
   const result=await api({op,code,name,role,device:device()});
   if(ended){if(result.token)void api({op:"leave",code:result.code,token:result.token},{keepalive:true}).catch(()=>{});return;}
   if(!ROOM_CODE.test(result.code)||!TOKEN.test(result.token)||!Number.isInteger(result.seat)||result.seat<0||result.seat>=ROOM_SEATS||(op==="join"&&result.role!==role))
    throw Error("The room service returned an invalid session.");
   room=result.code;token=result.token;seat=result.seat;reconnect();
  }
  return {
   create(name){return enter("create",null,name);},
   async join(invite,name,confirmNickname,readRole){
    const value=confirmNickname?await confirmNickname:name;
    if(ended||value===null)return;
    return enter("join",invite.replace(/^s-/,""),value,readRole?.()==="spectator"?"spectator":"player");
   },
   setRole(role){
    if(!open()||!["player","spectator"].includes(role))return Promise.reject(Error("Wait for the room to reconnect."));
    return api({op:"role",code:room,token,role});
   },
   reconnect:()=>reconnect(true),
   getOpenSeats:()=>[...ready],
   send(to,payload){
    const peer=peers.get(to);
    if(!open()||!peer?.accepted||!ready.has(to))return false;
    const data=JSON.stringify(payload), ws=socket;
    if(data.length>8000||ws.bufferedAmount>110000)return false;
    peer.outbox=peer.outbox.then(async()=>{
      if(socket!==ws||!open()||peers.get(to)!==peer)return;
      const body=encode(await peer.box.encrypt(data));
      if(!frame(peer,"data",body)&&socket===ws&&peers.get(to)===peer)lost(ws);
    }).catch(()=>{if(socket===ws&&peers.get(to)===peer)lost(ws);});
    return true;
   },
   remove(remote){
    const p=roster?.peers.find(item=>item.seat===remote);
    if(seat!==0||!p||remote===0)return false;
    void api({op:"kick",code:room,token,seat:remote,id:p.id}).catch(()=>{});
    return true;
   },
   ban(remote){
    const p=roster?.peers.find(item=>item.seat===remote);
    if(seat!==0||!p||remote===0)return false;
    return api({op:"ban",code:room,token,seat:remote,id:p.id});
   },
   async close(){
    if(ended)return;
    ended=true;connected=false;clearTimer();peers.clear();ready.clear();onReconnect(null);
    const old=socket;socket=null;
    const leaving=room&&token?api({op:"leave",code:room,token},{keepalive:true}).catch(()=>{}):null;
    try{old?.close();}catch{}
    await leaving;
   }
  };
 };
}
