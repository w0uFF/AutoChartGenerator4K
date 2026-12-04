import {makeRoomIdentityExchange,renderRoomIdentity,roomIdentity,roomPlatform} from './multiplayer-identity.js';
import {makeRoomChoice,roomDifficulties} from './multiplayer-room-library.js';
import {decodeRoomAudio,usableRoomCharts} from './multiplayer-room-audio.js';
import {createEncryptedRoomRelay} from './multiplayer-relay.js';
import {makeRoomSignal,normalizeInviteCode} from './multiplayer-signal-client.js';
import {createRoomMatch,roomMapKey} from './multiplayer-match.js';
import {createRoomPeer} from './multiplayer-peer.js';
import {importNativeMapPack} from './native-map-pack.js';
import {roomTrackMetadata,MAX_ROOM_TRACK_BYTES,createRoomTrackExchange,waitWritable} from './multiplayer-track.js';

export function mountMultiplayerRoom(root,{makePeer=createRoomPeer,listTracks=()=>[],packTrack,findRoomTrack,prepareMatch,startMatch,onPeerResult,onPeerProgress,onPeerReplay,onPeerDisconnect,getNickname=()=>''}={}){
 const q=id=>root.querySelector('#'+id);
 let peer=null,exchange=null,epoch=0,role=null,match=null,map=null,prepared=null,opponent=null;
 const urls=new Set();
 const playerList=q('roomPlayers'),localRow=q('roomPlayerLocal'),remoteRow=q('roomPlayerRemote');
 function showPlayers(remote,connected=true){
  if(!playerList||!localRow||!remoteRow)return;
  playerList.hidden=!role;
  if(!role)return;
  renderRoomIdentity(localRow,roomIdentity(getNickname(),roomPlatform()),role==='host'?'Host · You':'Guest · You');
  renderRoomIdentity(remoteRow,remote??(connected&&chosen?roomIdentity('Player','unknown'):null),role==='host'?'Guest':'Host');
 }
 const signal=makeRoomSignal(root.dataset.signalEndpoint);
 const relayEnabled=root.dataset.relayEnabled==='true';
 let availableSongs=[],localCopy=null,offerSerial=0;
 let control=null,access=null,timer=null,relayTimer=null,relay=null,chosen=null,relayStarting=false,answerStarted=false,offerStarted=false;
 const sessionFields=()=>({code:access.code,token:access.token});
 function stopWaiting(){
  clearTimeout(timer);clearTimeout(relayTimer);timer=null;relayTimer=null;
  control?.abort();control=null;
 }
 function closeInvite(){
  if(access&&role==='host')void signal('close',sessionFields()).catch(()=>{});
  stopWaiting();access=null;
 }

 async function verify(blob){
  const map=await importNativeMapPack(blob);
  if(map.audio.size>MAX_ROOM_TRACK_BYTES)throw Error('The audio inside the package exceeds 32 MiB.');
  const buffer=await decodeRoomAudio(map.audio);
  return {...usableRoomCharts(map,buffer.duration),buffer};
 }
 const clearDownload=()=>{
  for(const url of urls)URL.revokeObjectURL(url);
  urls.clear();q('roomDownloads').hidden=true;
  for(const id of ['roomDownload','roomAudioDownload']){q(id).hidden=true;q(id).removeAttribute('href');}
 }
 function linkTo(id,blob,name){
  const link=q(id),url=URL.createObjectURL(blob);
  urls.add(url);link.href=url;link.download=name;link.hidden=false;
 };
 const status=message=>{q('roomStatus').textContent=message;};
 function close(){
  epoch++;closeInvite();relay?.close();relay=null;chosen=null;relayStarting=false;answerStarted=false;offerStarted=false;match?.close();match=null;map=null;prepared=null;opponent=null;exchange?.close();peer?.close();exchange=null;peer=null;role=null;
  showPlayers(null);clearDownload();localCopy=null;offerSerial++;availableSongs=[];root.removeAttribute('data-room-connected');
  for(const id of ['roomHost','roomGuest','roomTrackShare','roomTrackOffer','roomMatch'])q(id).hidden=true;
  for(const id of ['roomCodeDisplay','roomCodeInput','roomTrackFile'])q(id).value='';
  q('roomApproval').hidden=true;q('roomCopyCode').disabled=true;q('roomLibrarySearch').value='';
  q('roomCreate').disabled=!signal;q('roomUseCode').disabled=false;q('roomSendTrack').disabled=false;
  status('');
 }
 function bindChannel(channel,token,viaRelay=false){
    if(token!==epoch){channel.close();return;}
    if(chosen||(!viaRelay&&relayStarting))return;
    chosen=channel;
    const identity=makeRoomIdentityExchange({
     local:roomIdentity(getNickname(),roomPlatform()),
     send:data=>{if(channel.readyState==='open')try{channel.send(JSON.stringify(data));}catch{}},
     onChange:showPlayers
    });
    match=createRoomMatch({role,send:data=>channel.send(JSON.stringify(data)),waitWritable:()=>waitWritable(channel),onReplay:replay=>onPeerReplay?.(replay),onLoaded(){
     q('roomMatch').hidden=false;
     match.configure(q('roomMatchDifficulty').value);
    },onChange({difficulty,local,remote,running,busy,error}){
     if(difficulty&&map?.charts[difficulty])q('roomMatchDifficulty').value=difficulty;
     q('roomReady').disabled=!map?.charts[difficulty]||running||busy;
     q('roomReady').textContent=local?'Not ready':'Ready';
     q('roomReady').setAttribute('aria-pressed',String(local));
     q('roomStart').hidden=role!=='host';
     q('roomStart').disabled=!(local&&remote)||running||busy;
     q('roomMatchDifficulty').disabled=role!=='host'||running||busy;
     q('roomMatchStatus').textContent=error||(running?'Match started.':busy?'Synchronizing…':remote?'Opponent is ready.':'Waiting for opponent to ready up.');
    },onStart({difficulty,deadline}){
     if(!prepared||!map?.charts[difficulty])return;
     q('roomSendTrack').disabled=true;
     const token=epoch;
     void startMatch(prepared,difficulty,deadline,(result,replay)=>{if(token===epoch&&channel.readyState==='open'){match.report(result);if(replay)return match.sendReplay(replay);}},()=>opponent,snapshot=>{if(token===epoch&&channel.readyState==='open')match.progress(snapshot);});
    },onProgress(snapshot){onPeerProgress?.(snapshot);},onResult(result){opponent=result;onPeerResult?.(result);}});
    exchange=createRoomTrackExchange(channel,{role,onControl:m=>{if(!identity.receive(m))match?.receive(m);},
     onStatus:status,onError(error){status(error.message);q('roomTrackShare').hidden=true;q('roomTrackOffer').hidden=true;},
     onOffer(meta){
      const generation=++offerSerial;localCopy=null;
      const accept=q('roomAcceptTrack');
      accept.disabled=false;accept.textContent='Download & use';
      if(meta){q('roomMatch').hidden=true;map=null;prepared=null;opponent=null;clearDownload();}
      q('roomTrackOffer').hidden=!meta;
      q('roomTrackName').textContent=meta?meta.choice?`${meta.choice.title} · ${meta.choice.slot.toUpperCase()}`:`${meta.name} · ${(meta.size/1048576).toFixed(2)} MiB`:'';
      if(!meta?.choice||!findRoomTrack)return;
      accept.disabled=true;accept.textContent='Checking your library…';
      void (async()=>{
       try{
        const candidate=await findRoomTrack(meta.choice);
        if(!candidate||generation!==offerSerial||token!==epoch)return;
        const {file}=await packTrack(candidate.id,candidate.slot);
        const verified=await verify(file);
        if(generation!==offerSerial||token!==epoch)return;
        if(!verified.charts[candidate.slot])return;
        localCopy={file,map:verified,key:meta.choice.key};
       }finally{
        if(generation===offerSerial&&token===epoch){
         accept.textContent=localCopy?'Use my copy':'Download & use';
         accept.disabled=false;
        }
       }
      })().catch(()=>{});
     },
     onTrack(blob,meta,localMap=null){
      status(localMap?'Using the matching copy in your library…':'Checking the received audio and chart…');
      const current=token;
      void Promise.all([localMap??verify(blob),localMap?meta.choice.key:roomMapKey(blob)]).then(([received,key])=>{
       if(current!==epoch)return;
       if(meta.choice&&key!==meta.choice.key)throw Error('The downloaded map does not match the selected song.');
       map=received;match.select(key);renderMap();q('roomMatch').hidden=false;match.loaded();
       clearDownload();
       if(!localMap){q('roomDownloads').hidden=false;linkTo('roomDownload',blob,meta.name);linkTo('roomAudioDownload',map.audio,map.audio.name);}
       status(localMap?`Ready: ${map.title}. Using your copy.`:`Ready: ${map.title}.`);
      }).catch(error=>{if(current===epoch)status(error.message||'This is not a valid shared map.');});
     }
    });
    if(viaRelay)stopWaiting();else closeInvite();
    q('roomApproval').hidden=true;
    showPlayers(null);identity.announce();
    root.setAttribute('data-room-connected','');
    status(viaRelay?'Connected through the fallback relay.':'Connected directly.');
    q('roomTrackShare').hidden=role!=='host';
    if(role==='host'){
     availableSongs=listTracks();renderRoomSongs();
    }
    channel.addEventListener('close',()=>{
     if(token!==epoch)return;
     status('Disconnected. Create a new invite to reconnect.');showPlayers(null,false);
     onPeerDisconnect?.();match?.close();q('roomMatch').hidden=true;q('roomTrackShare').hidden=true;q('roomTrackOffer').hidden=true;
    });
 }
 function scheduleRelay(){
  if(!relayEnabled||!access||chosen||relayTimer||relayStarting)return;
  relayTimer=setTimeout(()=>{relayTimer=null;void action(()=>startRelay(true));},15000);
 }
 async function startRelay(request){
  if(!relayEnabled||!access||chosen||relayStarting)return;
  const token=epoch;
  relayStarting=true;
  try{
   if(request)await signal('relay',sessionFields(),control?.signal);
   if(token!==epoch||!access||chosen)return;
   status('Connecting through the fallback relay…');
   peer?.close();
   relay=createEncryptedRoomRelay(root.dataset.signalEndpoint,{...sessionFields(),role});
   relay.addEventListener('open',()=>bindChannel(relay,token,true),{once:true});
   relay.addEventListener('close',()=>{
    if(token===epoch&&!chosen)status('The fallback relay could not connect. Create a new room to retry.');
   },{once:true});
  }catch(error){if(token===epoch){relayStarting=false;throw error;}}
 }
 function newPeer(nextRole){
  close();role=nextRole;showPlayers(null);
  const token=epoch;
  peer=makePeer({
   internetDiscovery:true,allowRelayFallback:relayEnabled,
   onChannel(channel){channel.addEventListener('open',()=>bindChannel(channel,token),{once:true});},
   onState(value){
    if(token!==epoch||relayStarting)return;
    if(value==='connecting'&&!chosen)status('Connecting directly…');
    if(value==='failed'){
     if(relayEnabled&&!chosen&&access&&(offerStarted||answerStarted))void action(()=>startRelay(true));
     else status('Your networks could not connect directly. Try a different internet connection and create a new room.');
    }
    if(value==='disconnected')status('Connection interrupted. Trying to reconnect…');
   }
  });
  return peer;
 }
 async function action(run){
  const token=epoch;
  try{await run();}
  catch(error){if(epoch===token)status(error.message||'The room could not connect.');}
 }
 function poll(){
  const token=epoch;
  timer=setTimeout(()=>void action(async()=>{
   if(token!==epoch||!access||!control||chosen||relayStarting)return;
   const update=await signal('status',sessionFields(),control.signal);
   if(token!==epoch||!access)return;
   if(relayEnabled&&update.relay){await startRelay(false);return;}
   if(role==='host'){
    q('roomApproval').hidden=!update.pending;
    if(update.answer&&!answerStarted){
     answerStarted=true;scheduleRelay();
     try{await peer.accept(update.answer);}catch(error){if(!relayEnabled)throw error;await startRelay(true);}

     if(token===epoch&&access&&!relayStarting&&q('roomStatus').textContent!=='Connecting directly…'&&!q('roomStatus').textContent.startsWith('Your networks could not connect'))status('Connecting directly…');
     if(relayEnabled&&!chosen&&!relayStarting&&access)poll();
     return;
    }
   }else if(update.offer&&!offerStarted){
    offerStarted=true;scheduleRelay();
    status('Preparing the direct connection…');
    let answer;try{answer=await peer.join(update.offer);}catch(error){if(!relayEnabled)throw error;await startRelay(true);return;}
    if(token!==epoch||!access)return;
    await signal('answer',{...sessionFields(),answer},control.signal);
    if(token===epoch&&access&&!relayStarting&&q('roomStatus').textContent!=='Connecting directly…'&&!q('roomStatus').textContent.startsWith('Your networks could not connect'))status('Connecting directly…');
    if(relayEnabled&&!chosen&&!relayStarting&&access)poll();
    return;
   }
   poll();
  }),1800);
 }
 q('roomCreate').disabled=!signal;q('roomJoin').disabled=!signal;
 if(!signal)status('Short-code rooms are not available in this build.');
 q('roomCreate').onclick=()=>{
  try{newPeer('host');}catch(error){status(error.message);return;}
  void action(async()=>{const token=epoch;control=new AbortController();
  q('roomHost').hidden=false;q('roomCreate').disabled=true;status('Preparing your room…');
  try{
   const offer=await peer.host();
   if(token!==epoch)return;
   const {code,host}=await signal('create',{offer},control.signal);
   if(token!==epoch)return;
   access={code,token:host};q('roomCodeDisplay').value=code;q('roomCopyCode').disabled=false;
   q('roomCodeDisplay').focus();q('roomCodeDisplay').select();status('Share this code with your friend.');
   poll();
  }finally{if(token===epoch)q('roomCreate').disabled=false;}
 });};
 q('roomCopyCode').onclick=()=>void action(async()=>{
  const code=q('roomCodeDisplay').value;
  try{await navigator.clipboard.writeText(code);if(q('roomCodeDisplay').value===code&&!chosen&&!relayStarting)status('Invite code copied.');}
  catch{q('roomCodeDisplay').focus();q('roomCodeDisplay').select();}
 });
 q('roomJoin').onclick=()=>{
  try{newPeer('guest');}catch(error){status(error.message);return;}
  q('roomGuest').hidden=false;q('roomCodeInput').focus();status('Enter the six-character code from your host.');
 };
 q('roomUseCode').onclick=()=>void action(async()=>{
  if(access)return;
  const code=normalizeInviteCode(q('roomCodeInput').value),token=epoch;
  q('roomUseCode').disabled=true;control=new AbortController();
  try{
   const join=await signal('join',{code},control.signal);
   if(token!==epoch)return;
   access={code,token:join.guest};status('Waiting for the host to admit you.');
   poll();
  }finally{if(token===epoch)q('roomUseCode').disabled=Boolean(access);}
 });
 q('roomCodeInput').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();q('roomUseCode').click();}};
 q('roomApprove').onclick=()=>void action(async()=>{
  if(!access||!control)return;
  await signal('approve',sessionFields(),control.signal);q('roomApproval').hidden=true;if(relayEnabled&&!answerStarted&&!chosen){
   clearTimeout(relayTimer);relayTimer=setTimeout(()=>{relayTimer=null;void action(()=>startRelay(true));},26000);
  }
 });
 q('roomDecline').onclick=()=>void action(async()=>{
  if(!access||!control)return;
  await signal('decline',sessionFields(),control.signal);q('roomApproval').hidden=true;
 });
 function renderMap(){
  q('roomMatchName').textContent=map.title;
  q('roomMatchDifficulty').replaceChildren(...Object.entries(map.charts).map(([id])=>new Option(map.difficulties[id]||id,id)));
  q('roomMatchDifficulty').value=map.charts.hard?'hard':Object.keys(map.charts)[0];
 }
 function renderRoomDifficulty(){
  const track=availableSongs.find(t=>t.id===q('roomLibrary').value);
  const levels=roomDifficulties(track),picker=q('roomPickDifficulty');
  picker.replaceChildren(...levels.map(id=>new Option(id[0].toUpperCase()+id.slice(1),id)));
  picker.value=levels.includes('hard')?'hard':levels[0]??'';picker.disabled=!levels.length;
  q('roomSendTrack').disabled=!levels.length;
 }
 function renderRoomSongs(){
  const picker=q('roomLibrary'),previous=picker.value;
  const query=q('roomLibrarySearch').value.trim().toLowerCase();
  const matches=availableSongs.filter(t=>String(t.title).toLowerCase().includes(query));
  const groups=[[true,'Default songs'],[false,'My library']].map(([official,label])=>{
   const g=document.createElement('optgroup');g.label=label;
   g.append(...matches.filter(t=>Boolean(t.official)===official).map(t=>new Option(t.title,t.id)));
   return g;
  }).filter(g=>g.children.length);
  picker.replaceChildren(...(groups.length?groups:[new Option('No matching songs','')]));
  if(matches.some(t=>t.id===previous))picker.value=previous;
  picker.disabled=!matches.length;renderRoomDifficulty();
 }
 q('roomLibrarySearch').oninput=renderRoomSongs;
 q('roomLibrary').onchange=renderRoomDifficulty;
 async function offerRoomTrack(fromFile){
  const token=epoch,next=q(fromFile?'roomSendPack':'roomSendTrack');next.disabled=true;
  try{
   status('Checking the audio and chart…');
   const level=q('roomPickDifficulty').value;
   const source=fromFile?null:await packTrack(q('roomLibrary').value,level);
   const file=source?.file??q('roomTrackFile').files[0];
   roomTrackMetadata(file);
   const [verified,key]=await Promise.all([verify(file),roomMapKey(file)]);
   const identity=source?await makeRoomChoice(source.track,level,source.audio,source.chart):null;
   if(token!==epoch)return;
   exchange.offer(file,identity?{...identity,key}:null);
   q('roomMatch').hidden=true;map=verified;prepared=null;opponent=null;
   match.select(key);renderMap();
  }finally{if(token===epoch)next.disabled=false;}
 }
 q('roomSendTrack').onclick=()=>void action(()=>offerRoomTrack(false));
 q('roomSendPack').onclick=()=>void action(()=>offerRoomTrack(true));
 q('roomMatchDifficulty').onchange=()=>match.configure(q('roomMatchDifficulty').value);
 q('roomReady').onclick=()=>void action(async()=>{
  const button=q('roomReady'),token=epoch,current=map,level=q('roomMatchDifficulty').value;
  if(button.getAttribute('aria-pressed')==='true'){match.ready(false);return;}
  button.disabled=true;
  try{
   prepared=await prepareMatch(current,level);
   if(token===epoch&&map===current&&q('roomMatchDifficulty').value===level)match.ready(true);
  }finally{if(token===epoch)button.disabled=false;}
 });
 q('roomStart').onclick=()=>match.schedule();
 q('roomAcceptTrack').onclick=()=>void action(()=>{if(!exchange.useLocal(localCopy))exchange.accept();});
 q('roomDeclineTrack').onclick=()=>void action(()=>exchange.decline());
 q('roomLeave').onclick=close;
 globalThis.addEventListener?.('pagehide',close);
 return {close};
}
