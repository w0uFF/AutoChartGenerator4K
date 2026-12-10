import {multiplayerNickname,rememberMultiplayerNickname} from "../runtime/multiplayer-nickname.mjs";
import {makeRelayStarFactory} from '../beta/quick/relay-star.mjs?v=985-vr';
import {createEncryptedRoomRelay,makeRoomSignal,decodeRoomCode} from './room-relay.mjs';
import {attachRoomStart} from './room-start.mjs';
import {parseRoomFragment,parseRoomInvite,shortRoomLink} from './room-invite.mjs';

const endpoint='https://wuffbeat-private-rooms.felix2boulenger.workers.dev/v1/room';
const createTransport=makeRelayStarFactory({
 guestLimit:1,roomKind:'kibble-run-1v1',
 signal:makeRoomSignal(endpoint),openRelay:link=>createEncryptedRoomRelay(endpoint,link),
 async makeDescription(type,remote){
  const peer=new RTCPeerConnection({iceServers:[]});
  try{
   if(type==='offer')peer.createDataChannel('wuffbeat-room-v1',{ordered:true});
   else await peer.setRemoteDescription(decodeRoomCode(remote,'offer'));
   const desc=await (type==='offer'?peer.createOffer():peer.createAnswer());
   return JSON.stringify({v:1,type:desc.type,sdp:desc.sdp});
  }finally{peer.close();}
 }
});

export function mountVRRoom({prepare,launch,onState,onLeave}){
 const el=id=>document.getElementById(id);
 const name=el('vr-room-name'), hostButton=el('vr-room-host');
 name.value=multiplayerNickname();
 const joinButton=el('vr-room-join'),leaveButton=el('vr-room-leave'),invitation=el('vr-room-link'),copy=el('vr-room-copy');
 const roster=el('vr-room-peers'), status=el('vr-room-status');
 const pasted=el('vr-room-join-link'),pasteField=el('vr-room-join-field'),pasteButton=el('vr-room-join-pasted');
 const share=el('vr-room-share'),shownCode=el('vr-room-code'),copyCode=el('vr-room-copy-code'),renew=el('vr-room-renew');
 let requestedCode=parseRoomFragment(location.hash);
 let role=null,transport=null,coordinator=null,connected=false,inVR=false,renewing=false;
 function say(text){status.textContent=text;onState?.(text);}
 function refresh(){
  const guestPresent=Boolean(transport?.getOpenSeats().length);
  hostButton.hidden=Boolean(role)||Boolean(requestedCode);joinButton.hidden=Boolean(role)||!requestedCode;
  leaveButton.hidden=!role;name.disabled=Boolean(role);
  pasteField.hidden=pasteButton.hidden=Boolean(role)||Boolean(requestedCode);
  share.hidden=!invitation.value;
  invitation.hidden=copy.hidden=!invitation.value;
  renew.hidden=role!=='host';renew.disabled=renewing||!connected||guestPresent;
  renew.title=guestPresent?'The room is full. A new code will be available when your guest leaves.':'Replace an unused or expired code without leaving the room.';
 }
 function publishInvite(code){
  invitation.value=shortRoomLink(code,location.href);
  shownCode.value=invitation.value?code:'';
  refresh();
 }
 async function leave(){
  const connection=transport;
  role=null;transport=null;connected=false;inVR=false;renewing=false;
  coordinator?.close();coordinator=null;
  publishInvite('');roster.textContent='';
  onLeave?.();
  await connection?.close();
 }
 async function open(nextRole){
  if(role)return;
  role=nextRole;refresh();
  let nicknameSaved=false;
  const connection=createTransport({
   onRoster(data){
    if(transport!==connection)return;
    const priorCode=shownCode.value;
    publishInvite(role==='host'?data.invites?.[0]??'':'');
    if(role==='host'&&connected&&shownCode.value&&priorCode!==shownCode.value&&!renewing)say('Room code '+shownCode.value+' is ready to share.');
    const own=data.peers.find(p=>p.seat===data.seat);
    if(own&&!nicknameSaved){rememberMultiplayerNickname(own.name);nicknameSaved=true;}
    roster.textContent=data.peers.map(p=>p.name+(p.seat===0?' (host)':'')).join(' · ');
   },
   onPeerState(seat,error){
    if(transport!==connection)return;
    if(role==='guest'&&error==='open'){
     connected=true;refresh();say('Connected. Enter VR to join the host’s next track.');
     coordinator?.setPresent(inVR);
    }else if(role==='guest'&&error==='closed'){
     requestedCode='';void leave();say('The host closed the room.');
    }else if(role==='host'&&error!=='open'){
     coordinator?.peerLeft(seat);say('Getting a new room code…');
    }
   },
   onData:(seat,msg)=>{if(transport===connection)coordinator?.receive(seat,msg);},
   onError:error=>{
    if(transport!==connection)return;
    if(role==='guest'){requestedCode='';void leave();}
    say(error.message);
   }
  });
  transport=connection;
  coordinator=attachRoomStart({role,prepare,launch,state:say,send:(to,msg)=>connection.send(to,msg),seats:()=>connection.getOpenSeats()});
  try{
   if(role==='host'){
    say('Creating a private VR room…');const room=await connection.create(name.value.trim()||'Player');
    if(transport!==connection)return;
    connected=true;publishInvite(room.code);
    say('Share the code or link. Enter VR to start a track.');
   }else{
    say('Joining the host…');
    const legacyInvite=requestedCode.includes('.');
    await connection.join(requestedCode.split('.').join(' / '),name.value.trim()||'Player',null,{allowLegacyKind:legacyInvite});
   }
  }catch(error){if(transport===connection){if(role==='guest')requestedCode='';void leave();say(error.message);}}
 }
 hostButton.onclick=()=>void open('host');joinButton.onclick=()=>void open('guest');
 pasteButton.onclick=()=>{
  requestedCode=parseRoomInvite(pasted.value,location.href);
  if(requestedCode)void open('guest');
  else say('Enter a six-character KibbleRunVR code or paste its invite link.');
 };
 pasted.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();pasteButton.click();}});
 renew.onclick=async()=>{
  if(renew.disabled||role!=='host'||!transport)return;
  const connection=transport;
  renewing=true;refresh();say('Creating a new room code…');
  try{
   const result=await connection.refreshInvites(true);
   if(connection!==transport)return;
   if(result.refreshed&&shownCode.value)say('New code: '+shownCode.value+'. The old code and link no longer work.');
   else say('Your guest is connecting. The current invite was not changed.');
  }catch(error){if(connection===transport)say(error.message);}
  finally{if(connection===transport){renewing=false;refresh();}}
 };
 leaveButton.onclick=()=>{requestedCode='';void leave();say('Left the room.');};
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(invitation.value);say('Invite copied.');}catch{invitation.select();say('Select and copy the invite link.');}};
 copyCode.onclick=async()=>{try{await navigator.clipboard.writeText(shownCode.value);say('Room code copied.');}catch{say('Room code: '+shownCode.value+'.');}};
 window.addEventListener('pagehide',()=>{if(transport)void leave();});
 window.addEventListener('hashchange',()=>{if(!role){requestedCode=parseRoomFragment(location.hash);refresh();}});

 refresh();
 return {get role(){return role;},get connected(){return connected;},start:settings=>coordinator?.start(settings),
  setVR(active){inVR=Boolean(active);if(connected)coordinator?.setPresent(inVR);},say};
}
