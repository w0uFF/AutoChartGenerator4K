const CODE_LIMIT=48*1024;
const WAIT_ICE_MS=9000;
const SNAPSHOT_AFTER_MS=2400;
const HOST_ONLY_RELAY_GRACE_MS=2950;
const EMPTY_RELAY_AFTER_MS=4500;
const candidateLine=/^a=candidate:\S+[ \t]+1[ \t]+(?:udp|tcp)[ \t]+\d+[ \t]+(\S+)[ \t]+(\d+)[ \t]+typ[ \t]+(host|srflx|prflx|relay)(?=\s|$)/gmi;
function localCandidateTypes(description){
 const sdp=description?.sdp;
 if(typeof sdp!=='string')return [];
 return Array.from(sdp.matchAll(candidateLine))
  .filter(([,address,port])=>!['0.0.0.0','::'].includes(address)&&Number(port)>0&&Number(port)<=65535)
  .map(([,address,port,type])=>type.toLowerCase());
}
export const hasLocalCandidates=description=>localCandidateTypes(description).length>0;
export const makeRoomIceConfig=internetDiscovery=>({iceServers:internetDiscovery===true?[{urls:'stun:stun.cloudflare.com:3478'}]:[]});

export function decodeRoomCode(code,type){
 if(typeof code!=='string'||code.length>CODE_LIMIT)throw Error('This room code is too large.');
 let value;
 try{value=JSON.parse(code);}catch{throw Error('Paste a complete room code.');}
 if(value?.v!==1||value.type!==type||typeof value.sdp!=='string'||!value.sdp.startsWith('v=0')||value.sdp.match(/^m=/gm)?.length!==1||!/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(value.sdp))throw Error(`Paste a valid ${type==='offer'?'host invite':'guest answer'}.`);
 return {type,sdp:value.sdp};
}
function readyIce(pc,{internetDiscovery,allowRelayFallback,signal}){
 if(signal.aborted)return Promise.reject(Error('Room closed.'));
 if(pc.iceGatheringState==='complete')return Promise.resolve();
 return new Promise((resolve,reject)=>{
  let soft,mature,emptyRelay,timeout,softElapsed=false,matureElapsed=false,settled=false;
  const finish=error=>{
   if(settled)return;
   settled=true;
   clearTimeout(soft);clearTimeout(mature);clearTimeout(emptyRelay);clearTimeout(timeout);
   pc.removeEventListener('icegatheringstatechange',check);
   pc.removeEventListener('icecandidate',check);
   signal.removeEventListener('abort',cancel);
   if(error)reject(error);else resolve();
  };
  const cancel=()=>finish(Error('Room closed.'));
  const check=()=>{
   if(pc.iceGatheringState==='complete'){finish();return;}
   if(!softElapsed)return;
   const types=localCandidateTypes(pc.localDescription);
   if(!types.length)return;
   // Non-trickle invites omit candidates added after serialization. If STUN is
   // enabled, prefer an Internet-capable candidate over a host-only snapshot.
   if(!internetDiscovery||types.some(type=>type!=='host')||(allowRelayFallback&&matureElapsed))finish();
  };
  pc.addEventListener('icegatheringstatechange',check);
  pc.addEventListener('icecandidate',check);
  signal.addEventListener('abort',cancel,{once:true});
  soft=setTimeout(()=>{softElapsed=true;check();},SNAPSHOT_AFTER_MS);
  if(internetDiscovery&&allowRelayFallback)mature=setTimeout(()=>{matureElapsed=true;check();},HOST_ONLY_RELAY_GRACE_MS);
  if(allowRelayFallback)emptyRelay=setTimeout(()=>{
   if(!hasLocalCandidates(pc.localDescription))finish();else check();
  },EMPTY_RELAY_AFTER_MS);
  timeout=setTimeout(()=>{
   if(hasLocalCandidates(pc.localDescription))finish();
   else finish(Error('Could not prepare a direct connection. Check your internet connection and try a new room.'));
  },WAIT_ICE_MS);
  check();
 });
}
export function createRoomPeer({internetDiscovery=false,allowRelayFallback=false,onChannel=()=>{},onState=()=>{},PeerConnection=globalThis.RTCPeerConnection}={}){
 if(typeof PeerConnection!=='function')throw Error('This browser does not support peer-to-peer rooms.');
 const pc=new PeerConnection(makeRoomIceConfig(internetDiscovery));
 const localIce=new AbortController();
 let channel=null,closed=false,pendingAnswer=null;
 function attach(next){
  if(closed||channel||next.label!=='wuffbeat-room-v1'||!next.ordered||next.maxPacketLifeTime!==null||next.maxRetransmits!==null){next.close();return;}
  channel=next;channel.binaryType='arraybuffer';
  onChannel(channel);
 }
 pc.addEventListener('datachannel',event=>attach(event.channel));
 pc.addEventListener('connectionstatechange',()=>onState(pc.connectionState));
 async function local(description){
  await pc.setLocalDescription(description);try{await readyIce(pc,{internetDiscovery,allowRelayFallback,signal:localIce.signal});}catch(error){if(!allowRelayFallback)throw error;}
  if(closed)throw Error('Room closed.');
  const {type,sdp}=pc.localDescription;
  if(!allowRelayFallback&&!hasLocalCandidates({sdp}))throw Error('This browser could not find a direct connection. Try another network or browser.');
  const code=JSON.stringify({v:1,type,sdp});
  if(code.length>CODE_LIMIT)throw Error('The local room code exceeded the supported size.');
  return code;
 }
 return {
  async host(){
   attach(pc.createDataChannel('wuffbeat-room-v1',{ordered:true}));
   return local(await pc.createOffer());
  },
  async join(invite){
   await pc.setRemoteDescription(decodeRoomCode(invite,'offer'));
   return local(await pc.createAnswer());
  },
  async accept(answer) {
      const description = decodeRoomCode(answer, "answer");
      if (closed) throw Error("This room is closed. Create a new invite.");
      if (pendingAnswer?.sdp === description.sdp) return pendingAnswer.task;
      if (pendingAnswer || pc.signalingState !== "have-local-offer") throw Error("This invite already has an answer. Create a new invite for another attempt.");
      const task = Promise.resolve().then(() => pc.setRemoteDescription(description));
      pendingAnswer = { sdp: description.sdp, task };
      try { await task; }
      catch (error) { pendingAnswer = null; throw error; }
    },
  close(){if(closed)return;closed=true;localIce.abort();channel?.close();pc.close();}
 };
}
