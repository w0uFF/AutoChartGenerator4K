import {makeRelayStarFactory} from '../beta/quick/relay-star.mjs?v=839';
import {createEncryptedRoomRelay,makeRoomSignal,decodeRoomCode} from './room-relay.mjs';
import {attachRoomStart} from './room-start.mjs';

const endpoint='https://wuffbeat-private-rooms.felix2boulenger.workers.dev/v1/room';
const codes=/^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/;
const createTransport=makeRelayStarFactory({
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
 const joinButton=el('vr-room-join'),leaveButton=el('vr-room-leave'),invitation=el('vr-room-link'),copy=el('vr-room-copy');
 const roster=el('vr-room-peers'), status=el('vr-room-status');
 const pasted=el('vr-room-join-link'),pasteField=el('vr-room-join-field'),pasteButton=el('vr-room-join-pasted');
 const fragment=()=>{
  const key=new URLSearchParams(location.hash.slice(1)).get('vrroom')??'';
  return codes.test(key)?key:'';
 };
 let role=null,transport=null,coordinator=null,connected=false,inVR=false;
 function say(text){status.textContent=text;onState?.(text);}
 function refresh(){
  hostButton.hidden=Boolean(role)||Boolean(fragment());joinButton.hidden=Boolean(role)||!codes.test(fragment());
  leaveButton.hidden=!role;name.disabled=Boolean(role);
  pasteField.hidden=pasteButton.hidden=Boolean(role)||Boolean(fragment());
  invitation.hidden=!invitation.value;copy.hidden=!invitation.value;
 }
 function makeLink(raw){
  const key=raw.join('.');
  if(!codes.test(key))return '';
  const out=new URL('../',location.href);
  out.search=new URLSearchParams({view:'multiplayer',mode:'kibble-run'});
  if(['localhost','127.0.0.1','[::1]'].includes(out.hostname))out.searchParams.set('preview','multiplayer');
  out.hash=new URLSearchParams({vrroom:key});return out.href;
 }
 async function leave(){
  const connection=transport;
  role=null;transport=null;connected=false;inVR=false;
  coordinator?.close();coordinator=null;
  invitation.value='';roster.textContent='';
  refresh();onLeave?.();
  await connection?.close();
 }
 async function open(nextRole){
  if(role)return;
  role=nextRole;refresh();
  const connection=createTransport({
   onRoster(data){
    if(transport!==connection)return;
    invitation.value=role==='host'?makeLink(data.invites??[]):'';refresh();
    roster.textContent=data.peers.map(p=>p.name+(p.seat===0?' (host)':'')).join(' · ');
   },
   onPeerState(seat,error){
    if(transport!==connection)return;
    if(role==='guest'&&error==='open'){
     connected=true;say('Connected. Enter VR to join the host’s next track.');
     coordinator?.setPresent(inVR);
    }else if(role==='guest'&&error==='closed'){
     void leave();say('The host closed the room.');
    }else if(role==='host'&&error!=='open')coordinator?.peerLeft(seat);
   },
   onData:(seat,msg)=>{if(transport===connection)coordinator?.receive(seat,msg);},
   onError:error=>{if(transport===connection)say(error.message);}
  });
  transport=connection;
  coordinator=attachRoomStart({role,prepare,launch,state:say,send:(to,msg)=>connection.send(to,msg),seats:()=>connection.getOpenSeats()});
  try{
   if(role==='host'){
    say('Creating a private VR room…');const room=await connection.create(name.value||'Host');
    if(transport!==connection)return;
    connected=true;invitation.value=makeLink(room.code.split(' / '));refresh();
    say('Share the invite link. Enter VR to start a track.');
   }else{
    say('Joining the host…');await connection.join(fragment().split('.').join(' / '),name.value||'Player');
   }
  }catch(error){if(transport===connection){void leave();say(error.message);}}
 }
 hostButton.onclick=()=>void open('host');joinButton.onclick=()=>void open('guest');
 pasteButton.onclick=()=>{
  try{
   const url=new URL(pasted.value.trim());
   const key=new URLSearchParams(url.hash.slice(1)).get('vrroom')??'';
   const home=new URL('../',location.href);
   if(url.origin!==home.origin||![home.pathname,new URL('vr-a/',home).pathname].includes(url.pathname)||!codes.test(key))throw Error();
   history.replaceState(history.state,'','#'+new URLSearchParams({vrroom:key}));
   void open('guest');
  }catch{say('Paste a KibbleRunVR invite link from this WuffBeat site. PulseFour invites only work in PulseFour.');}
 };
 pasted.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();pasteButton.click();}});

 leaveButton.onclick=()=>{void leave();say('Left the test room.');};
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(invitation.value);say('Invite copied.');}catch{invitation.select();say('Select and copy the invite link.');}};
 window.addEventListener('pagehide',()=>{if(transport)void leave();});
 window.addEventListener('hashchange',refresh);

 refresh();
 return {get role(){return role;},get connected(){return connected;},start:settings=>coordinator?.start(settings),
  setVR(active){inVR=Boolean(active);if(connected)coordinator?.setPresent(inVR);},say};
}
