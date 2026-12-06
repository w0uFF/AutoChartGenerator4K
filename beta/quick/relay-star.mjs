const CODE=/^[A-HJ-NP-Z2-9]{6}$/;
const ID=/^[a-f0-9-]{36}$/;
const nameOf=value=>typeof value==="string"?value.trim().slice(0,24)||"Player":"Player";
const pause=(ms,signal)=>new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error("Room closed."));return;}
  const abort=()=>{clearTimeout(timer);reject(Error("Room closed."));};
  const timer=setTimeout(()=>{signal.removeEventListener("abort",abort);resolve();},ms);
  signal.addEventListener("abort",abort,{once:true});
});

export function makeRelayStarFactory({signal, openRelay, makeDescription, pauseFor=pause}){
  return ({onRoster=()=>{},onPeerState=()=>{},onData=()=>{},onError=()=>{}}={})=>{
    const ctrl=new AbortController(), slots=new Map();
    const id=crypto.randomUUID();
    let seat=null,nickname="",nicknameReady=null,code="",revision=0,peers=[],closed=false;
    const wave=() => onRoster({code,seat,revision:++revision,peers:peers.map(p=>({...p}))});
    const control=(link,op,data={})=>sendAt(link,{quickGroup:1,op,...data});
    function sendAt(link,payload){
      if(link?.channel?.readyState!=="open")return false;
      try{
        const message=JSON.stringify(payload);
        const queueLimit=payload.op==="track-packet"?128000:24000;
        if(message.length>8000||link.channel.bufferedAmount>queueLimit)return false;
        link.channel.send(message);
        return true;
      }catch{return false;}
    }
    function fanout(){
      for(const link of slots.values())if(link.ready)control(link,"roster",{peers});
      wave();
    }
    function dropHostLink(link,state){
      if(link.removed)return;
      link.removed=true;link.ready=false;
      peers=peers.filter(p=>p.seat!==link.seat);
      onPeerState(link.seat,state);fanout();
    }
    function addChannel(link,role){
      if(closed)return;
      const channel=openRelay({code:link.code,token:link.token,role});link.channel=channel;
      channel.addEventListener("open",()=>{
        if(role!=="guest")return;
        if(!nicknameReady){control(link,"hello",{id,name:nickname});return;}
        onPeerState(0,"prepared");
        void nicknameReady.then(chosen=>{
          if(!closed&&chosen!==null)control(link,"hello",{id,name:nameOf(chosen)});
        });
      });
      channel.addEventListener("message",e=>{
        if(closed||link.removed||typeof e.data!=="string"||e.data.length>8000)return;
        let m;
        try{m=JSON.parse(e.data);}catch{return;}
        if(!m||typeof m!=="object")return;
        if(role==="guest"&&m.quickGroup===1&&m.op==="room-closed"){onPeerState(0,"closed");return;}
        if(role==="host"&&m.quickGroup===1&&m.op==="leaving"&&link.ready){dropHostLink(link,"closed");return;}
        if(role==="host"&&m.quickGroup===1&&m.op==="hello"&&!link.ready&&ID.test(m.id)&&!peers.some(p=>p.id===m.id)){
          link.ready=true;link.id=m.id;
          peers=[...peers,{seat:link.seat,id:m.id,name:nameOf(m.name)}].sort((a,b)=>a.seat-b.seat);
          control(link,"welcome",{seat:link.seat,peers});
          fanout();onPeerState(link.seat,"open");
        }else if(role==="guest"&&m.quickGroup===1&&(m.op==="welcome"||m.op==="roster")){
          if(!Array.isArray(m.peers)||m.peers.length>4||!m.peers.every(p=>Number.isInteger(p?.seat)&&p.seat>=0&&p.seat<=3&&ID.test(p.id))||
            !m.peers.some(p=>p.seat===0)||new Set(m.peers.map(p=>p.seat)).size!==m.peers.length)return;
          if(m.op==="welcome"&&!link.ready&&[1,2,3].includes(m.seat)&&m.peers.some(p=>p.id===id&&p.seat===m.seat)){
            seat=m.seat;link.ready=true;peers=m.peers;wave();onPeerState(0,"open");
          }else if(link.ready&&m.peers.some(p=>p.id===id&&p.seat===seat)){peers=m.peers;wave();}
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
      while(!closed&&Date.now()<expiration){
        const status=await signal("status",params,sig);
        if(closed)return;
        if(role==="host"&&status.pending&&!approved){await signal("approve",params,sig);approved=true;}
        if(role==="guest"&&status.offer&&!link.answered){
          const answer=await makeDescription("answer",status.offer);
          await signal("answer",{...params,answer},sig);link.answered=true;
          try{await signal("relay",params,sig);}catch{/* Host may be opening the relay at the same time. */}
        }
        if(role==="host"&&status.answer&&!status.relay){
          try{await signal("relay",params,sig);}catch{/* See the guest acknowledgement on the next poll. */}
        }
        if(status.relay&&(role==="host"?Boolean(status.answer):link.answered)){
          addChannel(link,role);return;
        }
        await pauseFor(role==="guest"||approved?700:2000,sig);
      }
      if(!closed)throw Error("This invitation timed out. Create a fresh room.");
    }
    function watch(link,role){void waitToPair(link,role).catch(error=>{if(!closed)onError(error);});}
    return {
      async create(name){
        if(closed||seat!==null)throw Error("Close the current room first.");
        nickname=nameOf(name);seat=0;peers=[{seat,id,name:nickname}];
        const offer=await makeDescription("offer");
        let lastError=null;
        for(let i=1;i<=3;i++){
          try{
            const r=await signal("create",{offer},ctrl.signal);
            if(!CODE.test(r?.code)||typeof r.host!=="string")throw Error("The room service could not create an invite.");
            slots.set(i,{seat:i,code:r.code,token:r.host});
          }catch(error){lastError=error;break;}
        }
        if(!slots.size)throw lastError;
        code=[...slots.values()].map(l=>l.code).join(" / ");
        wave();
        for(const link of slots.values())watch(link,"host");
        return {seat,code};
      },
      async join(input,name,confirmNickname=null){
        if(closed||seat!==null)throw Error("Close the current room first.");
        const invites=String(input??"").trim().toUpperCase().split(" / ");
        if(invites.length>3||new Set(invites).size!==invites.length||!invites.every(value=>CODE.test(value)))throw Error("This invitation is invalid.");
        nickname=nameOf(name);nicknameReady=confirmNickname;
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
      remove(remote){
        const link=slots.get(remote);
        if(closed||seat!==0||!link?.ready)return false;
        link.ready=false;link.removed=true;
        peers=peers.filter(p=>p.seat!==remote);
        fanout();
        setTimeout(()=>{
          link.channel?.close();
          if(!closed)void signal("close",{code:link.code,token:link.token}).catch(()=>{});
        },350);
        return true;
      },
      getOpenSeats(){return [...slots.values()].filter(l=>l.ready).map(l=>l.seat);},
      send(to,payload){const link=slots.get(to);return Boolean(link?.ready&&sendAt(link,payload));},
      async close(){
        if(closed)return;
        closed=true;ctrl.abort();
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
