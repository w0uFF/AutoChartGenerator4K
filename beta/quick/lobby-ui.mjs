import {createGroupMatch} from "../group/match/group-match.mjs?v=765";

const el=id=>document.getElementById(id);
const CONNECT_WAIT=12_000;
export function mountGroupBeta(bridge){
  const panel=el("groupBetaPanel");
  if(!panel||!bridge.createTransport)return;
  const form=el("groupBetaJoin"), create=el("roomCreate"), format=el("roomCreateFormat"), join=el("groupBetaJoinButton"),
    name=el("groupBetaName"), ready=el("groupBetaReady"), difficulty=el("groupBetaDifficulty"),
    choose=el("groupBetaTrack"), start=el("groupBetaStart"), link=el("groupBetaInvite"), leave=el("groupBetaLeave"), status=el("groupBetaStatus"),
    rosterList=el("groupBetaRoster"), waiting=el("groupBetaWaiting"), room=el("groupBetaRoom"), inviteRow=el("groupBetaInviteRow"),
    trackField=el("groupTrackField"), title=el("groupTrackName"), multiplayer=panel.closest("#multiplayerView");
  const originalCreate=create.onclick;
  const shared=new URLSearchParams(location.hash.slice(1)).get("group")??"";
  const sharedCodes=/^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,2}$/.test(shared)?shared.split(".").join(" / "):"";
  if(sharedCodes){
    multiplayer.setAttribute("data-group-room-active","");
    panel.hidden=false;
    form.hidden=false;
    name.value=bridge.nickname();
  }
  let transport=null, coordinator=null, roster=[], seat=null, codeValue="", opening=false, epoch=0, syncTimer=null, lastView=null, localPick="", localRevision=null, latestProgress=new Map(), latestResults=null, rosterPaint="", openPlayer=null;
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
    choose.value=view.track??"";
    title.textContent=track?.title??"Nothing selected yet";
    const options=levels(track);
    const signature=JSON.stringify(options);
    if(difficulty.dataset.options!==signature){
      difficulty.replaceChildren(...options.map(id=>new Option(id[0].toUpperCase()+id.slice(1),id)));
      difficulty.dataset.options=signature;
    }
    const selected=[localPick,own?.difficulty,"normal",options[0]].find(p=>options.includes(p));
    if(selected)difficulty.value=selected;
    const isLobby=view.phase==="lobby";
    const isHost=(view.hostSeat??0)===seat;
    trackField.hidden=!own?.canPickSong;
    choose.disabled=!isLobby||!own?.canPickSong;
    start.hidden=!isHost;
    start.disabled=!isLobby||rows.length<2||!rows.every(p=>p.connected&&p.ready);
    difficulty.disabled=!isLobby||!options.length||!own?.connected||Boolean(own?.ready);
    ready.disabled=!isLobby||!options.length||!own?.connected||opening;
    ready.textContent=own?.ready?"Cancel ready":"Ready up";
    waiting.textContent=view.phase==="syncing"?"Synchronizing players…":view.phase==="playing"?"Round in progress":!track?"The host chooses a built-in song.":"Each player chooses their difficulty and readies up.";
    const rosterKey=JSON.stringify([view.hostSeat,isLobby,rows.map(({seat,id,name,connected,ready,canPickSong})=>[seat,id,name,connected,ready,canPickSong])]);
    if(rosterKey===rosterPaint)return;
    const reopen=openPlayer?.dataset.playerId;
    const focusedMenu=openPlayer?.contains(document.activeElement);
    rosterPaint=rosterKey;openPlayer=null;
    rosterList.replaceChildren(...rows.map(p=>{
      const li=document.createElement("li"), label=document.createElement("strong"), badge=document.createElement("small");
      label.textContent=p.name+(p.seat===seat?" (you)":"");
      badge.textContent=!p.connected?"Connecting":p.ready?"Ready":"Not ready";
      badge.dataset.playerReady="";
      badge.dataset.state=!p.connected?"connecting":p.ready?"ready":"not-ready";
      const host=(view.hostSeat??0)===p.seat;
      label.title=p.name;
      if(host){
        const tag=document.createElement("span");
        tag.className="group-host-tag";tag.textContent="Host";
        label.append(" ",tag);
      }
      li.append(label,badge);
      if(isHost&&isLobby&&p.connected&&p.seat!==seat){
        const detail=document.createElement("details"), summary=document.createElement("summary"), menu=document.createElement("div");
        detail.className="group-player-actions";detail.dataset.playerId=p.id;
        summary.textContent="⋯";summary.setAttribute("aria-label","Manage "+p.name);summary.title="Manage "+p.name;
        menu.className="group-player-menu";
        const add=(action,text)=>{
          const button=document.createElement("button");
          button.type="button";button.textContent=text;button.dataset.action=action;
          button.onclick=()=>{
            detail.open=false;summary.focus();
            if(action==="kick"&&!window.confirm("Remove "+p.name+" from the room?"))return;
            if(action==="transfer"&&!window.confirm("Transfer host controls to "+p.name+"? The room creator must stay connected."))return;
            if(!coordinator?.manage(action,p.seat))emit("That change is no longer available.");
          };
          menu.append(button);
        };
        add("transfer","Transfer host");
        add(p.canPickSong?"revoke":"grant",p.canPickSong?"Revoke song access":"Allow song selection");
        if(p.seat!==0)add("kick","Kick from lobby");
        detail.append(summary,menu);li.append(detail);
        detail.addEventListener("toggle",()=>{
          if(detail.open){if(openPlayer&&openPlayer!==detail)openPlayer.open=false;openPlayer=detail;}
          else if(openPlayer===detail)openPlayer=null;
        });
        if(reopen===p.id){detail.open=true;openPlayer=detail;}
      }
      return li;
    }));
    if(focusedMenu)openPlayer?.querySelector("summary")?.focus();
  }
  document.addEventListener("click",event=>{if(openPlayer&&!openPlayer.contains(event.target))openPlayer.open=false;});
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&openPlayer){event.preventDefault();openPlayer.querySelector("summary").focus();openPlayer.open=false;}
  });
  async function connect(kind){
    if(opening||transport)return;
    if(!bridge.canEnter()){
      const message="Leave your current room before joining a Free-for-All room.";
      if(!panel.hidden)emit(message);else el("roomStatus").textContent=message;
      return;
    }
    const token=++epoch;
    const pick=name.value.trim()||bridge.nickname();
    opening=true;create.disabled=join.disabled=true;
    multiplayer.setAttribute("data-group-room-active","");
    panel.hidden=false;
    form.hidden=kind==="create";
    emit("Connecting…");
    const connections=new Map();
    transport=bridge.createTransport({
      onRoster(view){
        if(token!==epoch)return;
        codeValue=view.code;seat=view.seat;roster=view.peers;
        if(!coordinator){
          coordinator=createGroupMatch({seat,send:(to,data)=>transport?.send(to,data),getTrack:id=>bridge.getTrack(id),
            onState:paint,onError:emit,
            onKick:remote=>transport?.remove(remote),
            onRemoved:()=>{void disconnect().then(()=>{el("roomStatus").textContent="The host removed you from the room.";});},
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
          room.hidden=false;form.hidden=true;inviteRow.hidden=seat!==0;
          if(seat===0){
            const url=new URL(location.pathname,location.origin);
            url.hash=new URLSearchParams({group:codeValue.split(" / ").join(".")}).toString();
            link.value=url.href;
          }
          trackField.hidden=seat!==0;
          choose.replaceChildren(new Option("Choose a song",""),...bridge.listTracks().map(t=>new Option(t.title,t.id)));
          emit(seat===0?"Copy the invite link and send it to everyone you want to play with.":"Waiting for the host to choose a song.");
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
        }else if(phase==="failed")emit("A relay connection failed. Try a fresh invite link.");
      },
      onData(remote,data){if(token===epoch)coordinator?.receive(remote,data);},
      onError(error){if(token===epoch)emit(error?.message??"The test room connection failed.")}
    });
    try{
      if(kind==="create")await transport.create(pick);
      else await transport.join(sharedCodes,pick);
      if(token!==epoch)return;
      if(seat!==0&&!transport.getOpenSeats().length)syncTimer=setTimeout(()=>emit("Still connecting to the host. Check that they left their test tab open."),CONNECT_WAIT);
    }catch(error){if(token===epoch){
      await disconnect(kind==="join");
      if(kind==="join"){multiplayer.setAttribute("data-group-room-active","");panel.hidden=form.hidden=false;emit(error.message);}
      else el("roomStatus").textContent=error.message;
    }}
    finally{if(token===epoch){opening=false;create.disabled=join.disabled=false;paint();}}
  }
  function timersOff(){clearTimeout(syncTimer);syncTimer=null;}
  async function disconnect(keepInvite=false){
    ++epoch;timersOff();
    const old=transport;
    transport=null;
    coordinator?.close();coordinator=null;
    localPick="";localRevision=null;rosterPaint="";openPlayer=null;seat=null;roster=[];lastView=null;opening=false;latestResults=null;
    bridge.abort();room.hidden=true;form.hidden=true;panel.hidden=true;
    create.disabled=join.disabled=false;multiplayer.removeAttribute("data-group-room-active");
    const url=new URL(location.href);
    if(!keepInvite&&new URLSearchParams(url.hash.slice(1)).has("group")){
      url.hash="";
      history.replaceState(history.state,"",url);
    }
    try{await old?.close();}catch{}
  }
  create.onclick=event=>format.value==="group"?void connect("create"):originalCreate?.call(create,event);
  el("groupLobbyCancel").onclick=()=>void disconnect();
  const back=el("roomJoin");
  back.addEventListener("click",()=>{if(!panel.hidden)void disconnect();}, {capture:true});
  form.onsubmit=e=>{e.preventDefault();void connect("join");};
  leave.onclick=()=>void disconnect();
  el("groupBetaCopy").onclick=async()=>{try{await navigator.clipboard.writeText(link.value);emit("Invite link copied.");}catch{link.focus();link.select();}};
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
