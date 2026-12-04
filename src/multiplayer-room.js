import {makeRoomIdentityExchange,renderRoomIdentity,roomIdentity,roomPlatform} from './multiplayer-identity.js';
import {makeRoomChoice,roomDifficulties} from './multiplayer-room-library.js';
import {decodeRoomAudio,usableRoomCharts} from './multiplayer-room-audio.js';
import {createEncryptedRoomRelay} from './multiplayer-relay.js';
import {makeRoomSignal,normalizeInviteCode} from './multiplayer-signal-client.js';
import {createRoomMatch,roomMapKey} from './multiplayer-match.js';
import {createRoomPeer} from './multiplayer-peer.js';
import {importNativeMapPack} from './native-map-pack.js';
import {roomTrackMetadata,MAX_ROOM_TRACK_BYTES,createRoomTrackExchange,waitWritable} from './multiplayer-track.js';

export function mountMultiplayerRoom(root,{makePeer=createRoomPeer,listTracks=()=>[],packTrack,findRoomTrack,prepareMatch,startMatch,onPeerResult,onPeerProgress,onPeerReplay,onPeerDisconnect,onPeerAbort,onPartyChange,getNickname=()=>''}={}){
 const q=id=>root.querySelector('#'+id);
 let peer=null,exchange=null,epoch=0,role=null,match=null,map=null,prepared=null,opponent=null;
 const urls=new Set();
 let remoteIdentity=null,lastParty='',roomState={},preparing=false,offering=false,awaitingGuest=false,pendingOffer=null,offeredMapKey=null;
 let waitingLobby=false,lobbyTimer=null,sendingReplay=false,gotOpponentReplay=false,roundGeneration=0;
 const connected=()=>chosen?.readyState==='open';
 const roomBusy=()=>Boolean(roomState.running||roomState.busy||preparing||offering||awaitingGuest);
 function publishParty(){
  const info=connected()&&role?{...(remoteIdentity??roomIdentity('Player','unknown')),role,busy:roomBusy(),connected:true,...(pendingOffer??{})}:null;
  const snapshot=JSON.stringify(info);
  if(snapshot===lastParty)return;
  lastParty=snapshot;onPartyChange?.(info);
 }
 function clearRound(){
  clearTimeout(lobbyTimer);lobbyTimer=null;waitingLobby=false;sendingReplay=false;gotOpponentReplay=false;
 }
 function settleLobby(){
  if(!waitingLobby||!match||!roomState.running||!roomState.localDone||!roomState.remoteDone||sendingReplay)return;
  if(gotOpponentReplay){clearTimeout(lobbyTimer);lobbyTimer=null;match.end();return;}
  if(!lobbyTimer)lobbyTimer=setTimeout(()=>{lobbyTimer=null;if(waitingLobby&&match&&!sendingReplay)match.end();},3000);
 }
 function returnToLobby({abort=false}={}){
  if(!match)return connected();
  if(abort){match.abort();return connected();}
  if(!roomState.running)return connected();
  waitingLobby=true;settleLobby();
  q('roomMatchStatus').textContent=roomState.running?'Waiting for the round to finish.':q('roomMatchStatus').textContent;
  return connected();
 }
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
 let control=null,access=null,timer=null,joinTimer=null,relayTimer=null,relay=null,chosen=null,relayStarting=false,answerStarted=false,offerStarted=false,approvalFailures=0;
 const sessionFields=()=>({code:access.code,token:access.token});
 function stopWaiting(){
  clearTimeout(timer);clearTimeout(joinTimer);clearTimeout(relayTimer);timer=null;joinTimer=null;relayTimer=null;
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
  epoch++;roundGeneration++;clearRound();remoteIdentity=null;roomState={};preparing=false;offering=false;awaitingGuest=false;pendingOffer=null;offeredMapKey=null;closeInvite();relay?.close();relay=null;chosen=null;relayStarting=false;answerStarted=false;offerStarted=false;approvalFailures=0;match?.close();match=null;map=null;prepared=null;opponent=null;exchange?.close();peer?.close();exchange=null;peer=null;role=null;
  showPlayers(null);clearDownload();localCopy=null;offerSerial++;availableSongs=[];root.removeAttribute('data-room-connected');
  for(const id of ['roomHost','roomGuest','roomTrackShare','roomTrackOffer','roomMatch'])q(id).hidden=true;
  for(const id of ['roomCodeDisplay','roomCodeInput','roomTrackFile'])q(id).value='';
  q('roomCopyCode').disabled=true;q('roomLibrarySearch').value='';
  q('roomCreate').disabled=!signal;q('roomJoin').disabled=!signal;q('roomUseCode').disabled=false;q('roomSendTrack').disabled=false;q('roomSendPack').disabled=false;
  status('');publishParty();
 }
 function bindChannel(channel,token,viaRelay=false){
    if(token!==epoch){channel.close();return;}
    if(chosen||(!viaRelay&&relayStarting))return;
    chosen=channel;
    const disconnected=message=>{
     if(token!==epoch)return;
     close();status(message);onPeerDisconnect?.();
    };
    const setRemote=remote=>{remoteIdentity=remote;showPlayers(remote);publishParty();};
    const identity=makeRoomIdentityExchange({
     local:roomIdentity(getNickname(),roomPlatform()),
     send:data=>{if(connected())try{channel.send(JSON.stringify(data));}catch{}},
     onChange:setRemote
    });
    function updateControls(){
     const {difficulty,opponentDifficulty,local,remote,running,busy,error}=roomState;
     if(difficulty&&map?.charts[difficulty])q('roomMatchDifficulty').value=difficulty;
     q('roomReady').disabled=!map?.charts[difficulty]||running||busy||preparing||awaitingGuest;
     q('roomReady').textContent=local?'Not ready':'Ready';
     q('roomReady').setAttribute('aria-pressed',String(Boolean(local)));
     q('roomStart').hidden=role!=='host';
     q('roomStart').disabled=!(local&&remote)||running||busy||preparing||awaitingGuest;
     q('roomMatchDifficulty').disabled=running||busy||preparing||awaitingGuest;
     q('roomSendTrack').disabled=roomBusy()||!roomDifficulties(availableSongs.find(t=>t.id===q('roomLibrary').value)).length;
     q('roomSendPack').disabled=roomBusy();
     const remoteLabel=opponentDifficulty&&map?.charts[opponentDifficulty]?(map.difficulties[opponentDifficulty]||opponentDifficulty):'';
     if(q('roomOpponentDifficulty'))q('roomOpponentDifficulty').textContent=remoteLabel||'Not selected';
     q('roomMatchStatus').textContent=error||(running?(waitingLobby?'Waiting for the round to finish.':'Match started.'):preparing?'Preparing your chart…':busy?'Synchronizing…':
      remote?('Opponent is ready'+(remoteLabel?` on ${remoteLabel}`:'')+'.'):
      remoteLabel?`Opponent selected ${remoteLabel}. Waiting for readiness.`:'Waiting for opponent to ready up.');
     publishParty();
    }
    match=createRoomMatch({party:true,role,send:data=>channel.send(JSON.stringify(data)),waitWritable:()=>waitWritable(channel),
    onReplay:replay=>{gotOpponentReplay=true;onPeerReplay?.(replay);settleLobby();},
    onAbort(info){prepared=null;opponent=null;onPeerProgress?.(null);onPeerAbort?.(info);},
    onLoaded(){
     awaitingGuest=false;offeredMapKey=null;
     q('roomMatch').hidden=false;updateControls();
    },onChange(state){
     const stopped=roomState.running&&!state.running;
     roomState=state;
     if(stopped){roundGeneration++;clearRound();prepared=null;}
     updateControls();settleLobby();
    },onStart({difficulty,opponentDifficulty,deadline}){
     if(!prepared||!map?.charts[difficulty]||!map?.charts[opponentDifficulty]){match.abort();return;}
     clearRound();const roundScore=opponent={result:null};onPeerProgress?.(null);
     const current=epoch,round=++roundGeneration,selectedMap=map,preparedTrack=prepared;
     const stillCurrent=()=>current===epoch&&round===roundGeneration&&connected()&&selectedMap===map;
     void Promise.resolve().then(()=>{
      if(!stillCurrent())return;
      return startMatch(preparedTrack,difficulty,deadline,(result,replay)=>{
      if(!stillCurrent())return;
      sendingReplay=Boolean(replay);
      match.report(result);
      if(!replay){settleLobby();return;}
      return match.sendReplay(replay).finally(()=>{if(stillCurrent()){sendingReplay=false;settleLobby();}});
      },()=>roundScore.result,snapshot=>{if(stillCurrent())match.progress(snapshot);},
      {opponentDifficulty,kind:selectedMap.kind,trackId:selectedMap.trackId});
     }).catch(error=>{
      if(stillCurrent()){match.abort();status(error.message||'Could not start the round.');}
     });
    },onProgress(snapshot){onPeerProgress?.(snapshot);},onResult(result){if(opponent)opponent.result=result;onPeerResult?.(result);settleLobby();}});
    const dismissHostOffer=message=>{
     awaitingGuest=false;offeredMapKey=null;map=null;prepared=null;q('roomMatch').hidden=true;updateControls();
     if(message)status(message);
    };
    exchange=createRoomTrackExchange(channel,{role,onControl:m=>{
      if(role==='host'&&m?.kind==='match'&&m.op==='offer-failed'&&awaitingGuest&&m.key===offeredMapKey){
       dismissHostOffer('Guest could not use this song. You can choose another without leaving the party.');return;
      }
      if(m?.kind==='match'&&m.op==='identity'&&remoteIdentity&&typeof m.name==='string')setRemote(roomIdentity(m.name,m.platform));
      else if(!identity.receive(m))match?.receive(m);
     },
     onStatus:status,onDecline:()=>dismissHostOffer(),
     onError:error=>disconnected(error.message),
     onOffer(meta){
      if(meta&&roomState.running){exchange.decline();return;}
      pendingOffer=meta?{offeredTitle:meta.choice?.title||meta.name,kind:meta.choice?.kind==='coop'?'coop':'duel'}:null;
      publishParty();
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
        const {file,setKey}=await packTrack(candidate.id,candidate.slot);
        if(meta.choice.setKey&&setKey!==meta.choice.setKey)return;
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
      void (async()=>{
       const key=localMap?meta.choice.key:await roomMapKey(blob);
       if(current!==epoch)return;
       if(meta.choice&&key!==meta.choice.key){disconnected('The downloaded map does not match the selected song.');return;}
       let received;
       try{received=localMap??await verify(blob);}
       catch(error){
        if(current!==epoch||!connected())return;
        channel.send(JSON.stringify({kind:'match',op:'offer-failed',key}));
        status(error.message||'This song could not be used. The party is still connected.');
        return;
       }
       if(current!==epoch)return;
       map={...received,kind:meta.choice?.kind==='coop'?'coop':'duel',trackId:meta.choice?.trackId||''};
       const level=renderMap(meta.choice?.slot);
       match.select(key,level,Object.keys(map.charts));q('roomMatch').hidden=false;match.loaded();
       clearDownload();
       if(!localMap){q('roomDownloads').hidden=false;linkTo('roomDownload',blob,meta.name);linkTo('roomAudioDownload',map.audio,map.audio.name);}
       status(localMap?`Ready: ${map.title}. Using your copy.`:`Ready: ${map.title}.`);
      })().catch(error=>{if(current===epoch)disconnected(error.message||'This is not a valid shared map.');});
     }
    });
    if(viaRelay)stopWaiting();else closeInvite();
    showPlayers(null);identity.announce();
    root.setAttribute('data-room-connected','');q('roomCreate').disabled=true;q('roomJoin').disabled=true;publishParty();
    status(viaRelay?'Connected through the fallback relay.':'Connected directly.');
    q('roomTrackShare').hidden=role!=='host';
    if(role==='host'){
     availableSongs=listTracks();renderRoomSongs();
    }
    channel.addEventListener('close',()=>disconnected('Disconnected. Create or join a new room to reconnect.'),{once:true});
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
    if(token===epoch&&!chosen){close();status('The fallback relay could not connect. Create a new room to retry.');}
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
     else if(!chosen){close();status('Your networks could not connect directly. Create or join a new room to retry.');}
    }
    if(value==='disconnected')status('Connection interrupted. Trying to reconnect…');
   }
  });
  return peer;
 }
 async function action(run,{terminal=false}={}){
  const token=epoch;
  try{return await run();}
  catch(error){
   if(epoch===token&&(!terminal||!chosen)){
    if(terminal)close();
    status(error.message||'The room could not connect.');
   }
   return false;
  }
 }
 function poll(){
  if(timer!==null)return;
  const token=epoch;
  timer=setTimeout(()=>{
   timer=null;
   void action(async()=>{
   if(token!==epoch||!access||!control||chosen||relayStarting)return;
   const update=await signal('status',sessionFields(),control.signal);
   if(token!==epoch||!access)return;
   if(relayEnabled&&update.relay){await startRelay(false);return;}
   if(role==='host'){
    if(update.pending&&!answerStarted){
     try{await signal('approve',sessionFields(),control.signal);}
     catch(error){
      if(token!==epoch||!access||!control||chosen||relayStarting)return;
      if(++approvalFailures>=3)throw error;
      status('Connecting your guest. Retrying…');poll();return;
     }
     if(token!==epoch||!access||!control||chosen||relayStarting)return;
     approvalFailures=0;
     status('Your guest joined. Connecting…');
     if(relayEnabled&&!relayTimer)relayTimer=setTimeout(()=>{relayTimer=null;void action(()=>startRelay(true));},26000);
     poll();return;
    }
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
   },{terminal:true});
  },1800);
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
  }finally{if(token===epoch)q('roomCreate').disabled=connected();}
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
  if(access||role!=='guest')return;
  clearTimeout(joinTimer);joinTimer=null;
  const code=normalizeInviteCode(q('roomCodeInput').value),token=epoch;
  q('roomUseCode').disabled=true;control=new AbortController();
  try{
   const join=await signal('join',{code},control.signal);
   if(token!==epoch)return;
   access={code,token:join.guest};status('Code accepted. Connecting to your host…');
   poll();
  }finally{if(token===epoch)q('roomUseCode').disabled=Boolean(access);}
 });
 q('roomCodeInput').oninput=()=>{
  clearTimeout(joinTimer);joinTimer=null;
  if(role!=='guest'||access||q('roomUseCode').disabled)return;
  try{normalizeInviteCode(q('roomCodeInput').value);}catch{return;}
  const token=epoch;
  joinTimer=setTimeout(()=>{joinTimer=null;if(token===epoch&&role==='guest'&&!access)q('roomUseCode').click();},150);
 };
 q('roomCodeInput').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();q('roomUseCode').click();}};
 function renderMap(preferred){
  q('roomMatchName').textContent=map.title;
  q('roomMatchDifficulty').replaceChildren(...Object.entries(map.charts).map(([id])=>new Option(map.difficulties[id]||id,id)));
  const current=map.charts[preferred]?preferred:map.charts.hard?'hard':Object.keys(map.charts)[0];
  q('roomMatchDifficulty').value=current;
  return current;
 }
 function renderRoomDifficulty(){
  const track=availableSongs.find(t=>t.id===q('roomLibrary').value);
  const levels=roomDifficulties(track),picker=q('roomPickDifficulty');
  picker.replaceChildren(...levels.map(id=>new Option(id[0].toUpperCase()+id.slice(1),id)));
  picker.value=levels.includes('hard')?'hard':levels[0]??'';picker.disabled=!levels.length;
  q('roomSendTrack').disabled=roomBusy()||!levels.length;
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
 async function offerRoomTrack(fromFile,{kind='duel',trackId=q('roomLibrary').value,level=q('roomPickDifficulty').value}={}){
  if(!connected()||role!=='host'||!exchange||!match)throw Error('Only the connected host can pick a song.');
  if(roomBusy())throw Error('Finish the current round or song offer first.');
  const token=epoch,next=q(fromFile?'roomSendPack':'roomSendTrack');
  offering=true;next.disabled=true;publishParty();
  try{
   status('Checking the audio and chart…');
   const source=fromFile?null:await packTrack(trackId,level);
   const file=source?.file??q('roomTrackFile').files[0];
   roomTrackMetadata(file);
   const [verified,key]=await Promise.all([verify(file),roomMapKey(file)]);
   const identity=source?await makeRoomChoice(source.track,level,source.audio,source.chart):null;
   if(kind==='coop'&&(!identity?.trackId||!verified.charts[level]))throw Error('Choose a playable Campaign chart.');
   if(token!==epoch||!connected())return false;
   const choice=identity?{...identity,key,kind,...(source.setKey?{setKey:source.setKey}:{})}:null;
   exchange.offer(file,choice);
   awaitingGuest=true;offeredMapKey=key;clearRound();
   q('roomMatch').hidden=true;map={...verified,kind,trackId:identity?.trackId||''};prepared=null;opponent=null;
   const requested=renderMap(level);
   match.select(key,requested,Object.keys(map.charts));
   return true;
  }finally{if(token===epoch){offering=false;renderRoomDifficulty();q('roomSendPack').disabled=roomBusy();publishParty();}}
 }
 q('roomSendTrack').onclick=()=>void action(()=>offerRoomTrack(false));
 q('roomSendPack').onclick=()=>void action(()=>offerRoomTrack(true));
 q('roomMatchDifficulty').onchange=()=>{
  if(!match||!map||roomBusy())return;
  prepared=null;match.configure(q('roomMatchDifficulty').value);
 };
 q('roomReady').onclick=()=>void action(async()=>{
  if(!match||!map||roomBusy())return;
  const button=q('roomReady'),token=epoch,current=map,level=q('roomMatchDifficulty').value;
  if(button.getAttribute('aria-pressed')==='true'){prepared=null;match.ready(false);return;}
  preparing=true;button.disabled=true;q('roomMatchDifficulty').disabled=true;publishParty();
  try{
   const next=await prepareMatch(current,level);
   if(token===epoch&&map===current&&q('roomMatchDifficulty').value===level){prepared=next;match.ready(true);}
  }finally{
   if(token===epoch){
    preparing=false;button.disabled=roomBusy();q('roomMatchDifficulty').disabled=roomBusy();
    q('roomStart').disabled=!(roomState.local&&roomState.remote)||roomBusy();
    publishParty();
   }
  }
 });
 q('roomStart').onclick=()=>match?.schedule();
 q('roomAcceptTrack').onclick=()=>void action(()=>{if(!exchange.useLocal(localCopy))exchange.accept();});
 q('roomDeclineTrack').onclick=()=>void action(()=>exchange.decline());
 q('roomLeave').onclick=close;
 globalThis.addEventListener?.('pagehide',close);
 return {close,returnToLobby,isConnected:connected,
  offerCampaignTrack:(id,level)=>action(()=>offerRoomTrack(false,{kind:'coop',trackId:id,level})),
  updateIdentity(){
   if(!connected())return;
   const self=roomIdentity(getNickname(),roomPlatform());
   try{chosen.send(JSON.stringify({kind:'match',op:'identity',...self}));}catch{}
   showPlayers(remoteIdentity);
  }
 };
}
