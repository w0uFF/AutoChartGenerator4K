import {createGroupTransport} from "../transport/group-transport.mjs";
import {createGroupMatch} from "../match/group-match.mjs";

const el=id=>document.getElementById(id);
const CONNECT_WAIT=12_000;
function endpointForPage(){
  const local=["localhost","127.0.0.1"].includes(location.hostname);
  const target=new URL(location.href).searchParams.get("group-room-server");
  if(!target) {
    if(local) return new URL("/v2/room",location.origin).href;
    if(location.protocol==="https:"&&(location.hostname==="beta.wuffbeat.org"||/^[a-z0-9][a-z0-9-]*\.trycloudflare\.com$/i.test(location.hostname)))
      return new URL("/v2/room",location.origin).href;
    return null;
  }
  try{
    const url=new URL(target), valid=(url.protocol==="https:" || local&&url.protocol==="http:"&&["localhost","127.0.0.1"].includes(url.hostname));
    return valid&&!url.username&&!url.password&&url.pathname==="/v2/room" ? url.href : null;
  }catch{return null;}
}

export function mountGroupBeta(bridge){
  const panel=el("groupBetaPanel"), endpoint=endpointForPage();
  if(!panel||!endpoint)return;
  const trigger=el("openGroupBeta"), form=el("groupBetaJoin"), create=el("groupBetaCreate"), join=el("groupBetaJoinButton"),
    code=el("groupBetaCode"), name=el("groupBetaName"), ready=el("groupBetaReady"), difficulty=el("groupBetaDifficulty"),
    choose=el("groupBetaTrack"), start=el("groupBetaStart"), link=el("groupBetaInvite"), leave=el("groupBetaLeave"), status=el("groupBetaStatus"),
    rosterList=el("groupBetaRoster"), waiting=el("groupBetaWaiting"), room=el("groupBetaRoom");
  trigger.hidden=false;
  if (document.body.hasAttribute("data-group-beta-only")) {
    panel.hidden=false;
    trigger.hidden=true;
  }
  let transport=null, coordinator=null, roster=[], seat=null, codeValue="", opening=false, epoch=0, syncTimer=null, lastView=null, localPick="", localRevision=null, latestProgress=new Map(), latestResults=null;
  const emit=(msg)=>status.textContent=msg;
  const number=new Intl.NumberFormat();
  const dogs=el("groupBetaShowDogs");
  const dogsKey="wuffbeat-group-show-dogs";
  try{dogs.checked=localStorage.getItem(dogsKey)!=="off";}catch{dogs.checked=true;}
  dogs.onchange=()=>{try{localStorage.setItem(dogsKey,dogs.checked?"on":"off");}catch{}};
  const levels=track=>["easy","normal","hard","expert"].filter(id=>track?.charts?.[id]?.notes?.length);
  function paint(view=lastView){
    lastView=view;
    if(!view||seat===null)return;
    const track=bridge.getTrack(view.track), rows=view.members??roster;
    const own=rows.find(p=>p.seat===seat);
    if(localRevision!==view.revision){localPick=own?.difficulty??"";localRevision=view.revision;}
    if(seat===0&&view.track)choose.value=view.track;
    const options=levels(track);
    const signature=JSON.stringify(options);
    if(difficulty.dataset.options!==signature){
      difficulty.replaceChildren(...options.map(id=>new Option(id[0].toUpperCase()+id.slice(1),id)));
      difficulty.dataset.options=signature;
    }
    const selected=[localPick,own?.difficulty,"normal",options[0]].find(p=>options.includes(p));
    if(selected)difficulty.value=selected;
    const isLobby=view.phase==="lobby";
    choose.disabled=!isLobby||seat!==0;
    start.hidden=seat!==0;
    start.disabled=!isLobby||rows.length<2||!rows.every(p=>p.connected&&p.ready);
    difficulty.disabled=!isLobby||!options.length||!own?.connected||Boolean(own?.ready);
    ready.disabled=!isLobby||!options.length||!own?.connected||opening;
    ready.textContent=own?.ready?"Cancel ready":"Ready up";
    waiting.textContent=view.phase==="syncing"?"Synchronizing players…":view.phase==="playing"?"Round in progress":!track?"The host chooses a built-in song.":"Each player chooses their difficulty and readies up.";
    rosterList.replaceChildren(...rows.map(p=>{
      const li=document.createElement("li"), label=document.createElement("strong"), badge=document.createElement("small");
      label.textContent=p.name+(p.seat===seat?" (you)":"");
      badge.textContent=!p.connected?"Connecting":p.ready?"Ready":"Not ready";
      badge.dataset.ready=String(Boolean(p.ready));
      li.append(label,badge);
      return li;
    }));
  }
  async function connect(kind){
    if(opening||transport)return;
    if(!bridge.canEnter()){emit("Leave your current room before joining the group test.");return;}
    const token=++epoch;
    const pick=name.value.trim()||bridge.nickname();
    opening=true;create.disabled=join.disabled=true;panel.closest("#multiplayerView")?.setAttribute("data-group-room-active","");emit("Connecting…");
    const connections=new Map();
    transport=createGroupTransport({endpoint,fetch:(url,opts)=>fetch(url,{...opts,credentials:new URL(url).origin===location.origin?"same-origin":"omit"}),iceServers:[{urls:"stun:stun.cloudflare.com:3478"}],
      onRoster(view){
        if(token!==epoch)return;
        codeValue=view.code;seat=view.seat;roster=view.peers;
        if(!coordinator){
          coordinator=createGroupMatch({seat,send:(to,data)=>transport?.send(to,data),getTrack:id=>bridge.getTrack(id),
            onState:paint,onError:emit,
            async onStart(round){
              latestProgress.clear();latestResults=null;
              try{
                await bridge.begin(round,{
                  showDogs:dogs.checked,
                  progress:snap=>coordinator?.reportProgress(snap),
                  result(value){bridge.waitForResults();coordinator?.reportResult(value);},
                  latest:()=>latestProgress,
                  leave:()=>void disconnect(),
                });
              }catch(e){emit(e.message);await disconnect();}
            },
            onProgress(from,p){latestProgress.set(from,p.stage);if(p.stage)bridge.update(from,p.stage);},
            onResults(rows){latestResults=rows;bridge.results(rows,seat,number);}
          });
          room.hidden=false;form.hidden=true;link.value=codeValue;
          choose.hidden=seat!==0;
          choose.replaceChildren(new Option("Choose a song",""),...bridge.listTracks().map(t=>new Option(t.title,t.id)));
          emit(seat===0?"Invite up to three friends with this code.":"Waiting for the host to choose a song.");
        }
        coordinator.roster(roster);
        for(const [remote,phase] of connections)coordinator.peerState(remote,phase);
      },
      onPeerState(remote,phase){
        if(token!==epoch)return;
        connections.set(remote,phase);coordinator?.peerState(remote,phase);
        if(phase==="open"){
          timersOff();
          emit("");
        }else if(phase==="failed")emit("Direct connection failed. Check your network and try another room.");
      },
      onData(remote,data){if(token===epoch)coordinator?.receive(remote,data);},
      onError(error){if(token===epoch)emit(error?.message??"The test room connection failed.")}
    });
    try{
      if(kind==="create")await transport.create(pick);
      else await transport.join(code.value.trim().toUpperCase(),pick);
      if(token!==epoch)return;
      if(seat!==0&&!transport.getOpenSeats().length)syncTimer=setTimeout(()=>emit("Still waiting for the direct connection. This test has no traffic relay."),CONNECT_WAIT);
    }catch(error){if(token===epoch){await disconnect();emit(error.message);}}
    finally{if(token===epoch){opening=false;create.disabled=join.disabled=false;paint();}}
  }
  function timersOff(){clearTimeout(syncTimer);syncTimer=null;}
  async function disconnect(){
    ++epoch;timersOff();
    const old=transport;
    transport=null;
    coordinator?.close();coordinator=null;
    localPick="";localRevision=null;seat=null;roster=[];lastView=null;opening=false;latestResults=null;
    bridge.abort();room.hidden=true;form.hidden=false;create.disabled=join.disabled=false;panel.closest("#multiplayerView")?.removeAttribute("data-group-room-active");
    try{await old?.close();}catch{}
  }
  trigger.onclick=()=>{ if(panel.hidden&&!bridge.canEnter())return; panel.hidden=!panel.hidden; if(!panel.hidden){name.value ||= bridge.nickname();name.focus();} };
  create.onclick=()=>void connect("create");
  form.onsubmit=e=>{e.preventDefault();void connect("join");};
  leave.onclick=()=>void disconnect();
  el("groupBetaCopy").onclick=async()=>{try{await navigator.clipboard.writeText(codeValue);emit("Room code copied.");}catch{link.focus();link.select();}};
  choose.onchange=()=>{if(choose.value)coordinator?.chooseTrack(choose.value);};
  difficulty.onchange=()=>{localPick=difficulty.value;coordinator?.setReady(localPick,false);};
  start.onclick=()=>{if(!coordinator?.startRound())emit("All connected players must be ready.");};
  ready.onclick=async()=>{
    if(!coordinator||opening)return;
    const view=lastView, own=view?.members?.find(p=>p.seat===seat), selected=difficulty.value, token=epoch;
    if(own?.ready){coordinator.setReady(selected,false);return;}
    if(!view?.track)return;
    opening=true;paint();
    try{
      await bridge.prepare(view.track,selected);
      if(token===epoch&&lastView?.revision===view.revision)coordinator.setReady(selected,true);
    }catch(error){if(token===epoch)emit(error.message);}
    finally{if(token===epoch){opening=false;paint();}}
  };
  window.addEventListener("pagehide",()=>void disconnect(),{once:true});
}
