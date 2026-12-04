import {GAMEPLAY_MODIFIERS,gameplayModifier} from './gameplay-modifiers.js';
import {mountLobbyChat} from './multiplayer-lobby-chat.js';
import {makeRoomIdentityExchange,renderRoomIdentity,roomIdentity,roomPlatform} from './multiplayer-identity.js';
import {makeRoomChoice,roomDifficulties} from './multiplayer-room-library.js';
import {decodeRoomAudio,usableRoomCharts} from './multiplayer-room-audio.js';
import {createEncryptedRoomRelay} from './multiplayer-relay.js';
import {makeRoomSignal,normalizeInviteCode} from './multiplayer-signal-client.js';
import {createRoomMatch,roomMapKey} from './multiplayer-match.js';
import {createRoomPeer,decodeRoomCode,hasLocalCandidates} from './multiplayer-peer.js';
import {importNativeMapPack} from './native-map-pack.js';
import {createLobbyArtworkExchange} from './multiplayer-lobby-art.js';
import {roomTrackMetadata,MAX_ROOM_TRACK_BYTES,createRoomTrackExchange,waitWritable} from './multiplayer-track.js';

export function mountMultiplayerRoom(root,{makePeer=createRoomPeer,listTracks=()=>[],packTrack,findRoomTrack,prepareMatch,startMatch,onPeerResult,onPeerProgress,onPeerReplay,onPeerDisconnect,onPeerAbort,onPartyChange,onPartyNotice,getTrackCover=async()=>null,getNickname=()=>''}={}){
 const q=id=>root.querySelector('#'+id);
 const modifierSelect=q('roomGameplayModifier'),modifierDetail=q('roomGameplayModifierDetail');
 if(modifierSelect)modifierSelect.replaceChildren(...Object.values(GAMEPLAY_MODIFIERS).map(option=>new Option(option.label+(option.scorePercent?' · '+(option.scorePercent>0?'+':'')+option.scorePercent+'%':''),option.id)));

 let peer=null,exchange=null,epoch=0,role=null,match=null,map=null,prepared=null,opponent=null;
 const urls=new Set(),covers=new Map();
 let leaderRole='host',lobbyPolicy='host',handoff=null,handoffTimer=null;
 let localProposal=null,remoteProposal=null,grant=null,receiveBusy=false,selectedKey=null,offerKey=null,receivingKey=null;
 let artwork=null,selectionUrl=null,selectionSerial=0,repaint=()=>{};
 function coverFor(id,url){
  const img=q(id);if(!img)return;
  img.hidden=!url;
  if(url){if(img.getAttribute('src')!==url)img.src=url;}else img.removeAttribute('src');
 }
 function refreshCovers(){
  coverFor('roomSelectionCover',selectionUrl);
  coverFor('roomOfferCover',covers.get(offerKey));
  coverFor('roomMatchCover',covers.get(selectedKey));
 }
 function keepCover(key,blob){
  if(![localProposal?.id,remoteProposal?.id,offerKey,receivingKey,selectedKey].includes(key))return;
  if(covers.has(key))URL.revokeObjectURL(covers.get(key));
  covers.set(key,URL.createObjectURL(blob));
  if(covers.size>8){const oldest=covers.keys().next().value;URL.revokeObjectURL(covers.get(oldest));covers.delete(oldest);}
  refreshCovers();renderSuggestions();
 }
 function selectionCover(track){
  const current=++selectionSerial;
  if(selectionUrl)URL.revokeObjectURL(selectionUrl);
  selectionUrl=null;refreshCovers();
  if(track)void Promise.resolve().then(()=>getTrackCover(track)).then(blob=>{
   if(current===selectionSerial&&blob){selectionUrl=URL.createObjectURL(blob);refreshCovers();}
  }).catch(()=>{});
 }
 const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id);
 const sendLobby=(op,data={})=>{if(connected())chosen.send(JSON.stringify({kind:'match',op:'lobby-'+op,...data}));};
 function sendArtwork(key,track){
  const current=epoch,art=artwork;
  if(track)void Promise.resolve().then(()=>getTrackCover(track)).then(blob=>{
   if(blob&&current===epoch&&art===artwork){keepCover(key,blob);return art?.sendCover(key,blob);}
  }).catch(()=>{});
 }
 function renderSuggestions(){
  const section=q('roomSuggestions'),list=q('roomSuggestionsList');
  if(!section||!list)return;
  section.hidden=!(connected()&&leaderRole==='host'&&lobbyPolicy==='both'&&remoteProposal);
  list.replaceChildren();
  if(section.hidden)return;
  const {id,title,level}=remoteProposal,li=document.createElement('li');
  const cover=covers.get(id);
  if(cover){const img=document.createElement('img');img.src=cover;img.alt='';img.width=56;img.height=56;li.append(img);}
  const titleNode=document.createElement('span');titleNode.textContent=title+' · '+level.toUpperCase();li.append(titleNode);
  const use=document.createElement('button');use.type='button';use.textContent='Use suggestion';use.disabled=roomBusy();
  use.onclick=()=>void action(()=>{
   if(roomBusy()||remoteProposal?.id!==id||leaderRole!=='host'||lobbyPolicy!=='both')return false;
   grant=id;onPartyNotice?.({kind:'remove',slot:'suggestion'});repaint();armGrant(id);sendLobby('grant',{id});status('Checking the suggested song…');
  });
  const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Dismiss';dismiss.disabled=roomBusy();
  dismiss.onclick=()=>void action(()=>{if(roomBusy())return;remoteProposal=null;onPartyNotice?.({kind:'remove',slot:'suggestion'});sendLobby('dismiss',{id});repaint();});
  li.append(use,dismiss);list.append(li);
 }
 let grantTimer=null;
 function clearGrant(){clearTimeout(grantTimer);grantTimer=null;grant=null;}
 function armGrant(id){
  clearTimeout(grantTimer);
  grantTimer=setTimeout(()=>{if(grant===id&&!awaitingGuest&&!receiveBusy){sendLobby('proposal-failed',{id});clearGrant();repaint();status('The suggestion timed out. Choose it again to retry.');}},30000);
 }
 function clearHandoff(){clearTimeout(handoffTimer);handoffTimer=null;handoff=null;}
 function switchLeader(next){
  const before=leaderRole;
  leaderRole=next;
  if(!match.setRole(next)){leaderRole=before;return false;}
  prepared=null;clearHandoff();localProposal=null;remoteProposal=null;clearGrant();onPartyNotice?.({kind:'remove',slot:'suggestion'});
  showPlayers(remoteIdentity);repaint();
  status(next==='host'?'You are now the party host.':'Your friend is now the party host.');
  return true;
 }
 function armHandoff(id,phase){
  clearTimeout(handoffTimer);handoff={id,phase};repaint();
  handoffTimer=setTimeout(()=>{
   if(handoff?.id!==id)return;
   sendLobby('handoff-cancel',{id});clearHandoff();repaint();status('The host transfer timed out. Try again.');
  },8000);
 }
 function handleLobby(m,channel){
  if(typeof m?.op!=='string'||!m.op.startsWith('lobby-'))return false;
  const op=m.op.slice(6);
  if(op==='policy'){
   if(leaderRole==='guest'&&!handoff&&['host','both'].includes(m.value)){
    lobbyPolicy=m.value;if(m.value==='host')localProposal=null;repaint();
   }
   return true;
  }
  if(!validId(m.id))return true;
  if(op==='handoff'){
   if(leaderRole==='guest'&&!roomBusy()){
    armHandoff(m.id,'accepted');sendLobby('handoff-ack',{id:m.id});
   }else sendLobby('handoff-cancel',{id:m.id});
  }else if(op==='handoff-ack'&&handoff?.id===m.id&&handoff.phase==='request'&&leaderRole==='host'){
   sendLobby('handoff-commit',{id:m.id});switchLeader('guest');
  }else if(op==='handoff-commit'&&handoff?.id===m.id&&handoff.phase==='accepted'&&leaderRole==='guest'){
   switchLeader('host');
  }else if(op==='handoff-cancel'&&handoff?.id===m.id){
   clearHandoff();repaint();status('Host transfer cancelled. The party is still connected.');
  }else if(op==='suggest'&&leaderRole==='host'&&lobbyPolicy==='both'&&!roomBusy()){
   if(typeof m.title==='string'&&m.title.trim()&&m.title.length<=120&&['easy','normal','hard','expert'].includes(m.level)){
    remoteProposal={id:m.id,title:m.title.trim(),level:m.level};
    onPartyNotice?.({kind:'suggestion',title:remoteProposal.title,from:remoteIdentity?.name});repaint();
   }
  }else if(op==='dismiss'&&leaderRole==='guest'&&localProposal?.id===m.id){
   localProposal=null;repaint();status('The host dismissed your suggestion.');
  }else if(op==='grant'&&leaderRole==='guest'&&lobbyPolicy==='both'&&localProposal?.id===m.id&&!roomBusy()){
   grant=m.id;armGrant(m.id);
   const {trackId,level}=localProposal;
   void action(async()=>{
    try{if(!await offerRoomTrack(false,{trackId,level,proposalId:m.id}))throw Error('The suggested song is no longer available.');}
    catch(error){if(channel===chosen){sendLobby('proposal-failed',{id:m.id});clearGrant();repaint();}throw error;}
   });
  }else if(op==='proposal-failed'&&grant===m.id){
   clearGrant();repaint();status('The suggested song could not be used. The party is still connected.');
  }else if(op==='proposal-loaded'&&leaderRole==='guest'&&grant===m.id&&awaitingGuest&&m.key===offeredMapKey){
   peerHasMap=true;
   awaitingGuest=false;offeredMapKey=null;clearGrant();localProposal=null;
   q('roomMatch').hidden=false;match.loaded();repaint();status('Ready: '+map.title+'.');
  }
  return true;
 }

 let remoteIdentity=null,lastParty='',roomState={},preparing=false,offering=false,awaitingGuest=false,pendingOffer=null,offeredMapKey=null,peerHasMap=false;
 let waitingLobby=false,lobbyTimer=null,sendingReplay=false,gotOpponentReplay=false,roundGeneration=0;
 let chosen=null;
 const connected=()=>chosen?.readyState==='open';
 const chatRoot=q('roomChat');
 const chat=chatRoot?mountLobbyChat(chatRoot,{isConnected:connected,getLocalName:()=>getNickname(),
  getRemoteName:()=>remoteIdentity?.name,send:packet=>chosen.send(JSON.stringify(packet))}):null;
 function showReadiness(){
  for(const [id,hasMap,ready,difficulty,done] of [
   ['roomPlayerLocal',Boolean(map),roomState.local,roomState.difficulty,roomState.localDone],
   ['roomPlayerRemote',peerHasMap||Boolean(map&&!awaitingGuest&&roomState.remote),Boolean(map&&!awaitingGuest&&roomState.remote),map?roomState.opponentDifficulty:null,roomState.remoteDone]]){
   const state=q(id)?.querySelector('[data-player-ready]');
   if(!state)continue;
   const level=hasMap&&difficulty?map?.difficulties?.[difficulty]||difficulty:'';
   const label=!hasMap?'No map':roomState.running?(done?'Finished':'Playing'):ready?'Ready':'Has map · Not ready';
   const text=level?label+' · '+level:label;
   state.dataset.readiness=hasMap?(ready||roomState.running?'ready':'has-map'):'no-map';
   if(state.textContent!==text)state.textContent=text;
  }
 }

 const roomBusy=()=>Boolean(roomState.running||roomState.busy||preparing||offering||awaitingGuest||pendingOffer||receiveBusy||grant||handoff||exchange?.busy());
 function publishParty(){
  const info=connected()&&role?{...(remoteIdentity??roomIdentity('Player','unknown')),role:leaderRole,busy:roomBusy(),connected:true,...(pendingOffer??{})}:null;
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
  renderRoomIdentity(localRow,roomIdentity(getNickname(),roomPlatform()),leaderRole==='host'?'Host · You':'Guest · You');
  renderRoomIdentity(remoteRow,remote??(connected&&chosen?roomIdentity('Player','unknown'):null),leaderRole==='host'?'Guest':'Host');
 }
 const signal=makeRoomSignal(root.dataset.signalEndpoint);
 const relayEnabled=root.dataset.relayEnabled==='true';
 let availableSongs=[],localCopy=null,offerSerial=0;
 let control=null,access=null,timer=null,joinTimer=null,relayTimer=null,relay=null,relayStarting=false,answerStarted=false,offerStarted=false,approvalFailures=0,quickPollUntil=0,answerPublished=false,localOfferCode=null;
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
  if(chatRoot)chatRoot.hidden=true;chat?.setConnected(false);chat?.reset();peerHasMap=false;
  epoch++;roundGeneration++;clearRound();remoteIdentity=null;roomState={};preparing=false;offering=false;awaitingGuest=false;pendingOffer=null;offeredMapKey=null;closeInvite();relay?.close();relay=null;chosen=null;relayStarting=false;answerStarted=false;offerStarted=false;approvalFailures=0;quickPollUntil=0;answerPublished=false;localOfferCode=null;match?.close();match=null;map=null;prepared=null;opponent=null;exchange?.close();peer?.close();exchange=null;peer=null;role=null;
  onPartyNotice?.({kind:'clear'});
  clearGrant();clearHandoff();leaderRole='host';lobbyPolicy='host';localProposal=null;remoteProposal=null;receiveBusy=false;
  selectedKey=null;offerKey=null;receivingKey=null;artwork?.close();artwork=null;selectionCover(null);
  for(const url of covers.values())URL.revokeObjectURL(url);
  covers.clear();refreshCovers();repaint=()=>{};renderSuggestions();
  for(const id of ['roomLobbyControls','roomLobbyPolicy','roomTransferHost','roomProposeTrack'])if(q(id))q(id).hidden=true;
  showPlayers(null);clearDownload();localCopy=null;offerSerial++;availableSongs=[];root.removeAttribute('data-room-connected');
  for(const id of ['roomHost','roomGuest','roomTrackShare','roomTrackOffer','roomMatch'])q(id).hidden=true;
  for(const id of ['roomCodeDisplay','roomCodeInput','roomTrackFile'])q(id).value='';
  q('roomCopyCode').disabled=true;q('roomLibrarySearch').value='';
  q('roomCreate').disabled=!signal;q('roomJoin').disabled=!signal;q('roomUseCode').disabled=false;q('roomSendTrack').disabled=false;q('roomSendPack').disabled=false;
  status('');publishParty();
 }
 function bindChannel(channel,token,viaRelay=false){
    if(token!==epoch){channel.close();return;}
    if(chosen){if(chosen!==channel)channel.close();return;}
    chosen=channel;if(chatRoot)chatRoot.hidden=false;chat?.setConnected(true);
    if(viaRelay)peer?.close();else{relay?.close();relay=null;}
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
    artwork=createLobbyArtworkExchange({send:data=>channel.send(JSON.stringify(data)),onCover:keepCover,allowKey:key=>[remoteProposal?.id,offerKey,receivingKey,selectedKey].includes(key)});
    function updateControls(){
     showReadiness();
     const {difficulty,opponentDifficulty,modifier,local,remote,running,busy,error}=roomState;
     if(difficulty&&map?.charts[difficulty])q('roomMatchDifficulty').value=difficulty;
     q('roomReady').disabled=!map?.charts[difficulty]||roomBusy()||q('roomMatch').hidden;
     q('roomReady').textContent=local?'Not ready':'Ready';
     q('roomReady').setAttribute('aria-pressed',String(Boolean(local)));
     q('roomStart').hidden=leaderRole!=='host';
     q('roomStart').disabled=!(local&&remote)||roomBusy();
     q('roomMatchDifficulty').disabled=roomBusy();
     if(modifierSelect){
      const mode=GAMEPLAY_MODIFIERS[gameplayModifier(modifier??modifierSelect.value)];
      modifierSelect.value=mode.id;modifierSelect.disabled=roomBusy();
      if(modifierDetail)modifierDetail.textContent=mode.description;
     }
     q('roomSendTrack').disabled=roomBusy()||!roomDifficulties(availableSongs.find(t=>t.id===q('roomLibrary').value)).length;
     q('roomSendPack').disabled=roomBusy();
     const leader=leaderRole==='host',open=connected();
     q('roomTrackShare').hidden=!open||(!leader&&lobbyPolicy!=='both');
     if(q('roomLobbyControls'))q('roomLobbyControls').hidden=!open||!leader;
     if(q('roomLobbyPolicy')){q('roomLobbyPolicy').hidden=!open||!leader;q('roomLobbyPolicy').value=lobbyPolicy;q('roomLobbyPolicy').disabled=roomBusy();}
     if(q('roomTransferHost')){q('roomTransferHost').hidden=!open||!leader;q('roomTransferHost').disabled=roomBusy();}
     for(const id of ['roomSendTrack','roomSendPack','roomTrackFile'])q(id).hidden=!leader;
     const fileLabel=root.querySelector('label[for="roomTrackFile"]');if(fileLabel)fileLabel.hidden=!leader;
     if(q('roomProposeTrack')){
      q('roomProposeTrack').hidden=!open||leader||lobbyPolicy!=='both';
      q('roomProposeTrack').disabled=roomBusy()||!roomDifficulties(availableSongs.find(t=>t.id===q('roomLibrary').value)).length;
      q('roomProposeTrack').textContent=localProposal?'Update suggestion':'Suggest song';
     }
     renderSuggestions();
     const remoteLabel=opponentDifficulty&&map?.charts[opponentDifficulty]?(map.difficulties[opponentDifficulty]||opponentDifficulty):'';
     if(q('roomOpponentDifficulty'))q('roomOpponentDifficulty').textContent=remoteLabel||'Not selected';
     q('roomMatchStatus').textContent=error||(running?(waitingLobby?'Waiting for the round to finish.':'Match started.'):preparing?'Preparing your chart…':busy?'Synchronizing…':
      remote?('Opponent is ready'+(remoteLabel?` on ${remoteLabel}`:'')+'.'):
      remoteLabel?`Opponent selected ${remoteLabel}. Waiting for readiness.`:'Waiting for opponent to ready up.');
     publishParty();
    }
    repaint=updateControls;
    match=createRoomMatch({party:true,role:leaderRole,send:data=>channel.send(JSON.stringify(data)),waitWritable:()=>waitWritable(channel),
    onReplay:replay=>{gotOpponentReplay=true;onPeerReplay?.(replay);settleLobby();},
    onAbort(info){prepared=null;opponent=null;onPeerProgress?.(null);onPeerAbort?.(info);},
    onLoaded(){
     awaitingGuest=false;peerHasMap=true;offeredMapKey=null;clearGrant();
     q('roomMatch').hidden=false;updateControls();
    },onChange(state){
     const stopped=roomState.running&&!state.running;
     roomState=state;
     if(stopped){roundGeneration++;clearRound();prepared=null;}
     updateControls();settleLobby();
    },onStart({difficulty,opponentDifficulty,modifier,opponentModifier,deadline}){
     onPartyNotice?.({kind:'remove',slot:'offer'});
     onPartyNotice?.({kind:'remove',slot:'suggestion'});
     if(leaderRole==='guest'&&map)onPartyNotice?.({kind:'start',title:map.title,from:remoteIdentity?.name});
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
      {opponentDifficulty,modifier,opponentModifier,kind:selectedMap.kind,trackId:selectedMap.trackId});
     }).catch(error=>{
      if(stillCurrent()){match.abort();status(error.message||'Could not start the round.');}
     });
    },onProgress(snapshot){onPeerProgress?.(snapshot);},onResult(result){if(opponent)opponent.result=result;onPeerResult?.(result);settleLobby();}});
    const dismissHostOffer=message=>{
     peerHasMap=false;
     awaitingGuest=false;offeredMapKey=null;selectedKey=null;clearGrant();refreshCovers();map=null;prepared=null;q('roomMatch').hidden=true;updateControls();
     if(message)status(message);
    };
    exchange=createRoomTrackExchange(channel,{role,party:true,
     canOffer:meta=>!handoff&&(leaderRole==='host'&&!meta.proposalId&&!grant||leaderRole==='guest'&&lobbyPolicy==='both'&&grant&&meta.proposalId===grant),
     allowPeerOffer:meta=>!handoff&&!roomState.running&&!roomState.busy&&!preparing&&!offering&&!awaitingGuest&&!receiveBusy&&
      (leaderRole==='guest'&&!meta.proposalId&&!grant||leaderRole==='host'&&lobbyPolicy==='both'&&grant&&meta.proposalId===grant&&meta.choice?.kind==='duel'&&meta.choice.slot===remoteProposal?.level),
     onControl:m=>{
      if(chat?.receive(m)||artwork?.receive(m)||handleLobby(m,channel))return;
      if(m?.kind==='match'&&m.op==='offer-failed'&&awaitingGuest&&m.key===offeredMapKey){
       dismissHostOffer('Your friend could not use this song. You can choose another without leaving the party.');return;
      }
      if(m?.kind==='match'&&m.op==='identity'&&remoteIdentity&&typeof m.name==='string')setRemote(roomIdentity(m.name,m.platform));
      else if(!identity.receive(m))match?.receive(m);
     },
     onStatus:status,onDecline:()=>dismissHostOffer(),
     onError:error=>disconnected(error.message),
     onOffer(meta){
      if(meta&&roomState.running){exchange.decline();return;}
      if(meta)peerHasMap=true;
      pendingOffer=meta&&!meta.proposalId?{offeredTitle:meta.choice?.title||meta.name,kind:meta.choice?.kind==='coop'?'coop':'duel'}:null;
      if(pendingOffer)onPartyNotice?.({kind:'offer',from:remoteIdentity?.name,title:pendingOffer.offeredTitle,mode:pendingOffer.kind});
      else onPartyNotice?.({kind:'remove',slot:'offer'});
      offerKey=meta?.choice?.key??null;
      if(meta&&meta.proposalId&&grant===meta.proposalId){clearTimeout(grantTimer);grantTimer=null;}
      refreshCovers();
      const generation=++offerSerial;localCopy=null;
      const accept=q('roomAcceptTrack');
      accept.disabled=false;accept.textContent='Download & use';
      if(meta){q('roomMatch').hidden=true;map=null;prepared=null;opponent=null;clearDownload();}
      q('roomTrackOffer').hidden=!meta||Boolean(meta.proposalId);
      q('roomTrackName').textContent=meta?meta.choice?`${meta.choice.title} · ${meta.choice.slot.toUpperCase()}`:`${meta.name} · ${(meta.size/1048576).toFixed(2)} MiB`:'';
      updateControls();
      if(!meta)return;
      const acceptGranted=()=>{
       if(!meta.proposalId||grant!==meta.proposalId)return;
       receiveBusy=true;receivingKey=meta.choice?.key??null;
       if(!exchange.useLocal(localCopy))exchange.accept();
       repaint();
      };
      if(!meta.choice||!findRoomTrack){acceptGranted();return;}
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
         accept.disabled=false;acceptGranted();
        }
       }
      })().catch(()=>{});
     },
     onTrack(blob,meta,localMap=null){
      receiveBusy=true;updateControls();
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
        receiveBusy=false;receivingKey=null;clearGrant();repaint();
        status(error.message||'This song could not be used. The party is still connected.');
        return;
       }
       if(current!==epoch)return;
       selectedKey=key;receivingKey=null;refreshCovers();
       peerHasMap=true;
       map={...received,kind:meta.choice?.kind==='coop'?'coop':'duel',trackId:meta.choice?.trackId||''};
       const level=renderMap(meta.choice?.slot);
       match.select(key,level,Object.keys(map.charts));
       receiveBusy=false;
       if(meta.proposalId&&leaderRole==='host'){
        remoteProposal=null;clearGrant();awaitingGuest=true;offeredMapKey=key;
        sendLobby('proposal-loaded',{id:meta.proposalId,key});
       }else{q('roomMatch').hidden=false;match.loaded();}
       updateControls();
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
    availableSongs=listTracks();renderRoomSongs();updateControls();
    channel.addEventListener('close',()=>disconnected('Disconnected. Create or join a new room to reconnect.'),{once:true});
 }
 function watchTransport(channel,token,viaRelay=false){
  const valid=()=>token===epoch&&!chosen&&channel.readyState==='open';
  if(role==='host'){
   const decide=()=>{
    if(!valid()){if(chosen&&chosen!==channel)channel.close();return;}
    try{channel.send(JSON.stringify({kind:'match',op:'transport-selected'}));}
    catch{channel.close();return;}
    bindChannel(channel,token,viaRelay);
   };
   const open=()=>{if(viaRelay)setTimeout(decide,600);else decide();};
   if(channel.readyState==='open')open();else channel.addEventListener('open',open,{once:true});
   return;
  }
  let selected=false;
  const connect=()=>{
   if(!selected||!valid())return;
   channel.removeEventListener('message',select);
   bindChannel(channel,token,viaRelay);
  };
  const select=event=>{
   if(typeof event.data!=='string')return;
   let message;try{message=JSON.parse(event.data);}catch{return;}
   if(message?.kind==='match'&&message.op==='transport-selected'){selected=true;connect();}
  };
  channel.addEventListener('message',select);
  channel.addEventListener('open',connect,{once:true});
 }
 function startRelayIfNoDirectCandidates(offer,answer){
  if(!relayEnabled||!access||chosen||relayStarting)return;
  try{
   if(hasLocalCandidates(decodeRoomCode(offer,'offer'))||hasLocalCandidates(decodeRoomCode(answer,'answer')))return;
  }catch{return;}
  clearTimeout(relayTimer);relayTimer=null;
  void action(()=>startRelay(true));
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
   status('Trying a fallback while the direct connection continues…');
   const candidate=createEncryptedRoomRelay(root.dataset.signalEndpoint,{...sessionFields(),role});
   relay=candidate;
   watchTransport(candidate,token,true);
   candidate.addEventListener('close',()=>{
    if(token===epoch&&!chosen){relay=null;relayStarting=false;status('Fallback unavailable. Still trying the direct connection.');}
   },{once:true});
  }catch(error){if(token===epoch){relayStarting=false;throw error;}}
 }
 function newPeer(nextRole){
  close();role=nextRole;leaderRole=nextRole;showPlayers(null);
  const token=epoch;
  peer=makePeer({
   internetDiscovery:true,allowRelayFallback:relayEnabled,
   onChannel(channel){watchTransport(channel,token);},
   onState(value){
    if(token!==epoch||chosen)return;
    if(value==='connecting'&&!chosen)status('Connecting directly…');
    if(value==='failed'){
     if(relayEnabled&&access&&(answerPublished||answerStarted))void action(()=>startRelay(true));
     else if(!relayEnabled){close();status('Your networks could not connect directly. Create or join a new room to retry.');}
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
   if(token!==epoch||!access||!control||chosen)return;
   const update=await signal('status',sessionFields(),control.signal);
   if(token!==epoch||!access)return;
   if(relayEnabled&&update.relay&&!relayStarting)void action(()=>startRelay(false));
   if(role==='host'){
    if(update.pending&&!answerStarted){
     quickPollUntil=performance.now()+10000;
     try{await signal('approve',sessionFields(),control.signal);}
     catch(error){
      if(token!==epoch||!access||!control||chosen)return;
      if(++approvalFailures>=3)throw error;
      status('Connecting your guest. Retrying…');poll();return;
     }
     if(token!==epoch||!access||!control||chosen)return;
     approvalFailures=0;
     status('Your guest joined. Connecting…');
     poll();return;
    }
    if(update.answer&&!answerStarted){
     answerStarted=true;scheduleRelay();startRelayIfNoDirectCandidates(localOfferCode,update.answer);
     try{await peer.accept(update.answer);}catch(error){if(!relayEnabled)throw error;await startRelay(true);}

     if(token===epoch&&access&&!relayStarting&&q('roomStatus').textContent!=='Connecting directly…'&&!q('roomStatus').textContent.startsWith('Your networks could not connect'))status('Connecting directly…');
     if(relayEnabled&&!chosen&&access)poll();
     return;
    }
   }else if(update.offer&&!offerStarted){
    offerStarted=true;
    status('Preparing the direct connection…');
    let answer;try{answer=await peer.join(update.offer);}catch(error){if(!relayEnabled)throw error;await startRelay(true);return;}
    if(token!==epoch||!access)return;
    try{await signal('answer',{...sessionFields(),answer},control.signal);}
    catch(error){if(token!==epoch||chosen)return;throw error;}
    answerPublished=true;scheduleRelay();startRelayIfNoDirectCandidates(update.offer,answer);
    if(token===epoch&&access&&!relayStarting&&q('roomStatus').textContent!=='Connecting directly…'&&!q('roomStatus').textContent.startsWith('Your networks could not connect'))status('Connecting directly…');
    if(relayEnabled&&!chosen&&access)poll();
    return;
   }
   poll();
   },{terminal:true});
  },performance.now()<quickPollUntil?800:1800);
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
   localOfferCode=offer;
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
  q('roomUseCode').disabled=true;control=new AbortController();quickPollUntil=performance.now()+10000;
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
  if(q('roomMatchMeta')){
   const seconds=Math.round(map.buffer.duration),length=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
   const count=Object.keys(map.charts).length;
   q('roomMatchMeta').textContent=[map.artist,length,count+(count===1?' difficulty':' difficulties')].filter(Boolean).join(' · ');
  }
  if(q('roomMatchMode'))q('roomMatchMode').textContent=map.kind==='coop'?'CAMPAIGN CO-OP':'DUEL · 1V1';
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
  selectionCover(track);repaint();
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
 async function offerRoomTrack(fromFile,{kind='duel',trackId=q('roomLibrary').value,level=q('roomPickDifficulty').value,proposalId}={}){
  const fromGrant=Boolean(proposalId&&leaderRole==='guest'&&grant===proposalId&&!fromFile&&kind==='duel');
  if(!connected()||(!fromGrant&&leaderRole!=='host')||!exchange||!match)throw Error('Only the connected host can pick a song.');
  if(fromGrant?(roomState.running||roomState.busy||preparing||offering||awaitingGuest||receiveBusy||handoff||exchange.busy()):roomBusy())throw Error('Finish the current round or song offer first.');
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
   if(token!==epoch||!connected()||(fromGrant&&grant!==proposalId))return false;
   const choice=identity?{...identity,key,kind,...(source.setKey?{setKey:source.setKey}:{})}:null;
   exchange.offer(file,choice,{proposalId});
   selectedKey=key;refreshCovers();sendArtwork(key,source?.track);
   awaitingGuest=true;peerHasMap=false;offeredMapKey=key;clearRound();
   q('roomMatch').hidden=true;map={...verified,kind,trackId:identity?.trackId||''};prepared=null;opponent=null;
   const requested=renderMap(level);
   match.select(key,requested,Object.keys(map.charts));
   return true;
  }finally{if(token===epoch){offering=false;renderRoomDifficulty();q('roomSendPack').disabled=roomBusy();publishParty();}}
 }
 if(q('roomLobbyPolicy'))q('roomLobbyPolicy').onchange=()=>void action(()=>{
  const next=q('roomLobbyPolicy').value;
  if(leaderRole!=='host'||roomBusy()||!['host','both'].includes(next)){repaint();return;}
  lobbyPolicy=next;if(next==='host'){remoteProposal=null;onPartyNotice?.({kind:'remove',slot:'suggestion'});}
  sendLobby('policy',{value:next});repaint();
 });
 if(q('roomTransferHost'))q('roomTransferHost').onclick=()=>void action(()=>{
  if(!connected()||leaderRole!=='host'||roomBusy())return;
  const id=crypto.randomUUID();armHandoff(id,'request');sendLobby('handoff',{id});status('Transferring party host…');
 });
 if(q('roomProposeTrack'))q('roomProposeTrack').onclick=()=>void action(()=>{
  if(!connected()||leaderRole!=='guest'||lobbyPolicy!=='both'||roomBusy())return;
  const track=availableSongs.find(t=>t.id===q('roomLibrary').value),level=q('roomPickDifficulty').value;
  if(!roomDifficulties(track).includes(level))return;
  const id=crypto.randomUUID(),title=String(track.title).trim().slice(0,120)||'Untitled song';
  localProposal={id,trackId:track.id,level};sendLobby('suggest',{id,title,level});sendArtwork(id,track);repaint();
  status('Suggestion sent. The host chooses whether to use it.');
 });
 q('roomSendTrack').onclick=()=>void action(()=>offerRoomTrack(false));
 q('roomSendPack').onclick=()=>void action(()=>offerRoomTrack(true));
 q('roomMatchDifficulty').onchange=()=>{
  if(!match||!map||roomBusy())return;
  prepared=null;match.configure(q('roomMatchDifficulty').value);
 };
 if(modifierSelect)modifierSelect.onchange=()=>{
  if(match&&map&&!roomBusy())match.configureModifier?.(gameplayModifier(modifierSelect.value));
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
    preparing=false;repaint();
   }
  }
 });
 q('roomStart').onclick=()=>{if(leaderRole==='host'&&!roomBusy())match?.schedule();};
 q('roomAcceptTrack').onclick=()=>void action(()=>{if(!pendingOffer)return;receiveBusy=true;receivingKey=offerKey;if(!exchange.useLocal(localCopy))exchange.accept();repaint();});
 q('roomDeclineTrack').onclick=()=>void action(()=>{peerHasMap=false;exchange.decline();});
 q('roomLeave').onclick=close;
 globalThis.addEventListener?.('pagehide',close);
 return {close,returnToLobby,isConnected:connected,
  acceptPartyNotice(){
   const accept=q('roomAcceptTrack');
   if(!connected()||!pendingOffer||!accept||q('roomTrackOffer').hidden||accept.disabled)return false;
   accept.click();return true;
  },
  hasSuggestion(){return Boolean(remoteProposal&&leaderRole==='host'&&lobbyPolicy==='both');},
  refreshLibrary(){if(connected()){availableSongs=listTracks();renderRoomSongs();}},
  offerCampaignTrack:(id,level)=>action(()=>offerRoomTrack(false,{kind:'coop',trackId:id,level})),
  updateIdentity(){
   if(!connected())return;
   const self=roomIdentity(getNickname(),roomPlatform());
   try{chosen.send(JSON.stringify({kind:'match',op:'identity',...self}));}catch{}
   showPlayers(remoteIdentity);
  }
 };
}
