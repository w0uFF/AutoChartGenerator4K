const packetKind = "kibble-run-test";
const bus = "wuffbeat-lobby-vr";
const vr = "kibble-run";

export function mountLobbyVR({section, modeButton, coordinator, send, seat, discordPlayback}){
  let view, frame, key, ready = false;
  const origin = location.origin;
  const slots = [...section.querySelectorAll(".vr-room-slots li")];
  const title = section.querySelector("#groupVRPlayersTitle");
  const own = () => seat();
  const sendFrame = (type,payload={}) => frame?.contentWindow?.postMessage({bus,type,...payload},origin);
  const player = id => view?.members.find(row=>row.connected&&!row.bot&&row.seat===id);
  function close(){
    if(frame)discordPlayback?.(null);
    frame?.remove();frame=null;key=null;ready=false;
    section.hidden=true;view=null;
  }
  function paint(next){
    if(next?.gameMode!==vr){close();return;}
    view=next;
    section.hidden=false;
    const host=view.hostSeat===own();
    const nextKey=String(view.hostSeat);
    if(frame&&nextKey!==key){discordPlayback?.(null);frame.remove();frame=null;ready=false;}
    if(!frame){
      key=nextKey;
      frame=document.createElement("iframe");
      frame.title="WuffbeatVR multiplayer";
      frame.allow="xr-spatial-tracking; fullscreen; autoplay";
      frame.allowFullscreen=true;
      frame.src=new URL("../../vr-a/?embed=multiplayer&groupLobby="+(host?"host":"guest"),import.meta.url);
      section.append(frame);
    }
    const hostPlayer=player(view.hostSeat);
    const guestPlayer=view.members.find(row=>row.connected&&!row.bot&&row.seat!==view.hostSeat);
    const count=Number(Boolean(hostPlayer))+Number(Boolean(guestPlayer));
    const label="Players ("+count+"/2)";
    if(title.textContent!==label)title.textContent=label;
    [hostPlayer,guestPlayer].forEach((row,index)=>{
      const slot=slots[index];
      const name=slot.querySelector("[data-vr-player-name]");
      const status=slot.querySelector("[data-vr-player-status]");
      const displayName=row?row.name+(row.seat===own()?" (you)":""):"Player "+(index+1);
      const detail=row?(index===0?"Host · ":"")+(view.vrPresent?.includes(row.seat)?"In VR":"In lobby"):"Open slot";
      if(name.textContent!==displayName)name.textContent=displayName;
      if(status.textContent!==detail)status.textContent=detail;
      slot.toggleAttribute("data-occupied",Boolean(row));
    });
    if(ready)sendFrame("state",{connected:Boolean(player(own())),peers:count===2});
  }
  function deliver(sender,message){
    if(message.mode!==packetKind||!player(sender)||sender===own())return;
    if(sender!==view.hostSeat&&own()!==view.hostSeat)return;
    sendFrame("packet",{message});
  }
  function receive(remote,data){
    if(data.op!=="group-vr-packet")return false;
    if(view?.gameMode!==vr||!player(remote)||data.message?.mode!==packetKind||
       data.message.protocol!=="wuffbeat-group-1")return true;
    if(own()===0){
      const guest=view.members.find(row=>row.connected&&!row.bot&&row.seat!==view.hostSeat)?.seat;
      const to=remote===view.hostSeat?guest:remote===guest?view.hostSeat:null;
      if(to===0)deliver(remote,data.message);
      else if(Number.isInteger(to))send(to,{...data,sender:remote});
    }else if(remote===0)deliver(data.sender,data.message);
    return true;
  }
  window.addEventListener("message",event=>{
    if(!frame||event.source!==frame.contentWindow||event.origin!==origin)return;
    if(event.data?.type==="wuffbeat-vr-discord-presence"&&typeof event.data.active==="boolean"){
      discordPlayback?.(event.data);return;
    }
    if(event.data?.type==="wuffbeat-kibble-size"&&Number.isSafeInteger(event.data.height)){
      frame.style.height=Math.max(300,Math.min(2800,event.data.height))+"px";
      return;
    }
    if(event.data?.bus!==bus)return;
    const {type,message,active}=event.data;
    if(type==="ready"){ready=true;paint(view);return;}
    if(type==="presence"&&typeof active==="boolean"){coordinator()?.setVRPresence(active);return;}
    if(type!=="packet"||message?.mode!==packetKind||message.protocol!=="wuffbeat-group-1")return;
    const target=own()===view.hostSeat?view.members.find(row=>row.connected&&!row.bot&&row.seat!==own())?.seat:view.hostSeat;
    if(!Number.isInteger(target))return;
    send(own()===0?target:0,{protocol:"wuffbeat-group-1",op:"group-vr-packet",message,sender:own()});
  });
  modeButton.onclick=()=>coordinator()?.changeGameMode(vr);
  return {close,paint,receive};
}

export function mountGroupVRFrame({role,prepare,launch,onState}){
  if(window.parent===window||!["host","guest"].includes(role))return null;
  let connected=false,peers=false,present=false;
  const origin=location.origin;
  const post=(type,payload={})=>window.parent.postMessage({bus,type,...payload},origin);
  return import("../../vr-a/room-start.mjs").then(({attachRoomStart})=>{
    const room=attachRoomStart({role,prepare,launch,state:onState,
      send:(_seat,message)=>post("packet",{message}),seats:()=>peers?[role==="host"?1:0]:[]});
    window.addEventListener("message",event=>{
      if(event.origin!==origin||event.source!==window.parent||event.data?.bus!==bus)return;
      if(event.data.type==="state"){
        if(peers&&!event.data.peers)room.peerLeft(role==="host"?1:0);
        const nextConnected=event.data.connected===true,nextPeers=event.data.peers===true;
        if(connected===nextConnected&&peers===nextPeers)return;
        connected=nextConnected;peers=nextPeers;
        if(peers&&present)room.setPresent(true);
        onState(role==="host"?(peers?"Enter VR to start a track.":"Invite one player from the lobby."):"Enter VR to play with the host.");
      }
      if(event.data.type==="packet")room.receive(role==="host"?1:0,event.data.message);
    });
    queueMicrotask(()=>post("ready"));
    return {role,get connected(){return connected;},start:room.start,setVR(active){present=Boolean(active);room.setPresent(present);},markSession(active){post("presence",{active});}};
  });
}
