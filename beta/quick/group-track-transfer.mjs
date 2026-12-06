export const GROUP_TRACK_PROTOCOL = "wuffbeat-group-track-1";
export const MAX_GROUP_TRACK_BYTES = 32 * 1024 * 1024;
const MAX_HELD_BYTES = 64 * 1024 * 1024;
const CHUNK = 5_100, WINDOW = 20;
const WAIT = 120_000, STALL = 35_000, RETRY = 900;
const LEVELS = ["easy","normal","hard","expert"];
const HASH = /^[a-f0-9]{64}$/;
const SESSION = /^[a-f0-9-]{36}$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const hasSeat = value => Number.isInteger(value) && value >= 0 && value <= 3;
const integer = (value,min,max) => Number.isSafeInteger(value) && value >= min && value <= max;
const cleanTitle = value => typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,120) : "";
const hex = bytes => Array.from(new Uint8Array(bytes), v => v.toString(16).padStart(2,"0")).join("");
const hashBlob = async blob => hex(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()));
function descriptor(p){
  if(!p||typeof p.key!=="string"||!HASH.test(p.key)||!integer(p.size,1,MAX_GROUP_TRACK_BYTES)||
     typeof p.audioKey!=="string"||!HASH.test(p.audioKey)||typeof p.setKey!=="string"||!HASH.test(p.setKey)||
     !Array.isArray(p.levels)||!p.levels.length||p.levels.length>4||
     p.levels.some(x=>!LEVELS.includes(x))||new Set(p.levels).size!==p.levels.length)return null;
  const title=cleanTitle(p.title);
  if(!title)return null;
  return Object.freeze({key:p.key,size:p.size,title,levels:Object.freeze(LEVELS.filter(x=>p.levels.includes(x))),audioKey:p.audioKey,setKey:p.setKey});
}
const same = (a,b) => a.key===b.key && a.size===b.size && a.audioKey===b.audioKey && a.setKey===b.setKey && a.levels.join()===b.levels.join();
function chunkEncode(data){
  if(typeof data.toBase64==="function")return data.toBase64();
  return btoa(String.fromCharCode(...data));
}
function chunkDecode(data,length){
  if(typeof data!=="string"||data.length!==Math.ceil(length/3)*4||!BASE64.test(data))return null;
  try{
    const bytes=typeof Uint8Array.fromBase64==="function" ? Uint8Array.fromBase64(data) : Uint8Array.from(atob(data), c=>c.charCodeAt(0));
    return bytes.length===length?bytes:null;
  }catch{return null;}
}

export function createGroupTrackTransfer({
  send, inspect, authorize=()=>true, resolveLocal=()=>null, onOffer=()=>{}, onReady=()=>{}, onStatus=()=>{}, onError=()=>{},
  clock=()=>performance.now(), timers=globalThis
}={}){
  if(typeof send!=="function"||typeof inspect!=="function")throw TypeError("Track transfer requires a sender and package reader.");
  const incoming=new Map(), outgoing=new Map(), packages=new Map(), terminal=new Map();
  let interval=null, closed=false, reserved=0;
  const alive=(map,state)=>!closed&&map.get(state.from)===state;
  const wire=(from,session,key,op,data={})=>{
    if(closed)return false;
    try{return send(from,{protocol:GROUP_TRACK_PROTOCOL,session,key,op,...data})===true;}catch{return false;}
  };
  const msg=(s,op,data)=>wire(s.from,s.session,s.meta.key,op,data);
  const event=(s,more={})=>({from:s.from,meta:s.meta,...more});
  const status=(s,state,more)=>onStatus(event(s,{state,...more}));
  const tombstone=(from,session,key,op)=>{
    const entries=terminal.get(from)??new Map();
    entries.delete(session);
    entries.set(session,{key,op,at:clock()});
    while(entries.size>8)entries.delete(entries.keys().next().value);
    terminal.set(from,entries);
  };
  function ensureSpace(bytes){
    let held=reserved+[...packages.values()].reduce((sum,p)=>sum+p.blob.size,0);
    for(const [key,p] of packages){
      if(held+bytes<=MAX_HELD_BYTES)break;
      if([...outgoing.values()].some(s=>s.package===p))continue;
      packages.delete(key);
      held-=p.blob.size;
    }
    return held+bytes<=MAX_HELD_BYTES;
  }
  function stopIfQuiet(){
    if(!incoming.size&&!outgoing.size&&interval!==null){timers.clearInterval(interval);interval=null;}
  }
  function startTick(){
    if(interval===null)interval=timers.setInterval(tick,55);
  }
  function forgetReceive(s){
    if(incoming.get(s.from)===s)incoming.delete(s.from);
    if(s.reservation){reserved-=s.reservation;s.reservation=0;}
    s.parts=null;
    stopIfQuiet();
  }
  function finishIncoming(s,op,result){
    if(!alive(incoming,s))return false;
    forgetReceive(s);
    tombstone(s.from,s.session,s.meta.key,op);
    msg(s,op);
    if(op==="done"&&result)onReady(event(s,result));
    status(s,op==="done"?"available":op);
    return true;
  }
  function failIncoming(s,error){
    if(finishIncoming(s,"fail"))onError(event(s,{error}));
  }
  function finishOutgoing(s,state,error){
    if(!alive(outgoing,s))return;
    outgoing.delete(s.from);
    stopIfQuiet();
    status(s,state);
    if(error)onError(event(s,{error}));
  }
  function checkAllowed(s){
    try{return authorize(s.from,s.meta)===true;}catch{return false;}
  }
  async function register(blob,data){
    if(closed)throw Error("The room is closed.");
    if(!(blob instanceof Blob)||!integer(blob.size,1,MAX_GROUP_TRACK_BYTES))throw Error("Room song packages must be 32 MB or smaller.");
    const meta=descriptor({...data,size:blob.size,key:await hashBlob(blob)});
    if(closed)throw Error("The room is closed.");
    if(!meta)throw Error("Invalid song package information.");
    const previous=packages.get(meta.key);
    if(previous){
      if(!same(previous.meta,meta))throw Error("The package identity has changed.");
      packages.delete(meta.key);packages.set(meta.key,previous);
      return previous.meta;
    }
    if(!ensureSpace(blob.size))throw Error("Wait for the other song transfers to finish.");
    packages.set(meta.key,{blob,meta,track:null});
    return meta;
  }
  function offer(to,key){
    if(closed||!hasSeat(to)||outgoing.has(to)||typeof key!=="string")return false;
    const pkg=packages.get(key);
    if(!pkg)return false;
    const s={from:to,meta:pkg.meta,package:pkg,session:crypto.randomUUID(),phase:"offer",last:clock(),sentAt:-Infinity,
      ack:0,cursor:0,total:Math.ceil(pkg.meta.size/CHUNK),working:false};
    outgoing.set(to,s);
    startTick();
    status(s,"offered");
    sendOffer(s);
    return true;
  }
  function sendOffer(s){
    s.sentAt=clock();
    msg(s,"offer",{meta:s.meta});
  }
  function sendAck(s){
    msg(s,"ack",{next:s.next});
  }
  async function pump(s){
    if(!alive(outgoing,s)||s.working||s.phase!=="sending")return;
    s.working=true;
    try{
      while(alive(outgoing,s)&&s.cursor<s.total&&s.cursor<s.ack+WINDOW){
        const index=s.cursor;
        const bytes=new Uint8Array(await s.package.blob.slice(index*CHUNK,(index+1)*CHUNK).arrayBuffer());
        if(!alive(outgoing,s))return;
        if(!msg(s,"chunk",{index,data:chunkEncode(bytes)}))break;
        s.cursor=index+1;
      }
    }catch(error){
      msg(s,"cancel");
      finishOutgoing(s,"failed",error);
    }finally{s.working=false;}
  }
  function accept(s){
    if(!alive(incoming,s)||s.phase!=="offered")return false;
    if(!checkAllowed(s)){finishIncoming(s,"decline");return false;}
    if(!ensureSpace(s.meta.size)){failIncoming(s,Error("Wait for the other song downloads to finish."));return false;}
    s.reservation=s.meta.size;reserved+=s.reservation;
    s.parts=new Array(s.total);s.phase="receiving";s.last=clock();
    msg(s,"accept");
    status(s,"downloading",{received:0,total:s.meta.size});
    return true;
  }
  function decline(s){
    if(!alive(incoming,s)||s.phase!=="offered")return false;
    return finishIncoming(s,"decline");
  }
  async function evaluate(s){
    try{
      const cached=packages.get(s.meta.key);
      if(cached&&!same(cached.meta,s.meta))throw Error("The offered package details do not match its saved copy.");
      let track=cached?.track??null;
      if(!track)try{track=await resolveLocal(s.meta,s.from);}catch{}
      if(!alive(incoming,s))return;
      if(!checkAllowed(s)){finishIncoming(s,"decline");return;}
      if(track){finishIncoming(s,"done",{track,blob:cached?.blob??null,cached:true});return;}
      if(cached){
        track=await inspect(cached.blob,s.meta,s.from);
        if(!alive(incoming,s))return;
        if(!checkAllowed(s)){finishIncoming(s,"decline");return;}
        if(!track)throw Error("The saved package could not be opened.");
        cached.track=track;
        finishIncoming(s,"done",{track,blob:cached.blob,cached:true});
        return;
      }
      s.phase="offered";
      onOffer(event(s,{accept:()=>accept(s),decline:()=>decline(s)}));
    }catch(error){failIncoming(s,error);}
  }
  function receiveOffer(from,session,p){
    const meta=descriptor(p.meta), active=incoming.get(from);
    if(!meta||p.key!==meta.key)return false;
    if(active){
      if(active.session===session&&active.phase==="receiving"){
        msg(active,"accept");sendAck(active);
      }else if(active.session!==session){
        tombstone(from,session,meta.key,"decline");
        wire(from,session,meta.key,"decline");
      }
      return true;
    }
    const s={from,session,meta,phase:"checking",last:clock(),total:Math.ceil(meta.size/CHUNK),parts:null,next:0,reservation:0,
      received:0,notifyAt:-Infinity};
    if(!checkAllowed(s))return false;
    incoming.set(from,s);
    startTick();
    void evaluate(s);
    return true;
  }
  async function materialize(s){
    try{
      const blob=new Blob(s.parts,{type:"application/octet-stream"});
      s.parts=null;
      if(await hashBlob(blob)!==s.meta.key)throw Error("The downloaded song package did not match its checksum.");
      if(!alive(incoming,s))return;
      if(!checkAllowed(s)){finishIncoming(s,"decline");return;}
      const track=await inspect(blob,s.meta,s.from);
      if(!alive(incoming,s))return;
      if(!track)throw Error("The downloaded song package could not be opened.");
      if(!checkAllowed(s)){finishIncoming(s,"decline");return;}
      reserved-=s.reservation;s.reservation=0;
      if(packages.has(s.meta.key)||ensureSpace(blob.size))packages.set(s.meta.key,{blob,meta:s.meta,track});
      finishIncoming(s,"done",{track,blob,cached:false});
    }catch(error){failIncoming(s,error);}
  }
  function receiveChunk(s,p){
    if(s.phase==="verifying"){sendAck(s);return true;}
    if(s.phase!=="receiving"||!integer(p.index,0,s.total-1))return false;
    if(p.index<s.next||s.parts[p.index]){sendAck(s);return true;}
    if(p.index>=s.next+WINDOW){sendAck(s);return false;}
    const size=Math.min(CHUNK,s.meta.size-p.index*CHUNK), bytes=chunkDecode(p.data,size);
    if(!bytes){failIncoming(s,Error("The sender provided an invalid song data packet."));return false;}
    s.parts[p.index]=bytes;s.received+=size;s.last=clock();
    while(s.parts[s.next])s.next++;
    if(s.next%4===0||s.next===s.total)sendAck(s);
    if(s.last-s.notifyAt>=240||s.next===s.total){
      s.notifyAt=s.last;
      status(s,"downloading",{received:s.received,total:s.meta.size});
    }
    if(s.next===s.total){s.phase="verifying";void materialize(s);}
    return true;
  }
  function receive(from,p){
    if(closed||!hasSeat(from)||p?.protocol!==GROUP_TRACK_PROTOCOL||typeof p.session!=="string"||!SESSION.test(p.session)||typeof p.key!=="string"||!HASH.test(p.key))return false;
    const {session,op}=p;
    const old=terminal.get(from)?.get(session);
    if(old?.key===p.key&&clock()-old.at<WAIT&&["offer","chunk","check"].includes(op)){wire(from,session,p.key,old.op);return true;}
    const down=incoming.get(from), up=outgoing.get(from);
    if(op==="offer")return receiveOffer(from,session,p);
    if(down?.session===session&&down.meta.key===p.key){
      if(op==="chunk")return receiveChunk(down,p);
      if(op==="check"){if(down.phase==="receiving"||down.phase==="verifying")sendAck(down);return true;}
      if(op==="cancel")return finishIncoming(down,"cancelled");
    }
    if(up?.session!==session||up.meta.key!==p.key)return false;
    if(op==="accept"){
      if(up.phase==="offer"){up.phase="sending";up.last=clock();up.sentAt=up.last;status(up,"uploading",{received:0,total:up.meta.size});void pump(up);}
      return true;
    }
    if(op==="ack"&&up.phase==="sending"&&integer(p.next,0,Math.min(up.total,up.cursor+1))){
      if(p.next>up.ack){
        up.ack=p.next;up.cursor=Math.max(up.cursor,up.ack);up.last=clock();up.sentAt=up.last;
        status(up,"uploading",{received:Math.min(up.meta.size,up.ack*CHUNK),total:up.meta.size});
        void pump(up);
      }
      return true;
    }
    if(op==="done"){finishOutgoing(up,"complete");return true;}
    if(op==="decline"||op==="cancelled"){finishOutgoing(up,op==="decline"?"declined":"cancelled");return true;}
    if(op==="fail"){finishOutgoing(up,"failed",Error("The other player could not open the song package."));return true;}
    return false;
  }
  function tick(){
    const now=clock();
    for(const s of incoming.values()){
      if(!checkAllowed(s))finishIncoming(s,"decline");
      else if(now-s.last>(s.phase==="receiving"?STALL:WAIT))failIncoming(s,Error("The song download timed out."));
    }
    for(const s of outgoing.values()){
      const ttl=s.phase==="offer"||s.ack===s.total?WAIT:STALL;
      if(now-s.last>ttl){
        msg(s,"cancel");
        finishOutgoing(s,"failed",Error("The song upload timed out."));
        continue;
      }
      if(now-s.sentAt>=RETRY){
        if(s.phase==="offer")sendOffer(s);
        else if(!s.working){
          s.sentAt=now;
          if(s.ack===s.total)msg(s,"check");
          else s.cursor=s.ack;
        }
      }
      if(s.phase==="sending")void pump(s);
    }
    stopIfQuiet();
  }
  function cancelPeer(from){
    const down=incoming.get(from),up=outgoing.get(from);
    if(down)finishIncoming(down,"decline");
    if(up){msg(up,"cancel");finishOutgoing(up,"cancelled");}
  }
  function close(){
    if(closed)return;
    closed=true;
    if(interval!==null)timers.clearInterval(interval);
    interval=null;
    incoming.clear();outgoing.clear();packages.clear();terminal.clear();
    reserved=0;
  }
  return {register,offer,receive,cancelPeer,close};
}
