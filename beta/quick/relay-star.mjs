import { ROOM_CAPACITY, isRoomPlace } from "../group/match/room-places.mjs?v=839";
const CODE=/^[A-HJ-NP-Z2-9]{6}$/;
const ID=/^[a-f0-9-]{36}$/;
const nameOf=value=>typeof value==="string"?value.trim().slice(0,24)||"Player":"Player";
const pause=(ms,signal)=>new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error("Room closed."));return;}
  const abort=()=>{clearTimeout(timer);reject(Error("Room closed."));};
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);
  signal.addEventListener("abort",abort,{once:true});
});

export function makeRelayStarFactory({signal, openRelay, makeDescription, pauseFor=pause, guestLimit=ROOM_CAPACITY-1, roomKind=null}){
  const capacity=1+(Number.isInteger(guestLimit)?Math.min(ROOM_CAPACITY-1,Math.max(1,guestLimit)):ROOM_CAPACITY-1);
  const kindFields=roomKind?{roomKind}:{};
  return ({lobbyVR=false,admission=()=>true,onRoster=()=>{},onPeerState=()=>{},onData=()=>{},onError=()=>{}}={})=>{
    const ctrl=new AbortController(), slots=new Map();
    const id=crypto.randomUUID();
    let seat=null,nickname="",nicknameReady=null,code="",revision=0,peers=[],closed=false;
    let hostOffer=null, guestInvites=null, refreshWork=null, repairTimer=null, guestUsesLegacyKind=false;
    const validInvites=value=>Array.isArray(value)&&value.length<ROOM_CAPACITY&&value.every(code=>CODE.test(code))&&new Set(value).size===value.length;
    const availableInvites=()=>[...slots.values()].filter(link=>!link.ready&&!link.removed&&!link.handshake).map(link=>link.code);
    const invites=()=>seat===0?availableInvites():guestInvites;
    const wave=() => onRoster({code,invites:invites(),seat,revision:++revision,peers:peers.map(p=>({...p}))});
    const liveLink=(link,role)=>!closed&&!link.removed&&slots.get(role==="host"?link.seat:0)===link;
    const control=(link,op,data={})=>sendAt(link,{quickGroup:1,op,...data});
    function sendAt(link,payload){
      if(link?.channel?.readyState!=="open")return false;
      try{
        const message=JSON.stringify(payload);
        const queueLimit=payload.op==="track-packet"||payload.op==="preview-packet"?128000:24000;
        if(message.length>8000||link.channel.bufferedAmount>queueLimit)return false;
        link.channel.send(message);
        return true;
      }catch{return false;}
    }
    function fanout(){
      for(const link of slots.values())if(link.ready)control(link,"roster",{peers,invites:availableInvites()});
      wave();
    }
    function dropHostLink(link,state){
      if(link.removed)return;
      const hadPeer=link.ready||link.handshake;
      link.removed=true;link.ready=false;
      peers=peers.filter(p=>p.seat!==link.seat);
      if(hadPeer)onPeerState(link.seat,state);
      fanout();scheduleRepair();
    }
    function addChannel(link,role){
      if(closed)return;
      const channel=openRelay({code:link.code,token:link.token,role});link.channel=channel;
      channel.addEventListener("open",()=>{
        if(role!=="guest")return;
        if(!nicknameReady){control(link,"hello",{id,name:nickname,...kindFields,lobbyVR});return;}
        onPeerState(0,"prepared");
        void nicknameReady.then(chosen=>{
          if(!closed&&chosen!==null)control(link,"hello",{id,name:nameOf(chosen),...kindFields,lobbyVR});
        });
      });
      channel.addEventListener("message",e=>{
        if(closed||link.removed||typeof e.data!=="string"||e.data.length>8000)return;
        let m;
        try{m=JSON.parse(e.data);}catch{return;}
        if(!m||typeof m!=="object")return;
        if(role==="guest"&&m.quickGroup===1&&m.op==="admission-denied"){
          link.removed=true;channel.close();
          onError(Error(m.reason==="update"?"Update WuffBeat to join this WuffbeatVR room.":"This room is full (WuffbeatVR supports two players)."));return;
        }
        if(role==="guest"&&m.quickGroup===1&&m.op==="room-closed"){onPeerState(0,"closed");return;}
        if(role==="host"&&m.quickGroup===1&&m.op==="leaving"&&link.ready){dropHostLink(link,"closed");return;}
        if(role==="host"&&m.quickGroup===1&&m.op==="hello"&&!link.ready&&ID.test(m.id)&&!peers.some(p=>p.id===m.id)){
          if(roomKind&&m.roomKind!==roomKind){
            dropHostLink(link,"failed");channel.close();return;
          }
          const denied=admission(peers,{lobbyVR:m.lobbyVR===true});
          if(denied!==true){
            control(link,"admission-denied",{reason:denied==="update"?"update":"full"});
            dropHostLink(link,"failed");
            setTimeout(()=>channel.close(),350);
            return;
          }
          link.ready=true;link.id=m.id;
          peers=[...peers,{seat:link.seat,id:m.id,name:nameOf(m.name),lobbyVR:m.lobbyVR===true}].sort((a,b)=>a.seat-b.seat);
          control(link,"welcome",{seat:link.seat,peers,invites:availableInvites(),...kindFields});
          fanout();onPeerState(link.seat,"open");
        }else if(role==="guest"&&m.quickGroup===1&&(m.op==="welcome"||m.op==="roster")){
          if(!Array.isArray(m.peers)||m.peers.length>ROOM_CAPACITY||!m.peers.every(p=>isRoomPlace(p?.seat)&&ID.test(p.id))||
            !m.peers.some(p=>p.seat===0)||new Set(m.peers.map(p=>p.seat)).size!==m.peers.length)return;
          if(m.op==="welcome"&&!link.ready&&isRoomPlace(m.seat)&&m.seat!==0&&m.peers.some(p=>p.id===id&&p.seat===m.seat)){
            if(roomKind&&(m.roomKind!==roomKind)&&!(guestUsesLegacyKind&&m.roomKind==null)){
              link.removed=true;channel.close();onError(Error("This invite is not for the same game mode."));return;
            }
            seat=m.seat;link.ready=true;peers=m.peers;if(validInvites(m.invites))guestInvites=m.invites;wave();onPeerState(0,"open");
          }else if(link.ready&&m.peers.some(p=>p.id===id&&p.seat===seat)){peers=m.peers;if(validInvites(m.invites))guestInvites=m.invites;wave();}
        }else if(link.ready&&m.protocol==="wuffbeat-group-1")onData(role==="host"?link.seat:0,m);
      });
      channel.addEventListener("close",()=>{
        if(closed||link.removed)return;
        if(role==="guest"){link.ready=false;onPeerState(0,"closed");onError(Error("The host connection closed."));}
        else dropHostLink(link,link.ready?"closed":"failed");
      },{once:true});
    }
    async function waitToPair(link,role){
      const params={code:link.code,token:link.token}, sig=ctrl.signal;
      const expiration=Date.now()+150000;
      let approved=false;
      while(liveLink(link,role)&&(role==="host"&&!link.handshake||Date.now()<expiration)){
        const status=await signal("status",params,sig);
        if(!liveLink(link,role))return;
        if(role==="host"&&!link.handshake&&(status.pending||status.answer||status.relay)){
          link.handshake=true;fanout();
        }
        if(role==="host"&&status.pending&&!approved){
          await signal("approve",params,sig);
          if(!liveLink(link,role))return;
          approved=true;
        }
        if(role==="guest"&&status.offer&&!link.answered){
          const answer=await makeDescription("answer",status.offer);
          if(!liveLink(link,role))return;
          await signal("answer",{...params,answer},sig);link.answered=true;
          try{await signal("relay",params,sig);}catch{}
        }
        if(role==="host"&&status.answer&&!status.relay){
          try{await signal("relay",params,sig);}catch{}
        }
        if(!liveLink(link,role))return;
        if(status.relay&&(role==="host"?Boolean(status.answer):link.answered)){
          addChannel(link,role);return;
        }
        await pauseFor(role==="guest"||approved?700:2000,sig);
      }
      if(liveLink(link,role))throw Error("This invitation timed out. Ask the host for the current invite.");
    }
    function watch(link,role){
      void waitToPair(link,role).catch(error=>{
        if(!liveLink(link,role))return;
        if(role==="guest")onError(error);
        else dropHostLink(link,"failed");
      });
    }
    function scheduleRepair(delay=1600){
      if(closed||seat!==0||!hostOffer||repairTimer!==null)return;
      repairTimer=setTimeout(()=>{
        repairTimer=null;
        if(!closed)void refreshInvites(false).catch(()=>scheduleRepair(6000));
      },delay);
    }
    async function closeLease(link){
      try{await signal("close",{code:link.code,token:link.token});}catch{}
    }
    function refreshInvites(force=false){
      if(closed||seat!==0||!hostOffer)return Promise.reject(Error("Only the room creator can renew the invite."));
      if(refreshWork)return refreshWork;
      refreshWork=(async()=>{
        let refreshed=0,lastError=null;
        for(let i=1;i<capacity&&!closed;i++){
          const previous=slots.get(i);
          if(previous&&!previous.removed){
            if(!force||previous.ready||previous.handshake||previous.channel)continue;
            try{
              const check=await signal("status",{code:previous.code,token:previous.token},ctrl.signal);
              if(check.pending||check.answer||check.relay)continue;
            }catch{}
            if(closed||slots.get(i)!==previous||previous.ready||previous.handshake||previous.channel)continue;
            previous.removed=true;
          }
          if(previous)await closeLease(previous);
          if(closed)break;
          try{
            const r=await signal("create",{offer:hostOffer},ctrl.signal);
            if(!CODE.test(r?.code)||typeof r.host!=="string")throw Error("The room service could not create an invite.");
            const next={seat:i,code:r.code,token:r.host};
            if(closed){void closeLease(next);break;}
            slots.set(i,next);watch(next,"host");refreshed++;
          }catch(error){lastError=error;if(!closed)scheduleRepair(6000);}
        }
        fanout();
        if(!availableInvites().length&&lastError)throw lastError;
        return {refreshed,available:availableInvites().length};
      })().finally(()=>{refreshWork=null;});
      return refreshWork;
    }
    return {
      async create(name){
        if(closed||seat!==null)throw Error("Close the current room first.");
        nickname=nameOf(name);seat=0;peers=[{seat,id,name:nickname,lobbyVR}];
        hostOffer=await makeDescription("offer");
        if(closed)throw Error("The room was closed.");
        await refreshInvites();
        if(!slots.size)throw Error("The room service could not create an invite.");
        code=availableInvites().join(" / ");
        fanout();
        return {seat,code};
      },
      async join(input,name,confirmNickname=null,{allowLegacyKind=false}={}){
        if(closed||seat!==null)throw Error("Close the current room first.");
        const invites=String(input??"").trim().toUpperCase().split(" / ");
        if(invites.length>=ROOM_CAPACITY||new Set(invites).size!==invites.length||!invites.every(value=>CODE.test(value)))throw Error("This invitation is invalid.");
        nickname=nameOf(name);nicknameReady=confirmNickname;guestUsesLegacyKind=allowLegacyKind&&invites.length>1;
        for(const invite of invites){
          let response;
          try{response=await signal("join",{code:invite},ctrl.signal);}
          catch(error){
            if(closed||invites.length===1||error?.name!=="Error"||error.message==="Cannot reach the room service.")throw error;
            continue;
          }
          if(typeof response.guest!=="string")throw Error("The room service did not return a seat.");
          code=invite;
          const link={seat:0,code:invite,token:response.guest};slots.set(0,link);watch(link,"guest");
          return {code:invite};
        }
        throw Error("This room is full or the invite has expired. Ask the host for a new link.");
      },
      refreshInvites,
      remove(remote){
        const link=slots.get(remote);
        if(closed||seat!==0||!link?.ready)return false;
        link.ready=false;link.removed=true;
        peers=peers.filter(p=>p.seat!==remote);
        fanout();
        setTimeout(()=>{
          link.channel?.close();
          if(!closed)scheduleRepair();
        },350);
        return true;
      },
      getOpenSeats(){return [...slots.values()].filter(l=>l.ready).map(l=>l.seat);},
      send(to,payload){const link=slots.get(to);return Boolean(link?.ready&&sendAt(link,payload));},
      async close(){
        if(closed)return;
        closed=true;ctrl.abort();clearTimeout(repairTimer);
        const active=[...slots.values()].filter(link=>link.ready&&control(link,seat===0?"room-closed":"leaving"));
        // Allow queued encryption and WebSocket frames to leave before closing the relay.
        if(active.length)for(let step=0;step<12&&active.some(link=>link.channel.bufferedAmount>0);step++){
          await new Promise(resolve=>setTimeout(resolve,15));
        }
        for(const link of slots.values())link.channel?.close();
        if(seat===0)await Promise.allSettled([...slots.values()].map(l=>signal("close",{code:l.code,token:l.token})));
      }
    };
  };
}
