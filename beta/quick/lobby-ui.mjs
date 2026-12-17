import { presenceInviteCode } from "../../runtime/discord-presence.mjs?v=lobby-link";
import {lobbyGameModeChange,VR_PLAYER_LIMIT} from "../group/match/lobby-game-mode.mjs";
import {mountLobbyVR} from "./lobby-vr.mjs?v=discord-presence";
import {rememberMultiplayerNickname} from "../../runtime/multiplayer-nickname.mjs";
import {highStakesWearLabel} from "../../runtime/campaign-economy.mjs?v=971";
import {gearAvailability} from "../../runtime/campaign-gear-ui.mjs?v=900";
import {localCoopProfileKey,readCoopCheckpoint,saveCoopCheckpoint,listCoopCheckpoints} from "../group/match/coop-checkpoint.mjs?v=hero-multi-preview";
import {roguePerk,roguePerkDescription} from "../../runtime/rogue-intermission.mjs?v=billie-shields";
import {mountCampaignActiveEffects} from "../../runtime/campaign-active-effects.mjs?v=968";
import {mountCoopRoomChat} from "./coop-room-chat.mjs?v=viewport-dock";
import {createRoomTabGuard} from "./room-tab-guard.mjs?v=880";
import {createBossCinematic} from "../../runtime/boss-cinematic-872.mjs?v=916";
import {BOSS_TRACK} from "../../runtime/campaign-procedural-872.mjs?v=892";
import {BOSS_RIVAL,BOSS_NAME,bossChallenge,coopBossRivalSkill} from "../../runtime/campaign-route-871.mjs?v=coop-purrgath-1048";
import { practiceSpecialty } from "../group/match/practice-patterns.mjs?v=billie-shields";
import { PLAYER_PLACES, ROOM_CAPACITY, isPlayerPlace } from "../group/match/room-places.mjs?v=839";
import {cleanInviteHost, inviteFragment, parseRoomInvite} from "../../invite/room-link.mjs?v=839";
import {cleanBuild,compareBuild,lobbyBuildStatus,publishedLobbyBuild,readLobbyBuild} from "../group/match/lobby-build.mjs?v=795";
import {preferredLobbyDifficulty} from "./lobby-difficulty.mjs?v=781";
import {createGroupMatch,DIFFICULTIES,GROUP_QUEUE_LIMIT,PRACTICE_BOT_STRENGTHS,campaignTeamResults,roundScoreboard} from "../group/match/group-match.mjs?v=coop-purrgath-1048";
export {campaignTeamResults,roundScoreboard};
import {createGroupTrackTransfer} from "./group-track-transfer.mjs?v=766";

import {mountPlaylistDrag} from "./lobby-drag.mjs?v=814";
import {currentNextTrack,previewSource,previewVolume} from "./results-next.mjs?v=841";
import {createLobbyAudio} from "./lobby-audio.mjs?v=944";
import {createCoopLobbyMusic} from "./coop-lobby-music.mjs?v=944";

const el=id=>document.getElementById(id);
const CONNECT_WAIT=12_000;
export function mountGroupBeta(bridge){
  const panel=el("groupBetaPanel");
  if(!panel||!bridge.createTransport)return;
  const form=el("groupBetaJoin"), create=el("roomCreate"), join=el("groupBetaJoinButton"),
    name=el("groupBetaName"), ready=el("groupBetaReady"), difficulty=el("groupBetaDifficulty"),
    search=el("groupSongSearch"), library=el("groupSongList"), playlist=el("groupSongQueue"),
    share=el("groupShareStatus"), retry=el("groupRequestTrack"), dialog=el("groupDownloadDialog"), start=el("groupBetaStart"), link=el("groupBetaInvite"), leave=el("groupBetaLeave"), status=el("groupBetaStatus"),
    cancelReady=el("groupCancelReady"), difficultyHelp=el("groupDifficultyHelp"), difficultyLegend=el("groupDifficultyLegend"), difficultyNote=el("groupDifficultyNote"), readyHelp=el("groupReadyHelp"),
    modeBar=el("groupRoomModes"), ffa=el("groupModeFfa"), coop=el("groupModeCoop"),
    profilePanel=el("groupCampaignProfile"), profileButton=el("groupCampaignChooseProfile"), stagePicker=el("groupCampaignStage"),
    rosterList=el("groupBetaRoster"), waiting=el("groupBetaWaiting"), room=el("groupBetaRoom"), inviteRow=el("groupBetaInviteRow"), copyInvite=el("groupBetaCopy"), refreshInvite=el("groupBetaRefresh"), inviteHint=el("groupBetaInviteHint"),
    trackField=el("groupTrackField"), title=el("groupTrackName"), selectedArtwork=el("groupSelectedArtwork"), multiplayer=panel.closest("#multiplayerView");
  const menu=panel.closest("main");
  const roomShop=el("groupMedalShop");
  let shopSession=null;
  function releaseRoomShop(session=shopSession){
    if(!session||session!==shopSession)return;
    shopSession=null;
    coordinator?.setShopOpen?.(false);
  }
  if(roomShop)roomShop.onclick=()=>{
    if(shopSession||lastView?.phase!=="lobby"||!coordinator?.setShopOpen?.(true))return;
    const session={};shopSession=session;
    const valid=()=>shopSession===session&&lastView?.phase==="lobby";
    const own=lastView.members.find(row=>row.seat===seat);
    if(!bridge.openRoomShop?.({profileId:selectedProfile?.id,returnTo:roomShop,valid,roomNickname:own?.name,onClose:()=>releaseRoomShop(session)}))
      releaseRoomShop(session);
  };
  const decisionDialog=el("groupRoomDecision");
  let settleDecision=null;
  function finishDecision(accepted){
    const settle=settleDecision;
    if(!settle)return;
    settleDecision=null;
    if(decisionDialog.open)decisionDialog.close();
    settle(accepted);
  }
  function askRoomDecision({heading,body,button,subject=""}){
    if(!decisionDialog||settleDecision||document.querySelector("dialog:modal"))return Promise.resolve(false);
    el("groupDecisionTitle").textContent=heading;
    el("groupDecisionBody").textContent=body;
    const name=el("groupDecisionSubject");
    name.textContent=subject;
    name.hidden=!subject;
    el("groupDecisionAccept").textContent=button;
    return new Promise(resolve=>{
      settleDecision=resolve;
      try{
        decisionDialog.showModal();
        el("groupDecisionCancel").focus({preventScroll:true});
      }catch{finishDecision(false);}
    });
  }
  if(decisionDialog){
    el("groupDecisionAccept").onclick=()=>finishDecision(true);
    el("groupDecisionCancel").onclick=()=>finishDecision(false);
    decisionDialog.addEventListener("cancel",event=>{event.preventDefault();finishDecision(false);});
    decisionDialog.addEventListener("keydown",event=>{
      if(event.key!=="Escape"||event.isComposing)return;
      event.preventDefault();event.stopPropagation();finishDecision(false);
    });
    decisionDialog.addEventListener("close",()=>{if(!decisionDialog.open)finishDecision(false);});
  }
  const audioPanel=el("groupLobbyAudio"), audioTitle=el("groupLobbyAudioTitle"), audioOffer=el("groupLobbyAudioOffer"), audioLoad=el("groupLobbyAudioLoad"), audioReset=el("groupLobbyAudioReset"), audioShuffle=el("groupLobbyAudioShuffle"), headerLobbyTrack=el("headerLobbyTrack");
  const lobbyAudio=audioPanel?createLobbyAudio({root:audioPanel,button:el("groupLobbyAudioMute"),status:el("groupLobbyAudioBlocked"),volumeInput:el("groupLobbyVolume"),volumeMirror:el("headerLobbyVolume"),volumeValue:el("groupLobbyVolumeValue"),preferences:()=>bridge.roomVolume?.()??.15}):null;
  const groupCode=/^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/;
  let shared="", sharedCodes="", confirmNickname=null, retryInvite=false, nicknameAccepted=false, autoStartRevision=null, priorSongPermission=null, priorCoHost=null;
  const entryNotice=el("groupExitStatus"), inviteInput=el("groupInviteInput");
  function tellEntry(message){
    const target=entryNotice??el("groupInviteError");
    if(target){target.textContent=message;target.hidden=!message;}
  }
  const inviteCaption=form.querySelector("[data-invite-caption]");
  const localBuild=readLobbyBuild(document);
  const liveBuildCheck=location.hostname==="wuffbeat.org"&&["/","/index.html"].includes(location.pathname);
  const updateWarning=el("groupVersionWarning"), olderList=el("groupOlderBuilds"), updateButton=el("groupVersionReload");
  let sharedInviter="", checkingEntry=false, knownBuild=null, buildCheck=null, roomMadeAt=0, lastMemberCount=0, versionTimer=null;
  function checkBuild(){
    if(!localBuild||!liveBuildCheck)return Promise.resolve(null);
    return buildCheck??=(publishedLobbyBuild(location.href).then(value=>{
      if(value&&(!knownBuild||compareBuild(value,knownBuild)>0))knownBuild=value;
      return knownBuild;
    }).finally(()=>{buildCheck=null;}));
  }
  const actionKey="wuffbeat:lobby-resume-build";
  const createProgress=el("roomCreateProgress"),createProgressLabel=el("roomCreateProgressLabel");
  function paintCreateProgress(label=""){
    if(createProgressLabel&&label)createProgressLabel.textContent=label;
    if(createProgress)createProgress.hidden=!label;
    create.hidden=Boolean(createProgress&&label);
    if(!label)create.disabled=false;
  }
  function forgetCreateResume(){
    try{sessionStorage.removeItem(actionKey);}catch{}
  }
  function updateAddress(version,kind){
    const target=new URL(location.href);
    target.searchParams.set("view","multiplayer");
    target.searchParams.set("wbBuild",version);
    target.searchParams.set("wbReload",String(Date.now()));
    target.hash="";
    if(kind==="join"&&shared){
      const params=new URLSearchParams({group:shared});
      if(sharedInviter)params.set("host",sharedInviter);
      target.hash=params.toString();
    }
    if(kind==="create")try{sessionStorage.setItem(actionKey,version);}catch{}
    location.replace(target.href);
  }
  async function checkLobbyEntry(kind){
    if(!localBuild||!liveBuildCheck)return true;
    create.disabled=true;
    if(kind==="create")paintCreateProgress("Checking for a game update…");
    else tellEntry("Checking for a game update…");
    const current=new URL(location.href), expected=cleanBuild(current.searchParams.get("wbBuild"));
    const found=await checkBuild();
    const version=compareBuild(found,expected)>=0?found:expected;
    if(!version||compareBuild(version,localBuild)<=0)return true;
    if(expected===version){
      if(kind==="join"&&shared){
        const params=new URLSearchParams({group:shared});
        if(sharedInviter)params.set("host",sharedInviter);
        current.hash=params.toString();history.replaceState(history.state,"",current);
      }
      if(kind==="create"){
        forgetCreateResume();paintCreateProgress();
        tellEntry("A game update is available, but this tab hasn’t loaded it yet. Refresh before creating a room.");
        create.focus({preventScroll:true});
      }else tellEntry("A game update is available, but this tab hasn’t loaded it yet. Refresh before joining.");
      return false;
    }
    if(kind==="create")paintCreateProgress("Loading WuffBeat "+version+"…");
    else tellEntry("Loading WuffBeat "+version+"…");
    updateAddress(version,kind);
    return false;
  }
  function versionStatus(view){
    const rows=(view?.members??[]).filter(row=>!row.bot).map(row=>row.seat===seat?{...row,build:localBuild}:row);
    return lobbyBuildStatus(rows,knownBuild);
  }
  function paintVersionWarning(view){
    const {latest,older,unknown}=versionStatus(view);
    const unverified=localBuild&&performance.now()-roomMadeAt>2200?unknown:[];
    const visible=Boolean(older.length||unverified.length);
    if(updateWarning)updateWarning.hidden=!visible;
    if(olderList){
      const lines=[];
      for(const player of older)lines.push(player.name+" has "+player.build+" Beta. Update to "+latest+" Beta.");
      for(const player of unverified)lines.push(player.name+"’s version could not be verified. Ask them to refresh.");
      const message=lines.join("\n");
      if(olderList.textContent!==message)olderList.textContent=message;
    }
    if(updateButton)updateButton.hidden=!older.some(row=>row.seat===seat);
    return older.length>0;
  }
  if(updateButton)updateButton.onclick=async()=>{
    if(lastView?.phase!=="lobby")return;
    const session=epoch;
    if(!await askRoomDecision({heading:"Update WuffBeat?",body:"You’ll leave this room to load the latest version. You may need a new invite to rejoin.",button:"Leave and update"}))return;
    if(epoch!==session||lastView?.phase!=="lobby")return;
    await disconnect();
    const url=new URL(location.href);
    url.searchParams.set("wbReload",String(Date.now()));
    location.replace(url.href);
  };
  function consumeInvite(){
    const url=new URL(location.href), params=new URLSearchParams(url.hash.slice(1));
    if(params.has("group")){params.delete("group");params.delete("host");url.hash=params.toString();}
    if(url.searchParams.has("group")){url.searchParams.delete("group");url.searchParams.delete("host");}
    url.searchParams.set("view","multiplayer");
    if(url.href!==location.href)history.replaceState(history.state,"",url);
  }
  const roomCodes=new Set();
  let switchingRoom=false;
  function showInvitation(invite){
    if(!invite?.code){
      tellEntry("This invite link is invalid. Ask the host for the full link.");
      return;
    }
    const {code,host:inviter}=invite;
    if(switchingRoom)return;
    if(transport||coordinator){
      if(code.split(".").some(part=>roomCodes.has(part)||shared.split(".").includes(part))){
        consumeInvite();
        const message="You’re already in this room.";
        emit(message);bridge.notify?.(message);
        if(lastView){panel.hidden=false;room.hidden=false;form.hidden=true;}
        return;
      }
      switchingRoom=true;
      emit("Leaving this room and joining the new one…");
      void disconnect().finally(()=>{
        switchingRoom=false;
        showInvitation(invite);
      });
      return;
    }
    if(opening||checkingEntry){tellEntry("A room connection is already in progress.");return;}
    if(!bridge.canEnter()){tellEntry("Leave your current activity before joining a room.");return;}
    bridge.showMultiplayer?.();
    const url=new URL(location.href);
    url.searchParams.set("view","multiplayer");
    url.searchParams.delete("group");url.searchParams.delete("host");
    url.hash=inviteFragment(code,inviter);
    if(url.href!==location.href)history.replaceState(history.state,"",url);
    sharedInviter=inviter;
    if(inviteCaption)inviteCaption.textContent=inviter?"You’ve been invited to join "+inviter+"’s lobby.":"You’ve been invited to a WuffBeat multiplayer room.";
    shared=code;sharedCodes=shared.split(".").join(" / ");
    name.value=bridge.nickname();
    void connect("join",true);
    name.focus({preventScroll:true});
    name.select();
  }
  let transport=null, coordinator=null, roster=[], seat=null, codeValue="", freshCodes=null, renewingInvite=false, opening=false, epoch=0, syncTimer=null, lastView=null, localPick="", localRevision=null, latestProgress=new Map(), latestResults=null, rosterPaint="", openPlayer=null;
  let roomTabStorage,roomTabChannel,releaseRoomTab=null;
  try { roomTabStorage=window.localStorage; } catch {}
  try { roomTabChannel=new BroadcastChannel("wuffbeat:active-room:v1"); } catch {}
  const roomTabGuard=createRoomTabGuard({locks:navigator.locks,storage:roomTabStorage,channel:roomTabChannel,
    focusRoom(){
      window.focus();
      if(lastView&&bridge.canEnter())bridge.showMultiplayer?.();
    }
  });
  const emit=(msg)=>status.textContent=msg;
  let resultsNext=null, startedTrack=null;
  let transfer=null, activeKey=null, pendingDownload=null, offered=new Set(), packing=false, restoring=null, selectedProfile=null, shownMode=null;
  const downloaded=new Map(), queuedSources=new Map(), queuedFiles=new Map();
  let previewTransfer=null, previewKey=null, previewOffer=null, previewRequested=false, previewMessage="";
  const previewOffered=new Set();
  const resolveTrack=id=>downloaded.get(id)??queuedSources.get(id)??bridge.getTrack(id);
  const localLibrary=()=>bridge.listTracks(lastView?.gameMode??"wuffmania");
  const importId=key=>"import:"+key;
  const activeSong=()=>lastView?.queue?.[0];
  const overrideSong=()=>lastView?.queue?.find(row=>row.id===lastView?.previewTrack)??null;
  function setDownloaded(meta,track){
    const id=importId(meta.key);
    if(!downloaded.has(id)&&downloaded.size>=2){
      const keep=new Set([activeSong()?.id,overrideSong()?.id].filter(Boolean));
      const discard=[...downloaded.keys()].find(value=>!keep.has(value))??downloaded.keys().next().value;
      downloaded.delete(discard);
    }
    downloaded.set(id,track);
  }
  const trackNotice=(message,canRetry=false)=>{share.textContent=message;retry.hidden=!canRetry;};
  function keepDownloaded(meta,track,preview=false){
    const session=epoch;
    const ready=saved=>{
      if(session!==epoch)return;
      setDownloaded(meta,saved);
      if(saved.roomSaveIssue)bridge.notify?.("Song available in this session, but not saved. "+saved.roomSaveIssue);
      if(preview&&meta.key===previewKey){previewRequested=false;previewOffer=null;previewMessage="";paint();}
      if(!preview&&activeKey===meta.key){trackNotice("");paint();}
    };
    void Promise.resolve().then(()=>bridge.keepDownload?.(track,meta)??track).then(ready,()=>{
      ready({...track,roomSaveIssue:"This browser could not save the song."});
    });
  }
  function showOffer(offer){
    pendingDownload=offer;
    el("groupDownloadTitle").textContent=offer.meta.title;
    el("groupDownloadSize").textContent=(offer.meta.size/(1024*1024)).toFixed(1)+" MiB";
    if(!dialog.open)dialog.showModal();
  }
  function finishOffer(accepted){
    const value=pendingDownload;pendingDownload=null;
    if(dialog.open)dialog.close();
    if(accepted)value?.accept();
    else {value?.decline();trackNotice("Download declined. You can try again before readying up.",true);}
  }
  dialog.addEventListener("cancel",e=>{e.preventDefault();finishOffer(false);});
  el("groupDownloadAccept").onclick=()=>finishOffer(true);
  el("groupDownloadDecline").onclick=()=>finishOffer(false);
  function routePacket(to,packet,preview=false){
    if(!transport||seat===null||seat===to)return false;
    return transport.send(seat===0?to:0,{protocol:"wuffbeat-group-1",op:preview?"preview-packet":"track-packet",via:seat,to,packet});
  }
  function receiveTransfer(from,m,preview=false){
    const row=preview?overrideSong():activeSong(), channel=preview?previewTransfer:transfer;
    if(!row?.import||lastView?.phase!=="lobby"||!Number.isInteger(m.to)||m.to<0||m.to>3||!m.packet||
       (m.packet.key??m.packet.meta?.key)!==row.import.key)return;
    const source=seat===0?from:m.via;
    const linked=lastView.members?.filter(p=>p.connected&&!p.bot).map(p=>p.seat)??[];
    if(!linked.includes(source)||!linked.includes(m.to)||source===m.to||
       (row.owner!==source&&row.owner!==m.to))return;
    if(m.to!==seat){
      if(seat===0)transport?.send(m.to,{...m,via:source});
      return;
    }
    if(m.packet.protocol==="wuffbeat-group-request-1"&&row.owner===seat)channel?.offer(source,row.import.key);
    else channel?.receive(source,m.packet);
  }
  retry.onclick=()=>{
    const row=activeSong();
    if(row?.import&&routePacket(row.owner,{protocol:"wuffbeat-group-request-1",key:row.import.key})){
      trackNotice("Asking the player to send the song…",true);
    }
  };
  function updateTransfers(view){
    const row=activeSong(), identity=row?.import?.key??null;
    if(activeKey!==identity){
      if(pendingDownload){pendingDownload.decline();pendingDownload=null;if(dialog.open)dialog.close();}
      if(activeKey)for(const p of view.members??[])if(p.seat!==seat&&!p.bot)transfer?.cancelPeer(p.seat);
      activeKey=identity;offered.clear();
      for(const [id,t] of downloaded)if(t?.buffer&&id!==row?.id)delete t.buffer;
      trackNotice(identity&&row.owner!==seat&&!resolveTrack(row.id)?"Waiting for the song offer…":"");
    }
    if(!identity||row.owner!==seat||view.phase!=="lobby")return;
    for(const p of view.members??[]){
      if(p.seat===seat||p.bot||!p.connected||offered.has(p.id))continue;
      if(transfer?.offer(p.seat,identity)){offered.add(p.id);continue;}
      const saved=queuedFiles.get(row.id);
      if(!saved||restoring===identity)continue;
      const session=epoch;restoring=identity;
      void transfer.register(saved,row.import).then(()=>{
        if(session!==epoch||activeKey!==identity)return;
        for(const peer of lastView.members)if(peer.seat!==seat&&!peer.bot&&peer.connected&&!offered.has(peer.id)&&transfer.offer(peer.seat,identity))offered.add(peer.id);
      }).catch(error=>{if(session===epoch)emit(error.message);}).finally(()=>{if(session===epoch&&restoring===identity)restoring=null;});
    }
  }
  const coopMusic=createCoopLobbyMusic({send:(to,packet)=>transport?.send(to,packet)});
  let coopMusicEntered=false, coopMusicTimer=null, coopScan=0, coopImports=null, coopLocalKey=null, coopLocalTrack=null;
  function clearCoopMusic(){
    clearTimeout(coopMusicTimer);coopMusicTimer=null;
    coopMusicEntered=false;coopMusic.reset();++coopScan;coopImports=null;coopLocalKey=null;coopLocalTrack=null;
  }
  function campaignLobbyMusic(view){
    const entering=coopMusic.update(view,seat);
    if(entering){
      coopMusicEntered=true;
      const scan=++coopScan, roomId=view.members.find(row=>row.seat===0)?.id??"";
      void Promise.resolve().then(()=>bridge.coopMusicImports?.(roomId,()=>scan===coopScan)??[]).catch(()=>[]).then(entries=>{
        if(scan!==coopScan)return;
        coopImports=new Map(entries);
        if(lastView)paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));
      });
    }
    const choices=new Map(localLibrary().filter(track=>track.official&&track.id!==BOSS_TRACK&&previewSource(track))
      .map(track=>["official:"+track.id,track]));
    for(const [key,track] of coopImports??[])choices.set(key,track);
    coopMusic.setLibrary(choices,coopImports!==null);
    coopMusic.tick();
    if(coopMusicTimer===null&&view.phase==="lobby")coopMusicTimer=setTimeout(()=>{
      coopMusicTimer=null;
      if(lastView?.mode==="coop")paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));
    },500);
    const key=coopMusic.key(), track=coopMusic.track();
    if(key!==coopLocalKey){
      coopLocalKey=key;coopLocalTrack=null;
    }
    if(!track||track.official)return track;
    if(coopLocalTrack===null){
      coopLocalTrack=false;
      const scan=coopScan;
      void Promise.resolve().then(()=>bridge.loadCoopMusic?.(track)).then(audio=>{
        if(scan!==coopScan||key!==coopLocalKey)return;
        if(audio instanceof Blob)coopLocalTrack={...track,duelAudio:audio};
        if(lastView)paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));
      }).catch(()=>{});
    }
    return coopLocalTrack||null;
  }
  let companionMusicTrack=null;
  function paintLobbyAudio(view,own){
    if(!lobbyAudio)return;
    const campaign=view.mode==="coop";
    if(!campaign&&coopMusicEntered)clearCoopMusic();
    const preview=campaign?null:overrideSong(), row=campaign?null:preview??activeSong(), identity=preview?.import?.key??null;
    if(identity!==previewKey){
      previewOffer?.decline();
      for(const player of view.members??[])if(player.seat!==seat)previewTransfer?.cancelPeer(player.seat);
      previewKey=identity;previewOffer=null;previewRequested=false;previewMessage="";previewOffered.clear();
    }
    const visible=!resultsNext&&!multiplayer.hidden&&!menu?.hidden&&view.phase==="lobby";
    const track=campaign?campaignLobbyMusic(view):resolveTrack(row?.id??view.track);
    companionMusicTrack=visible&&campaign?track:null;
    if(visible)lobbyAudio.update(track);
    else lobbyAudio.stop();
    const text=campaign?(track?.title??"Choosing shared lobby music…"):preview?"Preview: "+preview.title:row?.title??track?.title??"Waiting for a song";
    if(audioTitle.textContent!==text)audioTitle.textContent=text;
    if(headerLobbyTrack&&headerLobbyTrack.textContent!==text){
      headerLobbyTrack.textContent=text;
      headerLobbyTrack.title=text;
    }
    if(audioShuffle){
      audioShuffle.hidden=!(visible&&campaign&&seat===0);
      audioShuffle.disabled=!coopMusic.canShuffle();
    }
    audioReset.hidden=!preview||!own?.canPickSong||view.mode==="coop";
    audioReset.disabled=!visible;
    const missing=Boolean(preview?.import&&!track);
    audioLoad.hidden=!visible||!missing||previewRequested;
    audioLoad.textContent=previewOffer?"Download to listen ("+Math.max(.1,preview.import.size/1048576).toFixed(1)+" MiB)":"Request audio preview";
    audioOffer.textContent=visible&&missing?(previewMessage||"Download to listen and save this song to your library."):"";
    audioOffer.hidden=!audioOffer.textContent;
    if(visible&&identity&&preview.owner===seat&&previewTransfer){
      const file=queuedFiles.get(preview.id), round=epoch;
      const peers=view.members.filter(member=>member.connected&&member.seat!==seat&&!previewOffered.has(member.id));
      for(const peer of peers)previewOffered.add(peer.id);
      if(file&&peers.length)void previewTransfer.register(file,preview.import).then(()=>{
        if(round!==epoch||identity!==previewKey)return;
        for(const peer of peers)previewTransfer?.offer(peer.seat,identity);
      }).catch(()=>{for(const peer of peers)previewOffered.delete(peer.id);});
    }
  }
  if(audioShuffle)audioShuffle.onclick=()=>{
    if(lastView?.mode!=="coop"||lastView.phase!=="lobby"||seat!==0||!coopMusic.shuffle())return;
    paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));
  };
  if(audioReset)audioReset.onclick=()=>coordinator?.choosePreview?.(null);
  if(audioLoad)audioLoad.onclick=()=>{
    const row=overrideSong();if(!row?.import||previewRequested)return;
    previewRequested=true;previewMessage=previewOffer?"Downloading the preview…":"Waiting for the preview offer…";
    if(previewOffer){previewOffer.accept();previewOffer=null;}
    else if(!routePacket(row.owner,{protocol:"wuffbeat-group-request-1",key:row.import.key},true))previewRequested=false;
    else {
      const session=epoch, requested=previewKey;
      setTimeout(()=>{
        if(session!==epoch||requested!==previewKey||!previewRequested||previewOffer||previewMessage!=="Waiting for the preview offer…")return;
        previewRequested=false;previewMessage="Preview offer not received. Try again.";paint();
      },10000);
    }
    paint();
  };
  if(lobbyAudio){
    const observeAudio=new MutationObserver(()=>{if(lastView)paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));});
    for(const element of [multiplayer,menu])if(element)observeAudio.observe(element,{attributes:true,attributeFilter:["hidden"]});
    multiplayer.addEventListener("roomvolumeupdate",()=>{if(lastView)paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));resultsNext?.refresh();});
  }
  const scopeFilter=el("groupSongScope"), sortFilter=el("groupSongSort"), count=el("groupSongCount");
  let libraryKey="", scopeKey="", artworkSerial=0, selectedDifficulty="", selectedArtworkId=null;
  const mapHeading=el("groupMapTitle"), mapSummary=title.closest(".lobby-song-summary");
  const libraryAccess=el("groupReadOnlyLibrary");
  const legacyDifficulty=difficulty.tagName==="SELECT";
  const artworkIds=new WeakMap();
  function trackArtworkId(track){
    if(!track)return 0;
    if(!artworkIds.has(track))artworkIds.set(track,++artworkSerial);
    return artworkIds.get(track);
  }
  function artwork(track){
    const art=document.createElement("span");
    art.className="group-song-art miniart";
    art.setAttribute("aria-hidden","true");
    art.innerHTML='<span class="mini-wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>';
    const image=document.createElement("img");
    image.className="mini-cover-image";
    image.alt="";image.hidden=true;image.draggable=false;image.loading="lazy";image.decoding="async";
    image.onerror=()=>{
      image.hidden=true;
      art.classList.remove("has-cover","has-album-cover");
    };
    art.append(image);
    if(track){
      art.style.setProperty("--c",track.color||"#b68e75");
      bridge.songArtwork?.(art,image,track);
    }
    return art;
  }
  function changeFilters(){
    library.scrollTop=0;
    paint();
  }
  const generator=el("groupGenerateTrack");
  const isSongPicker=()=>lastView?.phase==="lobby"&&lastView.mode!=="coop"&&lastView.members.find(p=>p.seat===seat)?.canPickSong===true;
  const hasSpace=()=>(lastView?.queue?.length??GROUP_QUEUE_LIMIT)<GROUP_QUEUE_LIMIT;
  const canGenerate=()=>isSongPicker()&&hasSpace()&&!lastView.members.find(p=>p.seat===seat)?.ready;
  async function enqueueSong(track,{ask=true,valid=()=>true,before=null}={}){
    const session=epoch;
    const mayAdd=()=>session===epoch&&isSongPicker()&&hasSpace()&&valid();
    if(!mayAdd()||packing)throw Error("You can’t add a song right now. Check your permissions and playlist space.");
    if(track.official){
      if(!coordinator?.editQueue("add",track.id,before?{before}:null))throw Error("The playlist could not be updated.");
      return true;
    }
    if(ask&&!await askRoomDecision({heading:"Share a song with the room?",subject:track.title,body:"Players can download the audio, charts, and cover when the song plays. Only share content you have permission to share.",button:"Share and add"}))return false;
    if(!mayAdd()||packing)return false;
    packing=true;paint();
    try{
      const {file,audioKey,setKey,levels}=await bridge.pack(track);
      if(!mayAdd())return false;
      const savedBytes=[...queuedFiles.values()].reduce((sum,blob)=>sum+blob.size,0);
      if(savedBytes+file.size>64*1024*1024)throw Error("Remove an imported song before adding another large song.");
      const meta=await transfer.register(file,{title:track.title.slice(0,120),audioKey,setKey,levels}), id=importId(meta.key);
      if(!mayAdd())return false;
      const packaged=await bridge.unpack(file,meta);
      if(!mayAdd())return false;
      if(lastView.queue.some(row=>row.id===id)||queuedSources.has(id))throw Error("This song is already in the playlist.");
      queuedSources.set(id,{...packaged,sourceId:track.id});
      queuedFiles.set(id,file);
      if(!coordinator?.editQueue("add",id,before?{...meta,before}:meta)){
        queuedSources.delete(id);queuedFiles.delete(id);
        throw Error("The playlist could not be updated.");
      }
      return true;
    }finally{if(session===epoch){packing=false;paint();}}
  }
  function showGenerator(droppedFile=null,droppedAudio=null){
    if(!canGenerate()||packing||!bridge.openGenerator)return false;
    const session=epoch;
    const roomGameMode=lastView?.gameMode??"wuffmania";
    const valid=()=>session===epoch&&canGenerate()&&(lastView?.gameMode??"wuffmania")===roomGameMode;
    bridge.openGenerator({valid,roomGameMode,droppedFile,droppedAudio,onTrack:(track,active)=>enqueueSong(track,{ask:false,valid:()=>valid()&&active()})});
    return true;
  }
  if(generator){
    generator.onclick=()=>showGenerator();
    generator.addEventListener("wuff:drop-song",event=>{
      if(showGenerator(event.detail.file,event.detail.audio))event.preventDefault();
    });
  }
  const picker=el("groupPlaylistPicker");
  function reorderSong(id,target,after){
    if(!coordinator?.editQueue("move",id,{target,after}))emit("The playlist order could not be updated.");
  }
  function controlsLobby(view, playerSeat=seat){
    return (view?.hostSeat??0)===playerSeat||view?.members.find(p=>p.seat===playerSeat)?.coHost===true;
  }
  function canRemoveSong(id){
    if(!isSongPicker())return false;
    const row=lastView.queue.find(entry=>entry.id===id);
    return Boolean(row&&(controlsLobby(lastView)||row.owner===seat));
  }
  function removeSong(id){
    if(canRemoveSong(id)&&!coordinator?.editQueue("remove",id))emit("The song could not be removed from the playlist.");
  }
  if(picker)mountPlaylistDrag({picker,libraryZone:trackField,playlist,enabled:isSongPicker,canAdd:()=>!packing&&hasSpace(),
    canRemove:canRemoveSong,onRemove:removeSong,
    onAdd:(id,before)=>{const track=localLibrary().find(song=>song.id===id);if(track)void enqueueSong(track,{before}).catch(error=>emit(error.message));},
    onMove:reorderSong
  });
  const measureSongTitle=title=>{
    const text=title?.firstElementChild;
    if(!text)return;
    const labelWidth=text.getBoundingClientRect().width, travel=labelWidth+24;
    title.toggleAttribute("data-overflow",title.clientWidth>0&&labelWidth>title.clientWidth+1);
    title.style.setProperty("--title-travel",travel+"px");
    title.style.setProperty("--title-speed",Math.max(6,travel/23)+"s");
  };
  const titleObserver=typeof ResizeObserver==="function"?new ResizeObserver(entries=>{
    for(const entry of entries)measureSongTitle(entry.target.closest(".group-song-title"));
  }):null;
  function paintSongs(view,own,isHost){
    const rows=view.queue??[], canPick=view.phase==="lobby"&&own?.canPickSong;
    const query=search.value.trim();
    const scopes=[["all","All songs"],["built-in","Built-in"],["my-songs","My songs"],...(bridge.songScopes?.()??[])];
    const nextScopeKey=JSON.stringify(scopes);
    if(scopeFilter&&scopeKey!==nextScopeKey){
      scopeKey=nextScopeKey;
      const selected=scopeFilter.value;
      scopeFilter.replaceChildren(...scopes.map(([value,label])=>new Option(label,value)));
      if(scopes.some(([value])=>value===selected))scopeFilter.value=selected;
    }
    const scope=scopeFilter?.value||"all", sort=sortFilter?.value||"library";
    const inQueue=new Set(rows.map(row=>row.id));
    const localSourceIds=new Set([...queuedSources.entries()].filter(([id])=>inQueue.has(id)).map(([,track])=>track.sourceId));
    const catalog=localLibrary().filter(t=>!inQueue.has(t.id)&&!localSourceIds.has(t.id));
    const entries=bridge.sortSongs?.(catalog,query,scope,sort)??catalog.filter(t=>(t.title+" "+(t.subtitle??"")).toLowerCase().includes(query.toLowerCase())).map(track=>({track}));
    const matches=entries.map(({track,stars})=>({track,grade:bridge.personalSongGrade?.(track),meta:bridge.songMeta?.(track,stars)??(track.official?"Built-in":"Imported")}));

    const estimating=entries.some(row=>row.pending);
    const queueTracks=rows.map(row=>resolveTrack(row.id));
    const queueGrades=rows.map((row,i)=>bridge.personalSongGrade?.(queueTracks[i]??row.id));
    const key=JSON.stringify([rows,view.previewTrack,queueTracks.map(trackArtworkId),queueGrades,canPick,isHost,packing,query,scope,sort,estimating,matches.map(({track,meta,grade})=>[track.id,track.title,meta,trackArtworkId(track),grade])]);
    if(key===libraryKey)return;
    libraryKey=key;
    if(count)count.textContent=estimating?"Estimating difficulty…":matches.length+" of "+catalog.length;
    function songRow(name,actionNodes,highlight=false,sub="",leading=false,track=null,grade=null){
      const li=document.createElement("li"), copy=document.createElement("div"), strong=document.createElement("strong");
      strong.textContent=name;strong.title=name;copy.append(strong);
      if(sub){const tag=document.createElement("small");tag.textContent=sub;copy.append(tag);}
      const badge=grade&&bridge.songGradeBadge?.(grade), gradeNode=badge?document.createElement("span"):null;
      if(gradeNode){
        const label=document.createElement("small");
        gradeNode.className="group-song-grade";
        label.textContent=grade.label;label.setAttribute("aria-hidden","true");
        gradeNode.append(badge,label);
      }
      const grades=gradeNode?[gradeNode]:[];
      if(leading)li.append(...actionNodes,artwork(track),copy,...grades);
      else {
        li.append(artwork(track),copy,...grades,...actionNodes);
        if(highlight)li.dataset.nextSong="";
      }
      return li;
    }
    function action(text,label,onClick,disabled=false){
      const b=document.createElement("button");b.type="button";b.textContent=text;b.title=label;b.setAttribute("aria-label",label);b.disabled=disabled;b.onclick=onClick;return b;
    }
    const visibleIds=new Set(matches.map(({track})=>track.id));
    const previousRows=new Map();
    for(const row of [...library.children]){
      if(visibleIds.has(row.dataset.trackKey))previousRows.set(row.dataset.trackKey,row);
      else row.remove();
    }
    let anchor=library.firstElementChild;
    for(const {track:t,meta,grade} of matches){
      const disabled=!canPick||packing||rows.length>=GROUP_QUEUE_LIMIT;
      const rowKey=JSON.stringify([t.title,meta,grade,trackArtworkId(t),canPick,disabled]);
      let li=previousRows.get(t.id);
      if(!li||li.dataset.renderKey!==rowKey){
        const add=action("+","Add "+t.title+" to playlist",()=>void enqueueSong(t).catch(error=>emit(error.message)),disabled);
        const next=songRow(t.title,canPick?[add]:[],false,meta,true,t,grade);
        if(li)li.replaceChildren(...next.children);
        else li=next;
        li.dataset.trackKey=t.id;li.dataset.renderKey=rowKey;
        if(!disabled)li.dataset.librarySong=t.id;
        else delete li.dataset.librarySong;
      }
      if(li!==anchor)library.insertBefore(li,anchor);
      anchor=li.nextElementSibling;
    }
    el("groupSongEmpty").hidden=matches.length>0&&rows.length<GROUP_QUEUE_LIMIT;
    el("groupSongEmpty").textContent=rows.length>=GROUP_QUEUE_LIMIT?"Playlist full. Remove a song to add another.":query||scope!=="all"?"No matching songs.":"No more songs to add.";
    const focusedGrip=playlist.contains(document.activeElement)?document.activeElement?.closest("[data-queue-grip]")?.closest("li")?.dataset.queueId:null;
    titleObserver?.disconnect();
    playlist.replaceChildren(...rows.map((row,i)=>{
      const controls=[];
      if(canPick&&lobbyAudio&&coordinator?.choosePreview) {
        const active=(view.previewTrack??rows[0]?.id)===row.id;
        const listen=action("▶","Preview "+row.title+" for the room",()=>coordinator.choosePreview(row.id));
        listen.className="group-song-icon group-preview-track-button";
        listen.textContent="";
        listen.setAttribute("aria-pressed",String(active));
        controls.push(listen);
      }
      const removable=canPick&&(isHost||row.owner===seat);
      if(removable){
        const remove=action("","Remove "+row.title+" from playlist",()=>removeSong(row.id));
        remove.className="group-song-icon group-remove-track-button";
        controls.push(remove);
      }
      const li=songRow(row.title,controls,i===0,i===0?"Up next":"",false,queueTracks[i],queueGrades[i]);
      const title=li.querySelector("strong"), moving=document.createElement("span");
      moving.textContent=title.textContent;moving.dataset.repeat=title.textContent;
      title.className="group-song-title";title.replaceChildren(moving);
      if(removable)title.title=row.title+"\nDouble-click to remove from playlist";
      li.dataset.queueId=row.id;
      if(canPick&&(rows.length>1||removable)){
        const grip=action("⠿",rows.length>1?"Reorder "+row.title+" (drag or use arrow keys)":"Drag "+row.title+" back to the library",null);
        grip.dataset.queueGrip="";grip.className="group-queue-grip";
        li.prepend(grip);
      }
      return li;
    }));
    for(const title of playlist.querySelectorAll(".group-song-title")){
      measureSongTitle(title);
      titleObserver?.observe(title);
      titleObserver?.observe(title.firstElementChild);
    }
    if(focusedGrip)Array.from(playlist.children).find(row=>row.dataset.queueId===focusedGrip)?.querySelector("[data-queue-grip]")?.focus({preventScroll:true});
    el("groupQueueEmpty").hidden=rows.length>0;
    el("groupQueueEmpty").textContent=canPick?"Use +, double-click, or drag a song here.":"Waiting for the host to add a song.";
  }
  search.oninput=changeFilters;
  if(scopeFilter)scopeFilter.onchange=changeFilters;
  if(sortFilter){
    sortFilter.onchange=changeFilters;
    sortFilter.addEventListener("catalogupdate",()=>paint());
    sortFilter.addEventListener("ratingsupdate",()=>{if(room&&!room.hidden)paint();});
  }
  const ruleset=el("groupGameRules");
  const rulesButtons=[...ruleset?.querySelectorAll("[data-game-rules]")??[]];
  for(const button of rulesButtons)button.onclick=()=>{
    const game=button.dataset.gameRules, count=Number(button.dataset.frets)||null;
    if(game!==(lastView?.gameMode??"wuffmania")&&lastView?.queue.some(row=>row.import)){
      emit("Remove imported maps from the playlist before changing game modes.");
      return;
    }
    if(!coordinator?.changeGameMode(game,count))emit("The room is not accepting a different game mode.");
  };
  ffa.onclick=()=>coordinator?.changeMode("ffa");
  coop.onclick=()=>coordinator?.changeMode("coop");
  const volatileProfileKeys=new Map();
  function coopProfileKey(profile){
    if(!profile?.id)return null;
    const saved=localCoopProfileKey(profile,roomTabStorage);
    if(saved)return saved;
    if(!volatileProfileKeys.has(profile.id))volatileProfileKeys.set(profile.id,crypto.randomUUID());
    return volatileProfileKeys.get(profile.id);
  }
  let dogRequest=0,pendingProfile=null,roomDog=null,noticedFfaDog=null,requestedFfaDog=null;
  const takenDogs=(view=lastView)=>new Map((view?.members??[]).filter(row=>row.seat!==seat&&!row.bot&&row.dogId)
    .map(row=>[row.dogId,row.name]));
  function clearPendingProfile(){
    if(!pendingProfile)return;
    const pending=pendingProfile;pendingProfile=null;
    clearTimeout(pending.timer);pending.resolve("unavailable");
  }
  function acceptRoomProfile(request,status){
    if(pendingProfile?.request!==request)return;
    const {profile,dogId,key,resolve,timer}=pendingProfile;
    pendingProfile=null;clearTimeout(timer);
    if(status==="accepted"){
      selectedProfile=profile;roomDog=dogId;
      if(profile.draft){
        const saved=localCoopProfileKey(profile,roomTabStorage,()=>key);
        if(!saved)volatileProfileKeys.set(profile.id,key);
      }
    }
    resolve(status);paint();
  }
  function submitRoomProfile(profile,dogId){
    if(pendingProfile||lastView?.mode!=="coop"||lastView.phase!=="lobby")return Promise.resolve("unavailable");
    if(takenDogs().has(dogId))return Promise.resolve("dog-taken");
    return new Promise(resolve=>{
      const request=++dogRequest, key=profile.draft?profile.draft:coopProfileKey(profile);
      const timer=setTimeout(()=>acceptRoomProfile(request,"unavailable"),5000);
      pendingProfile={request,profile,dogId,key,resolve,timer};
      if(!coordinator?.setCampaignAccess(lastView.campaign?profile.collections??[]:profile.stages,dogId,key,request)&&pendingProfile?.request===request)
        acceptRoomProfile(request,"unavailable");
    });
  }
  const pickProfile=()=>bridge.chooseProfile?.({
    gameMode:lastView?.gameMode,claim:submitRoomProfile,taken:takenDogs,
    onProfileRemoved:id=>{
      if(selectedProfile?.id!==id)return;
      selectedProfile=null;roomDog=null;
      coordinator?.setCampaignAccess([],null,null);
      paint();
    },
    groupValid:()=>lastView?.mode==="coop"&&lastView.phase==="lobby"&&
      isPlayerPlace(lastView.members.find(row=>row.seat===seat&&row.connected)?.place),
    roomNickname:lastView?.members.find(row=>row.seat===seat)?.name
  });
  profileButton.onclick=pickProfile;
  const coopControls=el("coopCourseControls"), coopCollection=el("coopCourseCollection"),
    coopStart=el("coopCourseStart"), coopPreview=el("coopCoursePreview");
  const lobbyMedia=document.createElement("div");
  lobbyMedia.className="coop-lobby-media";
  const checkpointPanel=document.createElement("section"), choicePanel=document.createElement("section"), chatPanel=document.createElement("aside");
  checkpointPanel.className=choicePanel.className="rogue-intermission";
  checkpointPanel.hidden=choicePanel.hidden=true;
  const coopChat=mountCoopRoomChat(chatPanel,{send:(to,packet)=>transport?.send(to,packet),onIncoming:bridge.incomingRoomChat,allowShortcut:bridge.allowRoomChatShortcut});
  el("groupCampaignHelp")?.before(checkpointPanel,choicePanel);
  const loadoutWrap=document.createElement("section"), loadoutTitle=document.createElement("h3"), loadoutCards=document.createElement("div"), loadoutCopy=document.createElement("p");
  loadoutTitle.id="coopRunLoadoutTitle";loadoutTitle.textContent="Run loadout";
  loadoutCards.className="rogue-choice-list";loadoutCards.setAttribute("role","group");loadoutCards.setAttribute("aria-labelledby",loadoutTitle.id);
  loadoutWrap.className="rogue-intermission coop-run-loadout";loadoutWrap.append(loadoutTitle,loadoutCards,loadoutCopy);loadoutWrap.hidden=true;
  coopCollection?.parentElement?.before(loadoutWrap);
  const loadoutName=kind=>kind==="none"?"No modifier":kind==="second-chance"?"Second Chance":"High Stakes";
  function labelPerk(button,kind){
    if(!kind)return;
    const badge=document.createElement("span");
    badge.className="rogue-perk-kind";
    badge.textContent=kind[0].toUpperCase()+kind.slice(1);
    button.dataset.perkKind=kind;button.append(badge);
  }
  let loadoutSignature="";
  const confirmLoadout=document.createElement("button"), authorizeLoadout=document.createElement("button"),
    cancelLoadoutBallot=document.createElement("button"), loadoutProgress=document.createElement("p"),
    loadoutActions=document.createElement("div");
  confirmLoadout.type=authorizeLoadout.type=cancelLoadoutBallot.type="button";
  loadoutActions.className="coop-loadout-actions";
  cancelLoadoutBallot.className="secondary";cancelLoadoutBallot.textContent="Cancel vote";
  cancelLoadoutBallot.onclick=()=>coordinator?.cancelLoadoutBallot?.();
  confirmLoadout.className="primary";confirmLoadout.textContent="Confirm run";
  authorizeLoadout.className="secondary";authorizeLoadout.textContent="Offer this perk again";
  loadoutProgress.className="coop-loadout-progress";loadoutProgress.setAttribute("role","status");
  loadoutActions.append(confirmLoadout,cancelLoadoutBallot,authorizeLoadout);
  loadoutWrap.append(loadoutProgress,loadoutActions);
  coopControls?.after(loadoutWrap);
  function paintCoopLoadout(view,{canPick,routeReady}){
    const c=view.campaign, own=view.members.find(row=>row.seat===seat), ballot=c?.loadoutBallot;
    const choosing=view.phase==="lobby"&&Boolean(c?.strategic)&&Boolean(own&&isPlayerPlace(own.place));
    const myUnfundedGear=Boolean(c?.loadout?.funded===false&&c.loadout.owner===own?.coopProfile);
    loadoutWrap.hidden=!choosing||(!ballot&&!canPick&&!myUnfundedGear);
    if(loadoutWrap.hidden)return;
    const level=ballot?.difficulty??c?.baseDifficulty??selectedDifficulty??"normal", length=ballot?.length??c.length??4;
    const picks=ballot?.votes??[], eligible=ballot?.eligible??[], offers=ballot?.offers??[], host=seat===(view.hostSeat??0);
    const myVote=picks.find(row=>row.seat===seat)?.kind, myOffer=offers.find(row=>row.seat===seat)?.kind;
    const canVote=Boolean(ballot&&eligible.includes(seat));
    const name=number=>view.members.find(row=>row.seat===number)?.name??"Player";
    const cards=["none","second-chance","high-stakes"].map(kind=>({kind,
      ownQuote:selectedProfile?bridge.coopLoadoutQuote?.(selectedProfile.id,kind,level,length):null}));
    if(ballot)loadoutTitle.textContent="Run loadout · "+(c.collections.find(row=>row.id===ballot.collection)?.title??"Campaign");
    else loadoutTitle.textContent=c.loadout?"Run loadout · "+loadoutName(c.loadout.kind):"Run loadout";
    loadoutCopy.textContent=ballot?"Offer one perk from your stock, then vote. "+(c.automaticStart?"The campaign starts when everyone votes or 10 seconds after the first vote. ":"")+"Ties are random. Only the winning sponsor uses a perk, when play begins.":
      c.loadout?"The loadout is set for this run.":"Choose a campaign run above to open voting.";
    const waiting=eligible.filter(id=>!picks.some(row=>row.seat===id));
    loadoutProgress.textContent=ballot?(waiting.length?"Waiting for "+waiting.map(name).join(", "):"Everyone has voted."):"";
    const loadoutOutcome=loadoutProgress.textContent;
    paintVoteClock(loadoutProgress,ballot&&c.automaticStart?"loadout:"+ballot.id:null,ballot?.remainingMs,
      loadoutOutcome,"Campaign starts in");
    confirmLoadout.hidden=!host||!ballot||c.automaticStart;
    cancelLoadoutBallot.hidden=!ballot||!canPick;
    confirmLoadout.disabled=!routeReady||!ballot||waiting.length>0;
    confirmLoadout.onclick=()=>{
      if(!coordinator?.setCampaignCourse(ballot.collection,ballot.difficulty))
        emit("The run can’t start. Check everyone’s vote and the offered gear.");
    };
    authorizeLoadout.hidden=Boolean(ballot)||!myUnfundedGear||c.loadoutAuthorized===true;
    authorizeLoadout.onclick=()=>{
      if(!coordinator?.authorizeLoadout?.())emit("This profile needs one of the winning perks in stock.");
    };
    const signature=JSON.stringify([cards,myVote,myOffer,canVote,picks,offers,Boolean(ballot)]);
    if(signature===loadoutSignature)return;
    loadoutSignature=signature;
    const focus=loadoutCards.contains(document.activeElement)?document.activeElement?.dataset.perk:null;
    loadoutCards.replaceChildren(...cards.map(({kind,ownQuote})=>{
      const button=document.createElement("button"), title=document.createElement("strong"), copy=document.createElement("small"), votesText=document.createElement("small");
      button.type="button";button.className="secondary rogue-choice-card";button.dataset.perk=kind;
      button.setAttribute("aria-pressed",String(myVote===kind));
      button.disabled=!canVote||!(ballot.allowed??[]).includes(kind);
      labelPerk(button,kind==="high-stakes"?"risk":kind==="second-chance"?"upgrade":null);
      title.textContent=loadoutName(kind);
      const explanation=kind==="none"?"A defeat ends the run.":kind==="second-chance"?"Retry the first lost duel as a team. If it never triggers, the sponsor keeps it.":"Beat the boss for bonus Medal Points for the sponsor. A win wears the item down. A loss breaks it immediately. Tougher rivals halfway.";
      const offered=offers.filter(row=>row.kind===kind);
      copy.textContent=explanation+(kind==="none"||!ballot?"":offered.length?" Offered by "+offered.map(row=>name(row.seat)).join(", ")+".":" No perk offered yet.");
      const voters=picks.filter(row=>row.kind===kind);
      votesText.className="coop-loadout-voters";
      votesText.textContent=ballot?(voters.length?voters.map(row=>name(row.seat)).join(", "):"No votes yet"):"";
      button.append(title);
      if(kind==="high-stakes"&&ownQuote?.owned>0){
        const lifespan=document.createElement("small");
        lifespan.className="rogue-gear-lifespan";
        lifespan.textContent=highStakesWearLabel(ownQuote.bonusPercent);
        button.append(lifespan);
      }
      button.append(copy,votesText);
      button.onclick=()=>{bridge.unlockRoomAudio?.();if(!coordinator?.voteLoadout(kind))emit("The loadout vote changed. Try again.");};
      const wrapper=document.createElement("div");wrapper.className="rogue-choice-tile";
      const tag=(kind==="none"||ownQuote&&ballot)?gearAvailability(document,{kind:kind==="none"?"standard":kind==="high-stakes"?"risk":"bonus",name:loadoutName(kind),
        owned:ownQuote?.owned??0,onBuy:kind!=="none"?()=>bridge.coopGearQuick?.(selectedProfile.id,kind,level,()=>{loadoutSignature="";paint();}):null}):null;
      wrapper.append(button,...tag?[tag]:[]);
      if(canVote&&kind!=="none"&&(ownQuote?.owned>0||myOffer===kind)){
        const offer=document.createElement("button");offer.type="button";offer.className="secondary coop-loadout-offer";
        offer.textContent=myOffer===kind?"Withdraw offer":"Offer one";
        offer.setAttribute("aria-label",myOffer===kind?"Withdraw your "+loadoutName(kind):"Offer one "+loadoutName(kind)+" from your stock");
        offer.onclick=()=>{
          if(!coordinator?.offerLoadout?.(myOffer===kind?null:kind))emit("Can’t offer this perk right now. Check your stock.");
        };
        wrapper.append(offer);
      }
      return wrapper;
    }));
    if(focus)loadoutCards.querySelector('[data-perk="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});
  }
  const voteClocks=new WeakMap(), campaignResultListeners=new Set();
  let activeResultStatus=null;
  function showCampaignError(message){
    emit(message);
    if(activeResultStatus)activeResultStatus.textContent=message;
  }
  function paintVoteClock(element,key,remainingMs,base,prefix){
    const previous=voteClocks.get(element);
    if(!key||!Number.isFinite(remainingMs)){
      if(previous){clearInterval(previous.timer);voteClocks.delete(element);}
      element.textContent=base;
      return;
    }
    const candidate=performance.now()+Math.min(10_000,Math.max(0,remainingMs));
    if(previous?.key===key){
      previous.deadline=Math.min(previous.deadline,candidate);previous.base=base;previous.render();
      return;
    }
    if(previous)clearInterval(previous.timer);
    const clock={key,deadline:candidate,base,timer:null,render:null};
    const stop=()=>{clearInterval(clock.timer);voteClocks.delete(element);};
    clock.render=()=>{
      if(!element.isConnected){stop();return;}
      const seconds=Math.max(0,Math.ceil((clock.deadline-performance.now())/1000));
      element.textContent=(clock.base?clock.base+" · ":"")+(seconds?prefix+" "+seconds+"s":"Finalizing vote…");
      if(!seconds)clearInterval(clock.timer);
    };
    voteClocks.set(element,clock);
    clock.timer=setInterval(clock.render,180);clock.render();
  }
  function paintPerkChoice(panel,view){
    const c=view?.campaign, decision=c?.loadoutBallot?null:c?.decision, own=view?.members.find(row=>row.seat===seat);
    const eligible=view?.members.filter(row=>row.connected&&isPlayerPlace(row.place))??[];
    const canVote=view?.phase==="lobby"&&Boolean(own?.coopProfile)&&!c?.teamChanged&&isPlayerPlace(own?.place)&&eligible.every(row=>row.coopProfile);
    const level=selectedDifficulty||own?.difficulty||"normal";
    const bossDraft=decision?.kind==="perk"&&decision.options.some(row=>roguePerk(row.id)?.bossOnly);
    const signature=JSON.stringify([c?.runId,decision?.index,decision?.options,decision?.votes,canVote,level,c?.baseDifficulty]);
    if(panel.dataset.key!==signature){
      panel.dataset.key=signature;
      const focus=panel.contains(document.activeElement)?document.activeElement?.dataset.option:null;
      panel.replaceChildren();
      if(decision){
        const heading=document.createElement("h3"), desc=document.createElement("p"), cards=document.createElement("div");
        heading.textContent=bossDraft?"Choose a perk for the boss":"Choose a one-track perk";
        desc.textContent=canVote?"One vote each. Everyone voting starts the next track immediately. Ties are random.":"Waiting for the players to confirm their Campaign profiles.";
        cards.className="rogue-choice-list";
        for(const row of decision.options){
          const button=document.createElement("button"), name=document.createElement("strong"), copy=document.createElement("small"), count=document.createElement("small");
          button.className="secondary rogue-choice-card";button.type="button";button.dataset.option=row.id;button.disabled=!canVote;
          const votes=decision.votes.filter(vote=>vote.id===row.id);
          button.setAttribute("aria-pressed",String(votes.some(vote=>vote.seat===seat)));
          count.textContent=votes.length===1?"1 vote":votes.length+" votes";
          const perk=roguePerk(row.id);if(!perk)continue;
          button.dataset.perk=perk.id;labelPerk(button,perk.kind);name.textContent=perk.label;
          copy.textContent=roguePerkDescription(perk.id,level,bossDraft?c?.baseDifficulty??level:level);
          button.append(name,copy,count);cards.append(button);
          button.onclick=()=>{
            bridge.unlockRoomAudio?.();
            if(!coordinator?.voteCoop(decision.index,decision.kind,row.id))emit("The vote changed. Try again.");
          };
        }
        const status=document.createElement("p");
        status.className="coop-perk-vote-status";
        status.setAttribute("role","status");
        panel.append(heading,desc,cards,status);
        if(focus)cards.querySelector('[data-option="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});
      }
    }
    const status=panel.querySelector(".coop-perk-vote-status");
    if(decision&&status)paintVoteClock(status,c.runId+":"+decision.index,decision.remainingMs,
      decision.votes.length+" / "+eligible.length+" voted","Next track starts in");
    panel.hidden=!decision;
  }
  function mountCampaignResult(container){
    if(!container)return ()=>{};
    const cards=document.createElement("section"),outcome=document.createElement("p"),action=document.createElement("button");
    const fretChoice=document.createElement("div");
    fretChoice.className="wuffhero-fret-choice";
    fretChoice.setAttribute("role","group");fretChoice.setAttribute("aria-label","Next track fret count");
    for(const count of [4,5]){
      const button=document.createElement("button");
      button.type="button";button.className="secondary wuffhero-strum-choice";button.dataset.frets=String(count);button.textContent="Strum "+count+"K";
      button.onclick=()=>{if(!coordinator?.changeGameMode("wuffhero",count))emit("The room is already preparing the next track.");};
      fretChoice.append(button);
    }
    cards.className="rogue-intermission";
    outcome.setAttribute("role","status");
    action.type="button";action.className="primary";
    action.onclick=()=>{
      bridge.unlockRoomAudio?.();
      if(!coordinator?.startRound())outcome.textContent="The room isn’t ready to load this track. Check the players and try again.";
    };
    container.append(fretChoice,cards,outcome,action);
    activeResultStatus=outcome;
    const show=(view)=>{
      const course=view?.campaign, hasChoice=Boolean(course?.decision), active=view?.phase==="lobby";
      paintPerkChoice(cards,view);
      fretChoice.hidden=view?.gameMode!=="wuffhero"||!active;
      for(const button of fretChoice.children){
        const selected=Number(button.dataset.frets)===view?.frets;
        button.setAttribute("aria-pressed",String(selected));
        button.disabled=selected||(view?.hostSeat??0)!==seat;
      }
      const canStart=active&&course?.stage&&!course?.teamChanged&&!course?.loadoutBallot&&controlsLobby(view)&&!versionStatus(view).older.length&&
        view.members.filter(row=>isPlayerPlace(row.place)).every(row=>row.connected&&!row.inShop&&Array.isArray(row.unlockedStages));
      action.hidden=hasChoice||!canStart;
      action.textContent=course?.retryPending?"Retry Track":"Next Track";
      outcome.textContent=hasChoice?"":!active?"Preparing the next track…":course?.teamChanged?"Waiting for both original players.":
        canStart?"":course?.stage?"Waiting for the host to start the next track.":"";
      container.hidden=!hasChoice&&!canStart&&!outcome.textContent;
    };
    campaignResultListeners.add(show);show(lastView);
    return ()=>{
      campaignResultListeners.delete(show);
      if(activeResultStatus===outcome)activeResultStatus=null;
    };
  }
  function paintCoopDecisions(view,controls){
    const c=view.campaign, decision=c?.decision, own=view.members.find(row=>row.seat===seat);
    const candidates=c?.resumable??[], myKey=own?.coopProfile;
    const keys=new Set(view.members.filter(row=>row.connected&&isPlayerPlace(row.place)).map(row=>row.coopProfile));
    const waiting=!c?.collection&&myKey?listCoopCheckpoints(myKey,roomTabStorage,view.gameMode).find(row=>row.founders.some(founder=>!keys.has(founder.key))):null;
    const checkpointSignature=JSON.stringify([candidates,waiting?.id,controls,myKey]);
    if(checkpointPanel.dataset.key!==checkpointSignature){
      checkpointPanel.dataset.key=checkpointSignature;
      checkpointPanel.replaceChildren();
      for(const row of candidates){
        const name=row.founders.filter(founder=>founder.key!==myKey).map(founder=>founder.name).join(" & ");
        const heading=document.createElement("strong"), copy=document.createElement("small"), action=document.createElement("button"), card=document.createElement("div");
        card.className="rogue-choice-card";heading.textContent="Resume with "+name;
        copy.textContent=row.index===row.length-1?"Next: Boss Finale":"Next: Track "+(row.index+1)+"/"+(row.length-1)+" · Boss Finale follows";
        action.type="button";action.className="primary";action.textContent="Resume run";action.disabled=!controls;
        action.onclick=()=>{if(!coordinator?.resumeCoop(row.id))emit("The run can’t be resumed right now. Check that both players are in the room.");};
        card.append(heading,copy,action);checkpointPanel.append(card);
      }
      if(waiting&&!candidates.length){
        const name=waiting.founders.find(founder=>founder.key!==myKey)?.name??"your teammate";
        const text=document.createElement("p");text.textContent="Waiting for "+name+" to resume your saved run. You can play another run without replacing it.";
        checkpointPanel.append(text);
      }
    }
    checkpointPanel.hidden=!c?.strategic||Boolean(c.collection)||!checkpointPanel.childElementCount;
    paintPerkChoice(choicePanel,view);
  }

  const lobbyCast=document.createElement("section"), lobbyRight=document.createElement("div"), lobbyEffects=document.createElement("section");
  const coopActiveEffects=mountCampaignActiveEffects(lobbyEffects,{id:"coopActiveEffectsTitle"});
  lobbyCast.className="campaign-companion-stage";
  lobbyRight.className="coop-lobby-right";
  const lobbyCompanions=bridge.campaignCompanions?.(lobbyCast,()=>({...lobbyAudio?.visualState(),track:companionMusicTrack}));
  const restoreProfile=document.createComment("Campaign profile panel");
  profilePanel.before(restoreProfile);
  let bossCinematic=null, campaignIntro=null;
  function clearCampaignIntro(){
    campaignIntro?.controller.abort();
    campaignIntro?.matchup?.close();
    campaignIntro=null;
    bossCinematic?.update(null);
  }
  function paintCampaignIntro(gate,view){
    if(!gate){clearCampaignIntro();return;}
    lobbyAudio?.stop();
    const key=`${gate.id}:${gate.phase}`;
    const waiting=state=>(state.cast?.players??[]).filter(row=>!state.ready.includes(row.seat)&&row.seat!==seat).map(row=>row.name);
    const returnVote=state=>state.returnVote?{
      proposer:state.cast?.players?.find(row=>row.seat===state.returnVote.proposer)?.name,
      agreed:state.returnVote.yes.length,required:state.required.length,mine:state.returnVote.yes.includes(seat)
    }:null;
    if(campaignIntro?.key===key){
      campaignIntro.gate=gate;
      campaignIntro.matchup?.updateWaiting(waiting(gate));
      campaignIntro.tryPrepared?.();
      campaignIntro.matchup?.updateReturnVote(returnVote(gate));
      for(const listener of campaignIntro.voteListeners)listener({votes:gate.skipped.length,required:gate.skipNeeded});
      if(gate.phase==="intro"&&gate.mode==="boss")bossCinematic?.update(gate);
      return;
    }
    clearCampaignIntro();
    const scene={key,gate,controller:new AbortController(),voteListeners:new Set(),matchup:null};
    campaignIntro=scene;
    if(gate.phase==="intro"&&gate.mode==="boss"){bossCinematic?.update(gate);return;}
    const required=gate.required.includes(seat), boss=gate.mode==="boss";
    const own=gate.cast?.players?.find(row=>row.seat===seat);
    const companions=(gate.cast?.players??[]).map(row=>({id:row.id,
      name:bridge.dogRoster?.find(dog=>dog.id===row.id)?.name??"Stage Dog",player:row.name}));
    const companion=companions.find((row,i)=>gate.cast.players[i].seat===seat)??companions[0];
    const rivals=gate.cast?.rivals??[];
    const send=(action,look)=>campaignIntro===scene&&required&&coordinator?.setBossIntroAction(action,look);
    const automatic=view?.campaign?.automaticStart===true;
    if(gate.phase==="ready"&&automatic&&required){
      let prepared=false, submitted=false;
      scene.tryPrepared=()=>{
        if(prepared&&!submitted&&!scene.gate.returnVote&&campaignIntro===scene){
          submitted=true;
          if(!send("ready",bridge.watchLook?.()))send("prepare-failed");
        }
      };
      void Promise.resolve().then(()=>bridge.prepare(resolveTrack(view.track),own?.difficulty,view)).then(()=>{
        prepared=true;
        scene.tryPrepared();
      }).catch(error=>{
        if(campaignIntro!==scene)return;
        send("prepare-failed");
        showCampaignError(error.message);
      });
    }
    void import("../../runtime/campaign-duel-comic.mjs?v=confirm-return-1046").then(({playCampaignDuelComic,showCampaignMatchup})=>{
      if(campaignIntro!==scene)return;
      const signal=scene.controller.signal;
      if(gate.phase==="intro"){
        let ended=false;
        const finish=()=>{if(!ended){ended=true;send("ended");}};
        return playCampaignDuelComic({companions,rivals,stageIndex:gate.cast?.stageIndex,stageCount:gate.cast?.stageCount,
          runId:gate.cast?.runId,signal,audio:bridge.campaignDuelFoley?.(),subtitleLanguage:bridge.campaignSubtitleLanguage?.(),spectator:!required,voteToSkip:true,onSkip:()=>send("skip"),onEnded:finish,
          skipStatus:{subscribe(listener){
            scene.voteListeners.add(listener);
            listener({votes:scene.gate.skipped.length,required:scene.gate.skipNeeded});
            return ()=>scene.voteListeners.delete(listener);
          }}
        }).then(result=>{if(result!=="aborted")finish();});
      }
      const track=resolveTrack(view?.track), cover=track?artwork(track).querySelector("img:not([hidden])")?.getAttribute("src"):null;
      scene.matchup=showCampaignMatchup({title:track?.title??"Campaign track",cover,
        subtitle:boss?"Take back the beat. Play together to shut down Purrgath’s kibble beam.":undefined,
        difficulty:own?.difficulty,companion,companions,rivals,boss,signal,spectator:!required,autoAdvance:automatic,onReady:()=>send("ready"),
        loadout:gate.cast?.loadout?loadoutName(gate.cast.loadout)+(gate.cast.gearSponsor?.name?" · "+gate.cast.gearSponsor.name:""):null,
        perk:roguePerk(gate.cast?.perk)?.label,
        onCancel(){if(campaignIntro===scene&&required)coordinator?.requestReturnToLobby();},
        onReturnVote(yes){if(campaignIntro===scene&&required)coordinator?.voteReturnToLobby(yes);}
      });
      scene.matchup.updateReturnVote(returnVote(scene.gate));
      scene.matchup.updateWaiting((scene.gate.cast?.players??[]).filter(row=>!scene.gate.ready.includes(row.seat)&&row.seat!==seat).map(row=>row.name));
    }).catch(error=>{
      if(campaignIntro!==scene)return;
      if(gate.phase==="intro")send("ended");
      else emit("The pre-match screen could not load. Rejoin the room and try again.");
      console.warn("Campaign pre-match:",error);
    });
  }
  function paintCampaignLayout(active){
    if(active&&!lobbyMedia.isConnected&&audioPanel&&coopPreview){
      audioPanel.before(lobbyMedia);
      mapSummary?.after(profilePanel);
      lobbyRight.append(coopPreview,lobbyCast,lobbyEffects);
      lobbyMedia.append(audioPanel,lobbyRight);
    }else if(!active&&lobbyMedia.isConnected){
      lobbyMedia.before(audioPanel);
      profilePanel.insertBefore(coopPreview,el("groupCampaignHelp"));
      restoreProfile.after(profilePanel);
      lobbyCompanions?.setRows([]);
      lobbyMedia.remove();
    }
  }
  function paintRivalCourse(view, controls){
    const c=view.campaign, active=view.phase==="lobby", ready=c.stage&&!c.teamChanged&&view.members.some(row=>row.ready);
    paintCoopDecisions(view,controls);
    const myLevel=view.members.find(row=>row.seat===seat)?.difficulty??c.baseDifficulty??"normal";
    const boss=c.stage?.rivals?.includes(BOSS_RIVAL)||Boolean(c.rivalPreview?.includes(BOSS_RIVAL));
    const loadout=c.loadout;
    coopActiveEffects(active&&c.strategic&&c.runStatus==="active"&&c.collection&&!c.teamChanged?{
      coop:true,level:myLevel,perkId:c.stage?.perk,pending:Boolean(c.decision),
      rivalLevels:roguePerk(c.stage?.perk)?.bossOnly?c.baseDifficulty:
        c.stage?.rivalDifficulties?.map((chartLevel,index)=>coopBossRivalSkill(c.stage.rivals?.[index],chartLevel,c.baseDifficulty??c.stage.rivalLevel).difficulty)??myLevel,
      loadout:loadout?.kind,retryUsed:loadout?.used,durableStake:true,stakeActive:c.stage?.stake==="high-stakes",
      bossWindow:boss?bossChallenge(myLevel)?.window:1
    }:null);
    stagePicker.parentElement.hidden=true;
    coopControls.hidden=!controls;
    const available=view.members.filter(row=>row.connected&&isPlayerPlace(row.place));
    const listsReady=available.length>0&&available.every(row=>Array.isArray(row.unlockedStages));
    const routeReady=!c.strategic||available.length>=2&&available.every(row=>row.coopProfile);
    const key=JSON.stringify([c.collections,routeReady]);
    if(coopCollection.dataset.options!==key){
      coopCollection.dataset.options=key;
      const lengths=document.createElement("optgroup"), collections=document.createElement("optgroup");
      lengths.label="Procedural runs";collections.label="Collections";
      for(const row of c.collections){
        const option=new Option(row.title+(row.locked?" (Locked)":""),row.id);
        option.disabled=row.locked||row.procedural&&!routeReady;(row.id.startsWith("route-")?lengths:collections).append(option);
      }
      const placeholder=new Option("Choose a campaign run","");placeholder.disabled=true;
      coopCollection.replaceChildren(placeholder,...[lengths,collections].filter(g=>g.childElementCount));
    }
    const canPick=active&&controls&&listsReady&&!ready;
    paintCoopLoadout(view,{canPick,routeReady});
    if(document.activeElement!==coopCollection||!coopCollection.value)coopCollection.value=c.loadoutBallot?.collection??c.collection??"";
    coopCollection.disabled=!canPick;
    const install=async collection=>{
      if(!collection||!canPick)return;
      const session=epoch;
      const procedural=collection.startsWith("route-");
      const keys=available.slice().sort((a,b)=>a.place-b.place).slice(0,2).map(row=>row.coopProfile);
      const resumable=c.resumable?.some(row=>row.founders.every(founder=>keys.includes(founder.key)));
      const inProgress=c.runStatus==="active"&&!c.teamChanged||Boolean(c.stage)&&!c.runStatus||!c.collection&&resumable;
      if(inProgress&&!c.loadoutBallot){
        const heading="Replace the current run?";
        const body="Starting a new run replaces this duo’s saved checkpoint. Completed runs and rewards stay saved.";
        if(!await askRoomDecision({heading,body,button:"Set up a new run"})){
          coopCollection.value=lastView?.campaign?.collection??"";
          return;
        }
      }
      const latest=lastView;
      if(session!==epoch||latest?.mode!=="coop"||latest.phase!=="lobby"||
        latest.campaign?.collection!==c.collection||latest.campaign?.index!==c.index||
        latest.campaign?.attempts!==c.attempts||(latest.campaign?.stage&&!latest.campaign?.teamChanged&&latest.members.some(row=>row.ready))){
        coopCollection.value=latest?.campaign?.collection??"";
        return;
      }
      const accepted=procedural?coordinator?.setLoadoutBallot(collection,selectedDifficulty||"normal"):
        coordinator?.setCampaignCourse(collection,selectedDifficulty||"normal","none");
      if(!accepted){
        coopCollection.value=c.collection??"";
        emit("The campaign could not be selected. Check the profiles and try again.");
      }
    };
    coopCollection.onchange=()=>void install(coopCollection.value);
    coopStart.hidden=!c.collection;
    coopStart.disabled=!canPick||(c.collection?.startsWith("route-")&&!routeReady);
    coopStart.textContent=c.teamChanged&&!c.runId?"Reset for this team":c.stage||c.runStatus==="active"?"Reset current run":"Set up a new run";
    coopStart.className="secondary";
    coopStart.onclick=()=>void install(c.collection);
    const previewRivals=c.stage?.rivals??c.rivalPreview??[];
    coopPreview.hidden=!previewRivals.length;
    const rivalTrackControl=el("coopCourseTrackControl");
    if(rivalTrackControl)rivalTrackControl.hidden=available.length>2;
    const previewKey=JSON.stringify([c.index,c.stage,previewRivals]);
    if(coopPreview.dataset.key!==previewKey){
      coopPreview.dataset.key=previewKey;
      el("coopCourseStage").textContent=previewRivals.length?(previewRivals.includes(BOSS_RIVAL)?"Boss Finale":"Rival Team · Track "+(c.index+1)+" of "+c.length):"";
      el("coopCourseRivals").replaceChildren(...previewRivals.map((id,index)=>{
        const row=document.createElement("li"), art=document.createElement("span"), text=document.createElement("span"), name=document.createElement("strong");
        art.className="campaign-dog-art";art.dataset.companionArt=id;art.setAttribute("aria-hidden","true");
        name.textContent=id===BOSS_RIVAL?BOSS_NAME:bridge.dogRoster.find(d=>d.id===id)?.name??id;
        text.append(name);
        const chartLevel=c.stage?.rivalDifficulties?.[index];
        const level=coopBossRivalSkill(id,chartLevel,c.baseDifficulty??c.stage?.rivalLevel).difficulty;
        if(level){
          const badge=document.createElement("small");
          badge.textContent=botLevelLabel(level)+(c.stage.rivalModifiers?.[index]==="boss-timing"?" · Tighter timing":"");
          text.append(badge);
        }
        row.append(art,text);return row;
      }));
    }
    el("groupCampaignHelp").textContent=c.loadoutNeedsSponsor?"The winning perk’s sponsor must be here and confirm their offer. Resume with them or choose another run.":
      c.loadoutBallot?c.automaticStart?"The campaign starts when everyone votes, or 10 seconds after the first vote.":"Vote for one run loadout each. Confirming the run locks the result.":c.teamChanged?c.runId?"Waiting for both original players to resume this run.":"The team changed. Restart the run with this lineup.":
      c.decision?"Vote for your next-track perk.":c.runStatus==="failed"?"Run lost. Choose a new run when you’re ready.":c.stage?c.automaticStart?"Choose your difficulty. The host can start the campaign.":"Choose your difficulty, then select Ready up.":c.length&&c.index===c.length?
      "Run complete. Choose your next campaign.":!listsReady?"Every player chooses a Campaign profile first.":
      !routeReady?"Procedural runs need two players with Campaign profiles.":controls?"Choose a run to get started.":"Waiting for the host to choose a campaign run.";
  }
  stagePicker.onchange=()=>{
    if(stagePicker.value&&!coordinator?.editQueue("add",stagePicker.value))emit("Choose a stage unlocked by everyone.");
  };
  function paintCampaign(view,own,canControlLobby){
    const isCoop=view.mode==="coop", activeRoom=view.phase==="lobby", watching=own&&!isPlayerPlace(own.place);
    paintCampaignLayout(Boolean(isCoop&&view.campaign));
    if(isCoop&&view.campaign)lobbyCompanions?.setRows(view.members
      .filter(row=>!row.bot&&row.connected&&isPlayerPlace(row.place)&&Array.isArray(row.unlockedStages)&&row.dogId)
      .sort((a,b)=>a.place-b.place).map(row=>({id:row.id,dogId:row.dogId,player:row.name})));
    modeBar.dataset.mode=isCoop?"coop":"ffa";
    ffa.setAttribute("aria-pressed",String(!isCoop));coop.setAttribute("aria-pressed",String(isCoop));
    for(const button of [ffa,coop])button.disabled=!canControlLobby||!activeRoom;
    el("groupModeHint").textContent=canControlLobby?"Choose how the room plays. The invite link stays the same.":"The host or a co-host chooses how the room plays.";
    profilePanel.hidden=!isCoop;
    el("groupPlaylistPicker").hidden=isCoop;
    if(shownMode!==view.mode){
      shownMode=view.mode;loadoutSignature="";
      selectedProfile=null;roomDog=null;clearPendingProfile();
      if(isCoop&&!watching)queueMicrotask(()=>{if(lastView?.mode==="coop"&&!selectedProfile)pickProfile();});
      else bridge.closeProfile?.();
    }
    if(coopControls)coopControls.hidden=true;
    if(!isCoop){checkpointPanel.hidden=choicePanel.hidden=loadoutWrap.hidden=true;}
    const local=view.members.find(row=>row.seat===seat&&!row.bot);
    if(isCoop||!local?.ready)noticedFfaDog=null;
    else if(local.dogId&&noticedFfaDog!==local.dogId){
      noticedFfaDog=local.dogId;
      const defaultDog=requestedFfaDog;
      if(defaultDog&&local.dogId!==defaultDog)emit("Your usual dog is taken. Playing as "+(bridge.dogRoster?.find(dog=>dog.id===local.dogId)?.name??local.dogId)+" in this room.");
    }
    coopChat.update(view,seat);
    if(watching)bridge.closeProfile?.();
    else bridge.updateProfileDogs?.(takenDogs(view));
    if(coopPreview)coopPreview.hidden=true;
    if(!isCoop)return;
    if(view.campaign&&coopControls){
      profileButton.hidden=Boolean(watching);
      profileButton.disabled=!activeRoom||Boolean(watching);
      profileButton.textContent=selectedProfile?"Change profile":"Choose profile";
      el("groupCampaignProfileName").textContent=watching?"No Campaign profile needed to watch.":selectedProfile?"Your profile: "+selectedProfile.name+(roomDog&&roomDog!==selectedProfile.dogId?" · Room dog: "+(bridge.dogRoster?.find(dog=>dog.id===roomDog)?.name??roomDog):""):"Choose a Campaign profile to play.";
      paintRivalCourse(view,canControlLobby);return;
    }
    const available=view.members.filter(p=>p.connected&&isPlayerPlace(p.place));
    const allProfiles=available.every(p=>Array.isArray(p.unlockedStages));
    const stages=allProfiles?bridge.listStages().filter(t=>available.every(p=>p.unlockedStages.includes(t.id))):[];
    const key=stages.map(t=>t.id).join("|");
    if(stagePicker.dataset.key!==key){
      stagePicker.dataset.key=key;
      stagePicker.replaceChildren(new Option("Choose a stage",""),...stages.map(t=>new Option(t.title,t.id)));
    }
    stagePicker.value=stages.some(t=>t.id===view.track)?view.track:"";
    stagePicker.disabled=!canControlLobby||!activeRoom||!stages.length;
    stagePicker.parentElement.hidden=!canControlLobby;
    profileButton.hidden=Boolean(watching);
    profileButton.disabled=!activeRoom||Boolean(watching);
    profileButton.textContent=selectedProfile?"Change profile":"Choose profile";
    el("groupCampaignProfileName").textContent=watching?"No Campaign profile needed to watch.":selectedProfile?"Your profile: "+selectedProfile.name+(roomDog&&roomDog!==selectedProfile.dogId?" · Room dog: "+(bridge.dogRoster?.find(dog=>dog.id===roomDog)?.name??roomDog):""):"Choose a Campaign profile to play.";
    el("groupCampaignHelp").textContent=view.teamScoring!==true?"Ask the room creator to refresh for the new team scoring.":!allProfiles?"Waiting for "+available.filter(p=>!Array.isArray(p.unlockedStages)).map(p=>p.name).join(", ")+" to choose a profile. Make sure everyone has refreshed.":
      !stages.length?"No stages are unlocked by everyone. Try an earlier profile.":view.track&&!stages.some(t=>t.id===view.track)?"That stage is locked for someone. A host or co-host can choose another stage.":
      canControlLobby?"Only stages unlocked by everyone are listed. Clear with 75% team accuracy.":"The host or a co-host chooses a shared stage. Clear with 75% team accuracy.";
  }
  const number=new Intl.NumberFormat();
  const dogs=el("groupBetaShowDogs");
  const dogsKey="wuffbeat-group-show-dogs";
  let dogsOverride;
  try {
    const saved = localStorage.getItem(dogsKey);
    if (saved === "on" || saved === "off") dogsOverride = saved === "on";
  } catch {}
  const syncDogsToggle=()=>{dogs.checked=dogsOverride ?? (bridge.defaultShowDogs?.() !== false);};
  syncDogsToggle();
  dogs.onchange=()=>{
    dogsOverride=dogs.checked;
    try{localStorage.setItem(dogsKey,dogsOverride?"on":"off");}catch{}
  };
  const levels=track=>["easy","normal","hard","expert"].filter(id=>track?.charts?.[id]?.notes?.length);
  function openResultsNext(completed){
    const listeners=new Set();
    let closed=false, audio=null, url=null, heardTrack=null, previewing=false, playedState=null;
    const disposePreview=()=>{
      if(audio){audio.pause();audio.removeAttribute("src");audio.load();}
      if(url?.startsWith("blob:"))URL.revokeObjectURL(url);
      audio=null;url=null;heardTrack=null;previewing=false;
    };
    function state(){
      if(lastView?.mode==="coop")return null;
      const row=currentNextTrack(lastView,completed);
      const own=lastView?.members?.find(member=>member.seat===seat);
      if(!row||!own?.connected)return null;
      const local=resolveTrack(row.id), track=local??row;
      const options=isPlayerPlace(own.place)&&!own.ready?levels(local):[];
      const names=options.length?bridge.difficultyCards?.(local)??{}:{};
      const volume=previewVolume(null,bridge.roomVolume?.());
      const source=previewSource(local);
      const canPreview=Boolean(source&&volume>0);
      if(audio){
        if(!canPreview||heardTrack!==row.id)disposePreview();
        else audio.volume=volume;
      }
      return {
        track,difficulties:options.map(id=>({id,label:names[id]?.name??id[0].toUpperCase()+id.slice(1)})),
        difficulty:[localPick,own.difficulty,preferredLobbyDifficulty(bridge.recentDifficulties?.()??[],options)].find(id=>options.includes(id))??"",
        view:bridge.resultView?.()??"down",previewing,canPreview,
      };
    }
    function refresh(){
      if(closed)return;
      const next=state();
      if(!next&&audio)disposePreview();
      const same=playedState===next||playedState&&next&&playedState.track===next.track&&
        playedState.difficulty===next.difficulty&&playedState.view===next.view&&playedState.canPreview===next.canPreview&&
        playedState.previewing===next.previewing&&JSON.stringify(playedState.difficulties)===JSON.stringify(next.difficulties);
      if(same)return;
      playedState=next;
      for(const listener of listeners)listener(next);
    }
    return {
      refresh,
      close(){closed=true;disposePreview();listeners.clear();},
      adapter:{
        subscribe(listener){
          if(closed){listener(null);return ()=>{};}
          listeners.add(listener);listener(state());
          return ()=>{listeners.delete(listener);if(!listeners.size)disposePreview();};
        },
        setDifficulty(id){
          if(!closed&&state()?.difficulties.some(difficulty=>difficulty.id===id))chooseDifficulty(id);
        },
        setView(id){
          if(!closed&&state()&&bridge.setResultView?.(id))refresh();
        },
        togglePreview(){
          if(closed)return;
          if(audio){disposePreview();refresh();return;}
          if(!state()?.canPreview)return;
          const row=currentNextTrack(lastView,completed), source=previewSource(resolveTrack(row.id));
          const current=new Audio();
          audio=current;heardTrack=row.id;
          url=typeof source==="string"?source:URL.createObjectURL(source);
          current.volume=previewVolume(null,bridge.roomVolume?.());
          current.src=url;
          current.onended=current.onerror=()=>{if(audio===current){disposePreview();refresh();}};
          void current.play().then(()=>{
            if(audio===current){previewing=true;refresh();}
          }).catch(()=>{if(audio===current){disposePreview();refresh();}});
        },
      },
    };
  }
  const vrModeButton=el("groupPlayVR"), maniaModeButton=el("groupPlayMania"), vrModeHint=el("groupGameRulesStatus");
  const vrLobby=vrModeButton&&maniaModeButton&&mountLobbyVR({section:el("groupVRLobby"),modeButton:vrModeButton,
    coordinator:()=>coordinator,send:(to,packet)=>transport?.send(to,packet),seat:()=>seat,
    discordPlayback:bridge.onDiscordVrPlayback});
  if(el("groupVRLeave"))el("groupVRLeave").onclick=()=>leave.click();
  const vrReasons={
    "host-only":"Only the host can change the game mode.",
    "round-active":"Both players must exit VR before changing modes.",
    "campaign-active":"Switch to Free-for-All first.",
    "roster-changing":"Wait for the room to finish connecting or moving seats.",
    "spectators":"WuffbeatVR has no spectator seats.",
    "too-many-players":"WuffbeatVR supports no more than two players.",
    "practice-bots":"Remove practice bots before switching to WuffbeatVR.",
    "update-required":"All players need the latest WuffBeat build to switch into VR."
  };
  function paintGameMode(view){
    const isVR=view.gameMode==="kibble-run";
    if(!vrLobby)return;
    const canVR=lobbyGameModeChange(view,seat,"kibble-run"),canFlat=lobbyGameModeChange(view,seat,"wuffmania");
    room.toggleAttribute("data-vr-mode",isVR);
    vrModeButton.disabled=!canVR.ok||isVR;
    vrModeButton.setAttribute("aria-pressed",String(isVR));
    const details=el("groupVRModeHint");
    if(details)details.textContent=vrReasons[(isVR?canFlat:canVR).reason]??(isVR?"Same room and invite. Both players enter VR to start.":"WuffbeatVR is an experimental 1v1 mode.");
    if(isVR){
      vrModeHint.textContent="WuffbeatVR · 2 players, no spectators.";
      for(const button of rulesButtons){
        button.disabled=!canFlat.ok;
        button.setAttribute("aria-pressed","false");
      }
    }
    vrLobby.paint(view);
  }
  function paint(view=lastView){
    syncDogsToggle();
    lastView=view;
    if(!view||seat===null)return;
    paintGameMode(view);
    if(view.gameMode==="kibble-run"&&vrLobby){
      clearCoopMusic();lobbyAudio?.stop();paintInvite(view);
      return;
    }
    if(shopSession&&view.phase!=="lobby"){bridge.closeRoomShop?.();releaseRoomShop();}
    if(roomShop)roomShop.disabled=view.phase!=="lobby"||!view.members.some(row=>row.seat===seat&&row.connected);
    updateTransfers(view);
    for(const id of queuedFiles.keys())if(queuedSources.get(id)?.seen&&!view.queue?.some(row=>row.id===id)){
      queuedFiles.delete(id);queuedSources.delete(id);
    }
    for(const row of view.queue??[])if(queuedSources.has(row.id))queuedSources.get(row.id).seen=true;
    const track=resolveTrack(view.track), rows=view.members??roster;
    const own=rows.find(p=>p.seat===seat);
    const playing=rows.filter(p=>isPlayerPlace(p.place)), watching=Boolean(own&&!isPlayerPlace(own.place));
    if(own){
      const allowed=own.canPickSong===true, coHost=own.coHost===true;
      if(priorCoHost!==null&&coHost!==priorCoHost&&(view.hostSeat??0)!==seat){
        bridge.notify?.(coHost?"You are now a co-host. You can choose the mode, manage songs or stages, and start when everyone is ready.":"You are no longer a co-host.");
      }else if(priorSongPermission!==null&&allowed!==priorSongPermission&&(view.hostSeat??0)!==seat){
        const message=allowed?"The host gave you song access. You can now add, preview, or reorder songs.":"The host removed your song access.";
        bridge.notify?.(message);
      }
      priorSongPermission=allowed;
      priorCoHost=coHost;
    }
    if(localRevision!==view.revision){localPick=own?.difficulty??"";localRevision=view.revision;}
    const campaign=view.mode==="coop", course=view.campaign;
    if(ruleset){
      ruleset.hidden=!bridge.guitarMultiplayer;
      const guitar=view.gameMode==="wuffhero";
      el("groupManiaControls").hidden=guitar;el("groupGuitarControls").hidden=!guitar;
      for(const button of rulesButtons){
        const mode=button.dataset.gameRules, count=Number(button.dataset.frets)||null;
        const current=(view.gameMode??"wuffmania")===mode&&(view.frets??null)===count;
        button.setAttribute("aria-pressed",String(current));
        button.disabled=current||view.phase!=="lobby"||(view.hostSeat??0)!==seat||(campaign&&mode!==(view.gameMode??"wuffmania")&&Boolean(course?.collection||course?.loadoutBallot));
      }
      el("groupGameRulesStatus").textContent=view.gameMode==="wuffhero"?view.guitarReady===false?"Waiting for WuffHero multiplayer support from everyone in the room.":"Everyone plays the same fret count. Track difficulty is set per player.":"WuffMania uses four keys, without strumming.";
    }
    if(mapHeading)mapHeading.textContent=campaign?"Selected campaign":"Selected map";
    const courseTitle=course?.collections?.find(row=>row.id===course.collection)?.title;
    title.textContent=campaign?(courseTitle?"Campaign · "+courseTitle:"Campaign Co-op"):activeSong()?.title??track?.title??"Nothing selected yet";
    const artKey=campaign?"campaign":trackArtworkId(track);
    if(selectedArtwork&&artKey!==selectedArtworkId){
      selectedArtworkId=artKey;
      selectedArtwork.toggleAttribute("data-track-art",Boolean(!campaign&&track));
      selectedArtwork.toggleAttribute("data-campaign-art",campaign);
      if(!campaign&&track)selectedArtwork.replaceChildren(artwork(track));
      else {
        const placeholder=document.createElement("span");
        placeholder.innerHTML=campaign?'<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/></svg>':"♪";
        selectedArtwork.replaceChildren(placeholder);
      }
    }
    const options=course?DIFFICULTIES:levels(track), isLobby=view.phase==="lobby";
    const choices=!campaign&&options.length?bridge.difficultyCards?.(track)??{}:{};
    const displayed=legacyDifficulty?options:DIFFICULTIES;
    const signature=JSON.stringify(displayed.map(id=>[id,choices[id]?.name]));
    selectedDifficulty=[localPick,own?.difficulty,preferredLobbyDifficulty(bridge.recentDifficulties?.()??[],options)].find(p=>options.includes(p))??"";
    const canChoose=isLobby&&Boolean(own?.connected)&&!watching&&!own?.ready&&!opening;
    if(difficulty.dataset.options!==signature){
      difficulty.dataset.options=signature;
      if(legacyDifficulty)difficulty.replaceChildren(...options.map(id=>new Option(choices[id]?.name??id,id)));
      else difficulty.replaceChildren(...displayed.map(id=>{
        const button=document.createElement("button"), word=document.createElement("span"), label=document.createElement("span"), stars=document.createElement("span");
        const standardName=id[0].toUpperCase()+id.slice(1), name=choices[id]?.name??standardName;
        button.type="button";button.dataset.diff=id;button.dataset.uiHover="";
        if(name.toLowerCase()===standardName.toLowerCase()){word.dataset.wordmark=id;label.className="word-copy";}
        else label.className="group-custom-difficulty-name";
        label.textContent=name;stars.className="difficulty-stars";
        word.append(label);button.append(word,stars);
        button.onclick=()=>chooseDifficulty(id);
        return button;
      }));
    }
    if(legacyDifficulty){difficulty.value=selectedDifficulty;difficulty.disabled=!canChoose||!options.length;}
    else for(const button of difficulty.querySelectorAll("button[data-diff]")){
      const id=button.dataset.diff, selected=id===selectedDifficulty, mark=button.querySelector(".difficulty-stars"), estimate=choices[id]?.stars??"";
      const unavailable=!options.includes(id);
      button.disabled=!canChoose||unavailable;
      button.toggleAttribute("data-unavailable",unavailable);
      button.classList.toggle("active",selected);
      button.setAttribute("aria-pressed",String(selected));
      mark.hidden=!estimate;
      if(mark.textContent!==estimate)mark.textContent=estimate;
    }
    const isHost=(view.hostSeat??0)===seat, canControlLobby=controlsLobby(view);

    const missingSong=Boolean(!campaign&&activeSong()?.import&&!track);
    const chooseSong=campaign
      ? !selectedProfile?"Choose your Campaign profile.":canControlLobby?"Choose a stage to see its difficulties.":"Waiting for a host or co-host to choose a stage."
      : own?.canPickSong?"Add a song to see its difficulties.":"Waiting for the host to add a song.";
    const difficultyPrompt=missingSong?"Accept the song download to choose your difficulty.":chooseSong;
    if(difficultyHelp){
      difficultyHelp.hidden=options.length>0;
      difficultyHelp.textContent=difficultyPrompt;
    }
    trackField.hidden=!own?.canPickSong;
    if(libraryAccess)libraryAccess.hidden=true;
    if(difficultyLegend)difficultyLegend.hidden=!Object.values(choices).some(choice=>choice.stars);
    if(difficultyNote){
      difficultyNote.textContent=selectedDifficulty?(choices[selectedDifficulty]?.hint??{easy:"Core rhythm",normal:"Balanced",hard:"Fast patterns",expert:"Dense patterns"}[selectedDifficulty]??""):"";
    }
    if(generator){
      generator.hidden=!bridge.openGenerator||!own?.canPickSong;
      generator.disabled=!canGenerate()||packing;
      generator.title=own?.ready?"Cancel ready before generating a map.":!hasSpace()?"Remove a song to make room in the playlist.":"Generate charts from an audio file or link without leaving this room.";
    }
    paintCampaign(view,own,canControlLobby);
    paintLobbyAudio(view,own);
    resultsNext?.refresh();
    for(const paintResults of campaignResultListeners)paintResults(view);
    if(view.mode!=="coop")paintSongs(view,own,canControlLobby);
    paintInvite(view);
    const membersNow=rows.filter(row=>row.connected).length;
    if(isLobby&&membersNow>lastMemberCount&&membersNow>1){
      const current=epoch, captured=knownBuild;
      void checkBuild().then(found=>{if(found!==captured&&current===epoch&&lastView?.phase==="lobby")paint();});
    }
    lastMemberCount=membersNow;
    const wrongVersion=paintVersionWarning(view);
    if(start)start.hidden=true;
    const others=playing.filter(p=>p.seat!==seat&&(!p.connected||!p.ready));
    const othersReady=rows.filter(p=>p.connected).length>=(view.campaign?1:2)&&playing.length>0&&others.length===0;
    const courseReady=!course||Boolean(course.stage&&!course.teamChanged&&track);
    const canReady=courseReady&&!watching&&!wrongVersion&&isLobby&&options.length>0&&own?.connected&&!own.inShop&&!opening&&(!campaign||selectedProfile&&(course?Array.isArray(own?.unlockedStages):own?.unlockedStages?.includes(view.track)));
    const automaticCampaign=course?.automaticStart===true;
    const canStart=courseReady&&!wrongVersion&&isLobby&&canControlLobby&&(automaticCampaign?
      !course.loadoutBallot&&playing.length>0&&playing.every(row=>row.connected&&!row.inShop&&Array.isArray(row.unlockedStages)):
      (own?.ready||watching)&&othersReady);
    const waitingOnOthers=!automaticCampaign&&!view.campaign?.teamChanged&&isLobby&&canControlLobby&&(own?.ready||watching)&&!othersReady;
    const mayCancelReady=isLobby&&own?.connected&&own?.ready;
    if(cancelReady)cancelReady.hidden=automaticCampaign||!(mayCancelReady&&canControlLobby);
    if(autoStartRevision!==null&&(wrongVersion||!isHost||!isLobby||autoStartRevision!==view.revision||!othersReady))autoStartRevision=null;
    if(canStart&&autoStartRevision!==null){
      autoStartRevision=null;
      queueMicrotask(()=>{
        if(lastView?.phase==="lobby"&&lastView.revision===view.revision&&lastView.hostSeat===seat&&
          lastView.members.filter(p=>p.connected).length>=(lastView.campaign?1:2)&&lastView.members.filter(p=>isPlayerPlace(p.place)).every(p=>p.connected&&p.ready))coordinator?.startRound();
      });
    }
    const label=automaticCampaign?(wrongVersion?"Update required":!isLobby?"Starting campaign…":course?.decision?"Vote for a perk":
      !canControlLobby?"Waiting for the host":course?.index>0?"Next Track":"Start Campaign"):mayCancelReady&&!canControlLobby?"Cancel ready":wrongVersion&&isLobby?"Update required":canStart?"Start game":waitingOnOthers?(rows.length<2?"Waiting for players":"Waiting for everyone to be ready"):
      view.phase==="syncing"?"Starting game…":view.phase==="playing"?"Game in progress":watching?"Spectating":own?.ready?"Ready · Cancel":
      opening&&options.length?"Getting ready…":course&&!courseReady?"Ready up":isHost&&othersReady?"Ready & start":"Ready up";
    ready.disabled=automaticCampaign?!canStart:waitingOnOthers||(!canStart&&!canReady&&!(mayCancelReady&&!canControlLobby));
    if(ready.textContent!==label)ready.textContent=label;
    ready.setAttribute("aria-label",!automaticCampaign&&!wrongVersion&&!canControlLobby&&own?.ready?"Cancel ready":label);
    ready.setAttribute("aria-pressed",String(Boolean(own?.ready)));
    ready.classList.toggle("primary",!own?.ready||canStart);
    ready.classList.toggle("secondary",Boolean(own?.ready)&&!canStart);
    ready.toggleAttribute("data-waiting",Boolean(waitingOnOthers));
    ready.toggleAttribute("data-start",Boolean(canStart));
    if(readyHelp){
      readyHelp.hidden=!isLobby||!ready.disabled||opening||Boolean(waitingOnOthers);
      readyHelp.textContent=campaign&&!selectedProfile?"Choose your Campaign profile first.":automaticCampaign?
        course?.decision?"Cast your vote below.":course?.teamChanged?"Waiting for the original players.":course?.loadoutBallot?"Vote for a run loadout below.":
        !course?.stage?"Choose a campaign run first.":"The host can start once every player has a profile and has closed the shop.":
        course&&!courseReady?(course.teamChanged?"Restart the run with this team.":"Choose a campaign run first."):!options.length?difficultyPrompt:"Waiting for the room to be ready.";
    }
    const nextStep=view.phase==="syncing"?"Synchronizing players…":view.phase==="playing"?"Round in progress.":
      watching?"Watching this round. Choose a player slot to play instead.":
      campaign&&!selectedProfile?"Choose your Campaign profile to continue.":
      course&&!courseReady?(course.teamChanged?"Restart the run with this team.":canControlLobby?"Choose a campaign run below.":"Waiting for the host to choose a campaign run."):
      !track?difficultyPrompt:
      automaticCampaign?(canControlLobby?"Select Start Campaign to begin.":"Waiting for the host to start the campaign."):
      !own?.ready?"Pick your difficulty, then select Ready up in Players." :
      rows.length<2?"Invite a friend to start.":others.length?"Waiting for "+(others.length===1?"1 other player":others.length+" other players")+" to ready up.":
      canControlLobby?"Everyone is ready. Select Start game.":rows.some(p=>p.coHost)?"Everyone is ready. Waiting for a host or co-host to start.":"Everyone is ready. Waiting for the host to start.";
    if(waiting.textContent!==nextStep)waiting.textContent=nextStep;
    const countTitle=el("groupPlayersTitle"), countLabel="Players ("+playing.length+"/4)";
    if(countTitle&&countTitle.textContent!==countLabel)countTitle.textContent=countLabel;
    const audience=el("groupBetaSpectators"), audienceTitle=el("groupSpectatorsTitle"), swapBox=el("groupPlaceSwap");
    if(audienceTitle)audienceTitle.textContent="Spectators ("+(rows.length-playing.length)+"/2)";
    const mySwap=(view.swaps??[]).find(p=>p.from===own?.id||p.to===own?.id);
    const rosterKey=JSON.stringify([view.hostSeat,view.mode,isLobby,mySwap,rows.map(({seat,id,place,name,connected,ready,inShop,canPickSong,coHost,unlockedStages,dogId,strength})=>[seat,id,place,name,connected,ready,inShop,canPickSong,coHost,Boolean(unlockedStages),dogId,strength])]);
    if(rosterKey===rosterPaint)return;
    closeBotPicker();
    const reopen=openPlayer?.dataset.playerId;
    const focusedMenu=openPlayer?.contains(document.activeElement);
    rosterPaint=rosterKey;openPlayer=null;
    if(swapBox){
      swapBox.replaceChildren();
      swapBox.hidden=!mySwap;
      if(mySwap){
        const incoming=mySwap.to===own?.id;
        const other=rows.find(p=>p.id===(incoming?mySwap.from:mySwap.to));
        const msg=document.createElement("span");msg.textContent=incoming?(other?.name??"Player")+" wants to swap places.":"Waiting for "+(other?.name??"the other player")+" to reply…";
        swapBox.append(msg);
        for(const [text,accept] of incoming?[["Accept",true],["Decline",false]]:[["Cancel",false]]){
          const button=document.createElement("button");button.type="button";button.className="secondary";button.textContent=text;
          button.onclick=()=>{if(!coordinator?.answerSwap(mySwap.id,accept))emit("That swap is no longer available.");};
          swapBox.append(button);
        }
      }
    }
    function renderPlace(place){
      const p=rows.find(row=>row.place===place);
      const numbered=isPlayerPlace(place)?"Player "+(place+1):"Spectator "+(place-PLAYER_PLACES+1);
      if(!p){
        const empty=document.createElement("li"), button=document.createElement("button");
        empty.className="group-place-empty";button.type="button";button.className="group-place-join";
        const counter=document.createElement("span"), label=document.createElement("span"), action=document.createElement("span");
        const play=isPlayerPlace(place);
        counter.className="group-place-icon";counter.textContent=play?String(place+1):"◉";counter.setAttribute("aria-hidden","true");
        label.className="group-place-name";label.textContent=numbered;
        action.className="group-place-action";action.textContent=play?"Join":"Watch";action.setAttribute("aria-hidden","true");
        button.dataset.watch=String(!play);button.setAttribute("aria-label",play?"Join "+numbered:"Watch from "+numbered);
        button.append(counter,label,action);
        button.disabled=!isLobby||!own?.connected||Boolean(mySwap);
        button.onclick=()=>{if(!coordinator?.choosePlace(place))emit("That place is no longer available.");};
        empty.append(button);
        if(play&&isHost&&isLobby&&view.mode!=="coop"&&bridge.dogRoster?.length){
          const add=document.createElement("button");add.type="button";add.className="secondary group-bot-action";add.textContent="Add bot";
          add.setAttribute("aria-label","Add bot to "+numbered);
          add.setAttribute("aria-expanded","false");
          add.setAttribute("aria-controls","groupBotPicker");
          add.onclick=()=>openBotPicker(add,place,numbered,rows);
          empty.append(add);
        }
        return empty;
      }
      const li=document.createElement("li"), label=document.createElement("strong"), badge=document.createElement("small");
      const host=(view.hostSeat??0)===p.seat;
      label.title=p.coHost?"Co-host: "+p.name:p.name;
      if(host){
        const icon=document.createElementNS("http://www.w3.org/2000/svg","svg");
        const crown=document.createElementNS("http://www.w3.org/2000/svg","path");
        icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");icon.classList.add("group-host-crown");
        crown.setAttribute("d","m2 6 5 4 5-6 5 6 5-4-3 12H5z");icon.append(crown);
        const hostLabel=document.createElement("span");hostLabel.className="group-sr-only";hostLabel.textContent="Host: ";
        if(p.seat===seat&&isPlayerPlace(place))li.append(icon);else label.append(icon);
        label.append(hostLabel);
      }
      if(p.coHost){
        const role=document.createElement("span");
        role.textContent="Co-host · ";
        role.className="muted";
        role.style.fontSize=".76em";
        label.append(role);
      }
      li.dataset.roomPlace=numbered;
      label.setAttribute("aria-label",numbered+": "+p.name);
      label.append(p.name+(p.seat===seat?" (you)":""));
      badge.textContent=!p.connected?"Connecting":p.inShop?"In Shop":!isPlayerPlace(place)?"Watching":p.ready?"Ready":view.mode==="coop"&&!p.unlockedStages?"Pick profile":"Not ready";
      badge.dataset.playerReady="";
      badge.dataset.state=!p.connected?"connecting":p.inShop?"in-shop":!isPlayerPlace(place)?"watching":p.ready?"ready":"not-ready";
      li.append(label,badge);
      if(p.bot){
        const level=botLevelLabel(p.strength??"normal")+" Bot";
        badge.textContent=level;
        badge.dataset.state="bot";
        if(isLobby&&isHost){
          const trigger=document.createElement("button");
          trigger.type="button";trigger.className="group-bot-level";
          trigger.dataset.playerReady="";trigger.dataset.state="bot";
          trigger.textContent=level;
          trigger.setAttribute("aria-label",level+" · Change difficulty for "+p.name.replace(/ \(Bot\)$/,""));
          trigger.setAttribute("aria-expanded","false");
          trigger.setAttribute("aria-controls","groupBotDifficultyPicker");
          trigger.setAttribute("aria-haspopup","dialog");
          trigger.onclick=()=>openBotDifficulty(trigger,place,p);
          badge.replaceWith(trigger);
          const menu=playerActions(li,p);
          const remove=document.createElement("button");remove.type="button";remove.dataset.action="remove-bot";
          remove.textContent="Remove bot";remove.setAttribute("aria-label","Remove "+p.name);
          remove.onclick=()=>{if(!coordinator?.removeBot(place))emit("That bot is no longer in the room.");};
          menu.append(remove);
        }
        return li;
      }
      if(isLobby&&p.connected&&p.seat!==seat){
        const menu=playerActions(li,p), detail=menu.parentElement, summary=detail.firstElementChild;
        const add=(action,text)=>{
          const button=document.createElement("button");
          button.type="button";button.textContent=text;button.dataset.action=action;
          button.onclick=async()=>{
            detail.open=false;summary.focus();
            const session=epoch;
            if(action==="kick"&&!await askRoomDecision({heading:"Remove player?",subject:p.name,body:"This player will leave the room. They can still rejoin using a valid invite.",button:"Remove player"}))return;
            if(epoch!==session||lastView?.phase!=="lobby"||(lastView.hostSeat??0)!==seat||
               !lastView.members.some(member=>member.seat===p.seat&&member.id===p.id&&member.connected))return;
            if(!coordinator?.manage(action,p.seat))emit("That change is no longer available.");
          };
          menu.append(button);
        };
        const swap=document.createElement("button");swap.type="button";swap.textContent="Request swap";swap.disabled=Boolean(mySwap);
        swap.onclick=()=>{detail.open=false;summary.focus();if(!coordinator?.choosePlace(place))emit("That swap is no longer available.");};
        menu.append(swap);
        if(isHost){
          add(p.coHost?"revoke-cohost":"grant-cohost",p.coHost?"Revoke co-host permissions":"Grant co-host permissions");
          if(view.mode!=="coop"&&!p.coHost)add(p.canPickSong?"revoke":"grant",p.canPickSong?"Revoke song access":"Allow song selection");
          if(p.seat!==0)add("kick","Kick from lobby");
        }
      }
      return li;
    }
    function playerActions(row,player){
      const detail=document.createElement("details"), summary=document.createElement("summary"), menu=document.createElement("div");
      detail.className="group-player-actions";detail.dataset.playerId=player.id;
      summary.textContent="⋯";summary.setAttribute("aria-label","Manage "+player.name);summary.title="Manage "+player.name;
      menu.className="group-player-menu";
      detail.append(summary,menu);row.append(detail);
      detail.addEventListener("toggle",()=>{
        if(detail.open){if(openPlayer&&openPlayer!==detail)openPlayer.open=false;openPlayer=detail;}
        else if(openPlayer===detail)openPlayer=null;
      });
      if(reopen===player.id){detail.open=true;openPlayer=detail;}
      return menu;
    }
    rosterList.replaceChildren(...Array.from({length:PLAYER_PLACES},(_,i)=>renderPlace(i)));
    audience?.replaceChildren(...Array.from({length:ROOM_CAPACITY-PLAYER_PLACES},(_,i)=>renderPlace(i+PLAYER_PLACES)));
    if(focusedMenu)openPlayer?.querySelector("summary")?.focus();
  }
  document.addEventListener("click",event=>{if(openPlayer&&!openPlayer.contains(event.target))openPlayer.open=false;});
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&openPlayer){event.preventDefault();openPlayer.querySelector("summary").focus();openPlayer.open=false;}
  });
  let botPicker=null;
  const botLevelLabel=value=>value[0].toUpperCase()+value.slice(1);
  function botLevelSelect(label,current="normal"){
    const select=document.createElement("select");
    select.setAttribute("aria-label",label);
    select.append(...PRACTICE_BOT_STRENGTHS.map(level=>new Option(botLevelLabel(level),level)));
    select.value=current;
    return select;
  }
  function positionBotPicker(){
    if(!botPicker)return;
    const {trigger,body}=botPicker;
    const anchor=trigger.getBoundingClientRect();
    const screenWidth=document.documentElement.clientWidth, screenHeight=window.innerHeight;
    const width=body.offsetWidth;
    const before=anchor.top-17, after=screenHeight-anchor.bottom-17;
    const above=after<Math.min(body.scrollHeight,265)&&before>after;
    body.style.maxHeight=Math.max(80,above?before:after)+"px";
    body.style.left=Math.max(8,Math.min(anchor.right-width,screenWidth-width-8))+"px";
    body.style.top=Math.max(8,above?anchor.top-body.offsetHeight-8:anchor.bottom+8)+"px";
  }
  function closeBotPicker(restore=false){
    if(!botPicker)return;
    const {trigger,body}=botPicker;botPicker=null;
    trigger.setAttribute("aria-expanded","false");
    body.remove();
    if(restore&&trigger.isConnected)trigger.focus({preventScroll:true});
  }
  document.addEventListener("pointerdown",event=>{
    if(botPicker&&!botPicker.body.contains(event.target)&&!botPicker.trigger.contains(event.target))closeBotPicker();
  },true);
  document.addEventListener("keydown",event=>{
    if(!botPicker||event.key!=="Escape")return;
    event.preventDefault();event.stopImmediatePropagation();closeBotPicker(true);
  },true);
  window.addEventListener("resize",positionBotPicker);
  window.addEventListener("scroll",positionBotPicker,true);
  function showBotPopover(trigger,body,initial){
    if(typeof body.showPopover==="function")body.setAttribute("popover","manual");
    trigger.parentElement.append(body);
    trigger.setAttribute("aria-expanded","true");
    botPicker={trigger,body};
    try{body.showPopover?.();}catch{}
    positionBotPicker();
    initial?.focus({preventScroll:true});
  }
  function openBotDifficulty(trigger,place,bot){
    if(botPicker?.trigger===trigger){closeBotPicker(true);return;}
    closeBotPicker();
    const body=document.createElement("div"), heading=document.createElement("strong"), options=document.createElement("div");
    body.className="group-bot-picker group-bot-difficulty-picker";body.id="groupBotDifficultyPicker";
    body.setAttribute("role","dialog");body.setAttribute("aria-label","Bot difficulty");
    heading.className="group-bot-difficulty-title";heading.textContent="Difficulty";
    options.className="group-bot-difficulty-options";
    let initial;
    for(const level of PRACTICE_BOT_STRENGTHS){
      const choice=document.createElement("button");
      choice.type="button";choice.className="group-bot-difficulty-choice";
      choice.dataset.botLevel=level;
      const selected=(bot.strength??"normal")===level;
      choice.setAttribute("aria-pressed",String(selected));choice.textContent=botLevelLabel(level);
      if(selected)initial=choice;
      choice.onclick=()=>{
        closeBotPicker();
        if(!coordinator?.setBotStrength(place,bot.id,level))emit("That bot can no longer be changed.");
        rosterList.querySelector('[data-room-place="Player '+(place+1)+'"] .group-bot-level')?.focus({preventScroll:true});
      };
      options.append(choice);
    }
    options.onkeydown=e=>{
      const choices=[...options.children], at=choices.indexOf(document.activeElement);
      const delta=e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0;
      if(at<0||!delta)return;
      e.preventDefault();choices[(at+delta+choices.length)%choices.length].focus({preventScroll:true});
    };
    body.append(heading,options);showBotPopover(trigger,body,initial);
  }
  function openBotPicker(trigger,place,numbered,rows){
    if(botPicker?.trigger===trigger){closeBotPicker(true);return;}
    closeBotPicker();
    const body=document.createElement("div");
    body.className="group-bot-picker";body.id="groupBotPicker";
    if(typeof body.showPopover==="function")body.setAttribute("popover","manual");
    body.setAttribute("role","region");body.setAttribute("aria-label","Choose a bot for "+numbered);
    const top=document.createElement("div"), heading=document.createElement("strong"), skillLabel=document.createElement("label");
    top.className="group-bot-picker-top";heading.textContent="Choose a bot";skillLabel.textContent="Skill";
    const skill=botLevelSelect("New bot difficulty");skillLabel.append(skill);top.append(heading,skillLabel);
    const cards=document.createElement("div");cards.className="group-bot-picker-grid";
    const used=new Set(rows.map(row=>row.dogId).filter(Boolean));
    const dogs=bridge.dogRoster.filter(dog=>!used.has(dog.id));
    if(!dogs.length){
      const empty=document.createElement("p");empty.textContent="All dogs are in use.";cards.append(empty);
    }
    for(const dog of [...dogs,...(dogs.length?[{id:"random",name:"Random dog"}]:[])]){
      const card=document.createElement("button"), art=document.createElement("span"), copy=document.createElement("span"),
        title=document.createElement("strong"), specialty=document.createElement("small");
      card.type="button";card.className="group-bot-card";art.className="campaign-dog-art";
      art.dataset.companionArt=dog.id;art.setAttribute("aria-hidden","true");
      if(dog.id==="random")art.textContent="⤨";
      const pattern=practiceSpecialty(dog.id);
      card.title=pattern?.[1]??"Choose any available dog";
      title.textContent=dog.name;specialty.textContent=pattern?.[0]??"Any specialty";
      copy.append(title,specialty);card.append(art,copy);cards.append(card);
      card.onclick=()=>{
        const dogId=dog.id==="random"?dogs[Math.floor(Math.random()*dogs.length)]?.id:dog.id;
        if(!dogId||!coordinator?.addBot(place,skill.value,dogId)){
          emit("That dog or place is no longer available.");closeBotPicker(true);return;
        }
        closeBotPicker();
        rosterList.querySelector('[data-room-place="'+numbered+'"] .group-bot-level')?.focus({preventScroll:true});
      };
    }
    body.append(top,cards);
    trigger.parentElement.append(body);
    trigger.setAttribute("aria-expanded","true");
    botPicker={trigger,body};
    try{body.showPopover?.();}catch{}
    positionBotPicker();
    (cards.querySelector("button")??skill).focus({preventScroll:true});
  }
  const discordJoin=el("groupDiscordJoin"), discordJoinRow=el("groupDiscordJoinRow");
  if(discordJoin)discordJoin.onchange=()=>paintInvite();
  bridge.onDiscordAvailability?.(()=>paintInvite());
  function paintInvite(view=lastView){
    if(!view){
      if(discordJoin){discordJoin.checked=false;discordJoin.disabled=true;discordJoinRow.hidden=true;}
      bridge.onDiscordLobby?.(null);
      return;
    }
    const fullVR=view.gameMode==="kibble-run"&&view.members.length>=VR_PLAYER_LIMIT;
    const codes=fullVR?[]:freshCodes??(seat===0?codeValue.split(" / ").filter(Boolean):shared.split(".").filter(Boolean));
    const host=(view.hostSeat??0)===seat;
    const connected=seat!==null&&view.members.some(row=>row.seat===seat&&row.connected);
    const waiting=connected&&view.phase==="lobby"&&!(view.gameMode==="kibble-run"&&view.vrPresent?.length);
    const full=fullVR||view.members.filter(row=>!row.bot).length>=ROOM_CAPACITY;
    const shareableCodes=freshCodes??(seat===0?codeValue.split(" / "):[]);
    const joinCode=presenceInviteCode({host,waiting,full,refreshing:renewingInvite,codes:shareableCodes});
    const available=bridge.discordPresenceAvailable?.()===true;
    if(discordJoin){
      discordJoinRow.hidden=!available||!host;
      discordJoin.disabled=!joinCode||!available;
      if(!host||!waiting)discordJoin.checked=false;
    }
    bridge.onDiscordLobby?.(connected&&view.phase==="lobby"?{
      context:"lobby",mode:view.gameMode==="wuffhero"?"WuffHero":view.gameMode==="kibble-run"?"WuffBeatVR":"WuffMania",
      multiplayer:view.mode==="coop"?"Campaign Co-op":view.gameMode==="kibble-run"?"Versus":"Free-for-All",
      ...(discordJoin?.checked&&available&&joinCode&&{joinCode}),
    }:null);
    inviteRow.hidden=!host;
    const sharePath=location.hostname==="wuffbeat.org"&&["/","/index.html"].includes(location.pathname)?"/invite/":location.pathname;
    const url=new URL(sharePath,location.origin);
    if(codes.length){
      const params=new URLSearchParams({group:codes.join(".")});
      const inviter=cleanInviteHost(view.members.find(member=>member.seat===(view.hostSeat??0))?.name);
      if(inviter&&sharePath==="/invite/"){
        params.set("host",inviter);
        if(multiplayer.dataset.invitePreview==="personalized")url.searchParams.set("host",inviter);
      }
      url.hash=params.toString();
    }
    link.value=codes.length?url.href:"";
    link.placeholder=fullVR?"Room full (2 VR players)":view.members.filter(row=>!row.bot).length>=ROOM_CAPACITY?"Room full (4 players + 2 spectators)":"Preparing the next free invite…";
    copyInvite.disabled=!codes.length||renewingInvite;
    if(refreshInvite)refreshInvite.disabled=fullVR||renewingInvite||view.phase!=="lobby"||view.members.filter(row=>!row.bot).length>=ROOM_CAPACITY;
    if(inviteHint)inviteHint.textContent=fullVR?"Both VR player seats are occupied.":view.members.filter(row=>!row.bot).length>=ROOM_CAPACITY?"All seats are occupied.":codes.length?"Copy the current link for anyone who joins later.":"No invite is ready yet. Try refreshing if a seat stays open.";
  }
  async function renewInvite(remote=seat){
    const view=lastView, round=epoch;
    if(!view||view.phase!=="lobby"||view.hostSeat!==remote||view.members.filter(row=>!row.bot).length>=ROOM_CAPACITY)return;
    if(seat!==0){
      if(!transport?.send(0,{protocol:"wuffbeat-group-1",op:"refresh-invite"}))emit("Could not request an invite refresh.");
      else emit("Refreshing the invite…");
      return;
    }
    if(renewingInvite)return;
    renewingInvite=true;paintInvite();emit("Refreshing the invite…");
    try{
      const answer=await transport.refreshInvites(true);
      if(round!==epoch)return;
      const message=answer.refreshed?"Fresh invite ready. Copy it for the next player.":answer.available?"The current invite is ready to copy.":"The other players are connecting. Try again when a seat is free.";
      if(remote!==seat)transport.send(remote,{protocol:"wuffbeat-group-1",op:"invite-refresh-status",message});
      else emit(message);
    }catch(error){
      if(round!==epoch)return;
      const message=error?.message??"Could not refresh the invite.";
      if(remote!==seat)transport.send(remote,{protocol:"wuffbeat-group-1",op:"invite-refresh-status",message});
      else emit(message);
    }finally{
      if(round===epoch){renewingInvite=false;paintInvite();}
    }
  }
  if(refreshInvite)refreshInvite.onclick=()=>void renewInvite();
  async function connect(kind,backgroundJoin=false,enteredNickname=null){
    if(transport||coordinator||opening||checkingEntry){
      if(kind==="create"){
        const joined=Boolean(coordinator&&lastView&&seat!==null);
        const message=joined?"You’re already in a room. Leave it before creating another.":"A room connection is already in progress.";
        panel.hidden=false;
        if(joined){
          room.hidden=false;form.hidden=true;
          multiplayer.setAttribute("data-group-room-active","");
        }
        emit(message);
        bridge.notify?.(message);
      }
      return;
    }
    if(!bridge.canEnter()){
      const message="Leave your current room before joining a Free-for-All room.";
      if(!panel.hidden)emit(message);else el("roomStatus").textContent=message;
      return;
    }
    const token=++epoch;
    checkingEntry=true;
    retryInvite=false;
    if(kind==="create"){tellEntry("");create.disabled=true;paintCreateProgress("Creating room…");}
    if(kind==="join"){
      panel.hidden=false;room.hidden=true;form.hidden=false;
      join.textContent="Join room";
      join.disabled=true;name.disabled=false;
      emit("Checking the game version…");
      multiplayer.setAttribute("data-group-room-active","");
    }
    const reservation=await roomTabGuard.claim();
    if(token!==epoch){reservation?.();return;}
    if(!reservation){
      roomTabGuard.requestFocus();
      const message="You already have a multiplayer room open in another WuffBeat tab. Return to that tab to keep playing, or leave that room before opening another.";
      await disconnect(message,false,kind==="join",kind==="create");
      return;
    }
    releaseRoomTab=reservation;
    const upToDate=await checkLobbyEntry(kind);
    checkingEntry=false;
    if(token!==epoch)return;
    create.disabled=false;
    if(!upToDate){
      releaseRoomTab=null;reservation();
      if(kind==="join")emit("Loading the latest WuffBeat build. If this screen stays open, refresh to retry this invite.");
      return;
    }
    const pick=kind==="create"?bridge.nickname():enteredNickname??(name.value.trim()||bridge.nickname());
    const nicknameGate=backgroundJoin?new Promise(resolve=>{confirmNickname=resolve;}):null;
    nicknameAccepted=!backgroundJoin;
    tellEntry("");
    if(kind==="create"){consumeInvite();paintCreateProgress("Creating room…");}
    opening=true;create.disabled=true;join.disabled=!backgroundJoin;name.disabled=false;
    roomMadeAt=performance.now();lastMemberCount=0;
    clearTimeout(versionTimer);versionTimer=setTimeout(()=>{if(token===epoch&&lastView)paint();},2300);
    if(lobbyAudio)bridge.quietMenuPreview?.();
    if(kind==="join"){
      multiplayer.setAttribute("data-group-room-active","");
      panel.hidden=false;
    }
    form.hidden=kind==="create";
    emit(backgroundJoin?"Preparing the connection. Choose your nickname to join.":"Connecting…");
    const connections=new Map();
    let hostLeft=false;
    transfer=createGroupTrackTransfer({
      send:routePacket,
      authorize(from,meta){const row=activeSong();return row?.owner===from&&row.import?.key===meta.key&&row.import?.audioKey===meta.audioKey&&row.import?.setKey===meta.setKey;},
      inspect:(blob,meta)=>bridge.unpack(blob,meta),
      resolveLocal:meta=>bridge.findLocal(meta),
      onOffer:showOffer,
      onReady({meta,track}){keepDownloaded(meta,track);},
      onStatus({meta,state,received=0,total=0}) {
        if(activeKey===meta?.key&&activeSong()?.owner!==seat&&["receiving","accepting","downloading"].includes(state))trackNotice(total>0?"Downloading song… "+Math.floor(received*100/total)+"%":"Downloading song…");
      },
      onError({meta,error}){if(activeKey===meta?.key&&activeSong()?.owner!==seat)trackNotice(error?.message??"Could not download the song.",true);}
    });
    if(lobbyAudio)previewTransfer=createGroupTrackTransfer({
      send:(to,packet)=>routePacket(to,packet,true),
      authorize(from,meta){const row=overrideSong();return row?.owner===from&&row.import?.key===meta.key&&row.import.audioKey===meta.audioKey&&row.import.setKey===meta.setKey;},
      inspect:(blob,meta)=>bridge.unpack(blob,meta),
      resolveLocal:meta=>downloaded.get(importId(meta.key))??bridge.findLocal(meta),
      onOffer(offer){
        if(offer.meta.key!==previewKey){offer.decline();return;}
        if(previewRequested){previewMessage="Downloading the preview…";offer.accept();paint();return;}
        previewOffer=offer;paint();
      },
      onReady({meta,track}){keepDownloaded(meta,track,true);},
      onStatus({meta,state}){if(meta?.key===previewKey&&["fail","decline","cancel"].includes(state)){previewOffer=null;previewRequested=false;previewMessage="Preview unavailable. Request it again to retry.";paint();}},
      onError({meta}){if(meta?.key===previewKey){previewOffer=null;previewRequested=false;previewMessage="Could not download the preview. Try again.";paint();}}
    });
    try{
    transport=bridge.createTransport({
      lobbyVR:Boolean(vrLobby),
      admission:(peers,guest)=>coordinator?.getState()?.gameMode!=="kibble-run"||
        (guest.lobbyVR?peers.length<VR_PLAYER_LIMIT:"update"),
      onRoster(view){
        if(token!==epoch)return;
        codeValue=view.code;freshCodes=view.invites;seat=view.seat;roster=view.peers;
        for(const code of [...String(view.code??"").split(" / "),...(view.invites??[]),...shared.split(".")])if(code)roomCodes.add(code);
        if(!coordinator){
          const own=roster.find(row=>row.seat===seat);
          if(own)rememberMultiplayerNickname(own.name);
          bossCinematic=createBossCinematic({seat,musicVolume:bridge.campaignCinematicVolume,subtitleLanguage:bridge.campaignSubtitleLanguage,onAction:action=>coordinator?.setBossIntroAction(action)});
          coordinator=createGroupMatch({seat,build:localBuild,dogRoster:bridge.dogRoster,campaignCatalog:bridge.campaignCatalog,rivalScores:bridge.rivalScores,
            guitarMultiplayer:bridge.guitarMultiplayer===true,strategicCoop:bridge.coopStrategic===true,campaignAutoFlow:true,
            readCheckpoint:(keys,gameMode)=>readCoopCheckpoint(keys,roomTabStorage,gameMode),
            saveCheckpoint:(snapshot,ownKey)=>saveCoopCheckpoint(snapshot,ownKey,roomTabStorage),
            quoteLoadout:(kind,level,length,ownedRunId)=>{
              const quote=selectedProfile&&bridge.coopLoadoutQuote?.(selectedProfile.id,kind,level,length,ownedRunId);
              return quote?{allowed:quote.allowed,fromStock:quote.fromStock===true||quote.owned>0,cost:quote.chargeOnLaunch}:null;
            },
            chargeLoadout:(runId,kind,level,length)=>selectedProfile&&bridge.coopLoadoutBuy?.(selectedProfile.id,runId,kind,level,length),
            consumeOwnedLoadout:(runId,kind,level,length)=>selectedProfile&&bridge.coopConsumeOwnedLoadout?.(selectedProfile.id,runId,kind,level,length),
            send:(to,data)=>transport?.send(to,data),getTrack:resolveTrack,
            onState:paint,onError:showCampaignError,onCampaignAccess:acceptRoomProfile,
            onBossIntro:gate=>paintCampaignIntro(gate,coordinator?.getState()),
            onDeparture(player,reason){
              if(player.seat===0&&reason==="left")hostLeft=true;
              const notice=player.name+(reason==="left"?" left the room.":" lost their connection.");
              emit(notice);bridge.notify?.(notice);bridge.playerDeparted?.(player.seat,reason);
            },
            onKick:remote=>transport?.remove(remote),
            onRemoved:()=>void disconnect("The host removed you from the room."),
            async onStart(round){
              clearCampaignIntro();
              resultsNext?.close();resultsNext=null;startedTrack=round.track;
              latestProgress.clear();latestResults=null;
              syncDogsToggle();
              try{
                await bridge.begin(round,{
                  active:()=>token===epoch,
                  roomTrack:resolveTrack(round.track),
                  campaignProfile:round.mode==="coop"?selectedProfile:null,
                  showDogs:dogs.checked,
                  progress:snap=>coordinator?.reportProgress(snap),
                  botAuthority:seat===0,
                  botProgress:(from,snap)=>coordinator?.reportBotProgress(from,snap),
                  botFinish:(from,result)=>coordinator?.finishBot(from,result),
                  result(value){bridge.waitForResults();coordinator?.reportResult(value);},
                  latest:()=>latestProgress,
                  watchDone:()=>{if(token===epoch)bridge.waitForResults();},
                  leave:()=>void disconnect(),
                });
              }catch(e){if(token===epoch){if(round.spectating)emit(e.message);else await disconnect(e.message);}}
            },
            onProgress(from,p){if(lastView?.gameMode==="wuffhero")bridge.guitarUpdate?.(from,p);else{latestProgress.set(from,p.stage);if(p.stage)bridge.update(from,p.stage);}},
            onResults(rows,teamCampaign){
              latestResults=rows;
              resultsNext?.close();
              resultsNext=openResultsNext({track:startedTrack,version:lastView?.version??0});
              lobbyAudio?.stop();
              bridge.results(rows,seat,number,{
                gameMode:lastView?.gameMode,frets:lastView?.frets,
                upNext:lastView?.mode==="coop"?null:resultsNext.adapter,teamCampaign,
                campaignNext:teamCampaign&&!teamCampaign.done&&!teamCampaign.failed&&(teamCampaign.won||teamCampaign.retried)?
                  container=>mountCampaignResult(container):null,
                back:chosen=>{
                  resultsNext?.close();resultsNext=null;
                  if(chosen&&lastView?.mode==="coop"){
                    localPick=chosen;paint();
                    void ready.onclick();
                    return;
                  }
                  if(lastView?.mode==="coop"&&selectedProfile){
                    const latest=bridge.profileSnapshot?.(selectedProfile.id,lastView.gameMode);
                    if(latest&&(lastView.campaign?latest.collections?.join()!==selectedProfile.collections?.join():latest.stages.join()!==selectedProfile.stages.join())){
                      selectedProfile=latest;
                      coordinator?.setCampaignAccess(lastView.campaign?latest.collections??[]:latest.stages,roomDog??latest.dogId,coopProfileKey(latest));
                    }
                  }
                  paint();
                }
              });
            }
          });
          if(kind==="join")consumeInvite();
          else{
            room.hidden=false;panel.hidden=false;
            multiplayer.setAttribute("data-group-room-active","");
            paintCreateProgress();
          }
          room.hidden=false;form.hidden=true;inviteRow.hidden=seat!==0;join.disabled=false;name.disabled=false;
          trackField.hidden=seat!==0;
          emit(seat===0?"Copy the invite link and send it to everyone you want to play with.":"Waiting for the host to choose a mode or song.");
        }
        coordinator.roster(roster);paintInvite();
        for(const [remote,phase] of connections)coordinator.peerState(remote,phase);
      },
      onPeerState(remote,phase){
        if(token!==epoch)return;
        if(kind==="join"&&(phase==="closed"||phase==="failed")){
          void disconnect(hostLeft?"The host left the room.":"Connection to the host was lost. Retry if the room is still open.",false,room.hidden);
          return;
        }
        if(phase==="prepared"){
          emit(nicknameAccepted?"Connecting…":"Connection ready. Confirm your nickname to join.");
          return;
        }
        connections.set(remote,phase);coordinator?.peerState(remote,phase);
        if(phase==="closed"||phase==="failed"){transfer?.cancelPeer(remote);previewTransfer?.cancelPeer(remote);}
        if(phase==="open"){
          timersOff();
          emit("");
        }else if(phase==="failed")emit("A relay connection failed. Try a fresh invite link.");
      },
      onData(remote,data){
        if(token!==epoch||vrLobby?.receive(remote,data)||coopChat.receive(remote,data))return;
        if(data.op==="coop-music-choice"||data.op==="coop-music-library"){
          coopMusic.receive(remote,data);
          if(lastView?.mode==="coop")paintLobbyAudio(lastView,lastView.members.find(row=>row.seat===seat));
        }else if(data.op==="track-packet")receiveTransfer(remote,data);
        else if(data.op==="preview-packet")receiveTransfer(remote,data,true);
        else if(data.op==="refresh-invite"&&seat===0&&data.protocol==="wuffbeat-group-1")void renewInvite(remote);
        else if(data.op==="invite-refresh-status"&&seat!==0&&remote===0&&data.protocol==="wuffbeat-group-1"&&typeof data.message==="string")emit(data.message.slice(0,200));
        else coordinator?.receive(remote,data);
      },
      onError(error){
        if(token!==epoch)return;
        const message=error?.message??"The room connection failed.";
        if(kind==="join")void disconnect(message,false,room.hidden);
        else if(opening && room.hidden)void disconnect(message,false,false,true);
        else emit(message);
      }
    });
      if(kind==="create"){
        await transport.create(pick);
        if(token===epoch&&room.hidden)throw Error("Couldn’t open the room. Try again.");
      }
      else await transport.join(sharedCodes,pick,nicknameGate);
      if(token!==epoch)return;
      if(seat!==0&&!transport.getOpenSeats().length)syncTimer=setTimeout(()=>{if(nicknameAccepted)emit("Still connecting to the host. Check that their room is still open.");},CONNECT_WAIT);
    }catch(error){if(token===epoch)await disconnect(error.message,false,kind==="join"&&room.hidden,kind==="create");}
    finally{if(token===epoch){opening=false;create.disabled=false;join.disabled=kind==="join"&&nicknameAccepted&&room.hidden;paint();}}
  }
  function timersOff(){clearTimeout(syncTimer);syncTimer=null;}
  async function disconnect(message="",pageExit=false,keepInvite=false,failedCreate=false){
    if(!message&&!pageExit)coordinator?.leaveRoom();
    ++epoch;checkingEntry=false;finishDecision(false);timersOff();clearTimeout(versionTimer);versionTimer=null;
    const releaseTab=releaseRoomTab;releaseRoomTab=null;
    confirmNickname?.(null);confirmNickname=null;nicknameAccepted=false;autoStartRevision=null;priorSongPermission=null;priorCoHost=null;
    const old=transport;
    transport=null;
    resultsNext?.close();resultsNext=null;startedTrack=null;
    clearCampaignIntro();
    bossCinematic?.close();bossCinematic=null;
    bridge.closeRoomShop?.();releaseRoomShop();
    vrLobby?.close();room.removeAttribute("data-vr-mode");
    coordinator?.close();coordinator=null;
    coopChat.reset();loadoutSignature="";clearCoopMusic();lobbyAudio?.stop();previewTransfer?.close();previewTransfer=null;previewOffer=null;previewKey=null;previewRequested=false;previewMessage="";previewOffered.clear();
    transfer?.close();transfer=null;activeKey=null;restoring=null;offered.clear();downloaded.clear();queuedSources.clear();queuedFiles.clear();
    pendingDownload=null;if(dialog.open)dialog.close();packing=false;libraryKey="";search.value="";if(scopeFilter)scopeFilter.value="all";if(sortFilter)sortFilter.value="library";trackNotice("");
    localPick="";localRevision=null;rosterPaint="";openPlayer=null;closeBotPicker();shownMode=null;selectedProfile=null;roomDog=null;clearPendingProfile();requestedFfaDog=null;noticedFfaDog=null;bridge.closeProfile?.();seat=null;roster=[];lastView=null;opening=false;latestResults=null;
    bridge.abort();room.hidden=true;form.hidden=true;panel.hidden=true;
    paintCreateProgress();
    create.disabled=join.disabled=name.disabled=false;
    multiplayer.removeAttribute("data-group-room-active");
    retryInvite=Boolean(keepInvite&&shared&&!pageExit);
    if(!retryInvite)shared=sharedCodes=sharedInviter="";
    freshCodes=null;codeValue="";roomCodes.clear();renewingInvite=false;
    paintInvite(null);
    if(!pageExit){
      if(retryInvite){
        panel.hidden=form.hidden=false;
        multiplayer.setAttribute("data-group-room-active","");
        join.textContent="Retry join";
        emit(message||"Could not connect. Try again if the room is still open.");
        join.focus({preventScroll:true});
      }else{
        consumeInvite();
        tellEntry(message);
        if(inviteInput)inviteInput.value="";
        if(message)(failedCreate?create:inviteInput)?.focus({preventScroll:true});
      }
    }
    try {
      const closing=old?.close();
      if(pageExit)releaseTab?.();
      await closing;
    }catch{}finally{releaseTab?.();}
  }
  create.onclick=()=>void connect("create");
  el("groupLobbyCancel").onclick=()=>void disconnect();
  const inviteEntry=el("groupInviteEntry"), inviteError=el("groupInviteError");
  if(inviteEntry){
    const tellInvite=message=>{
      inviteError.hidden=!message;inviteError.textContent=message;
      if(message)inviteInput.setAttribute("aria-invalid","true");else inviteInput.removeAttribute("aria-invalid");
    };
    inviteInput.oninput=()=>tellInvite("");
    inviteEntry.onsubmit=event=>{
      event.preventDefault();
      const invitation=parseRoomInvite(inviteInput.value.trim(),location.origin);
      if(!invitation?.code){
        tellInvite("Paste the full WuffBeat invite link from your friend.");
        inviteInput.focus();
        return;
      }
      tellInvite("");
      showInvitation(invitation);
    };
  }
  form.onsubmit=event=>{
    event.preventDefault();
    const entered=name.value.trim()||bridge.nickname();
    if(retryInvite){void connect("join",false,entered);return;}
    if(!confirmNickname)return;
    nicknameAccepted=true;join.disabled=name.disabled=true;
    const confirm=confirmNickname;confirmNickname=null;
    emit("Connecting…");
    confirm(entered);
  };
  leave.onclick=()=>void disconnect();
  copyInvite.onclick=async()=>{if(!link.value)return;try{await navigator.clipboard.writeText(link.value);emit("Invite link copied.");}catch{link.focus();link.select();}};
  function chooseDifficulty(id){
    if(!(lastView?.campaign?DIFFICULTIES:levels(resolveTrack(lastView?.track))).includes(id))return;
    localPick=id;selectedDifficulty=id;
    if(!coordinator?.setReady(id,false)&&lastView?.campaign){
      localPick=lastView.members.find(row=>row.seat===seat)?.difficulty??"";
      emit("Could not change your difficulty. Check the room connection.");
    }
    paint();
  }
  if(legacyDifficulty)difficulty.onchange=()=>chooseDifficulty(difficulty.value);

  function cancelOwnReady(){
    const view=lastView, own=view?.members?.find(p=>p.seat===seat);
    if(!coordinator||view?.phase!=="lobby"||!own?.connected||!own.ready)return;
    autoStartRevision=null;
    if(!coordinator.setReady(own.difficulty??selectedDifficulty,false)){
      emit("Could not cancel ready. Check the room connection.");
    }else if(controlsLobby(view)){
      ready.focus({preventScroll:true});
    }
  }
  if(cancelReady)cancelReady.onclick=cancelOwnReady;
  ready.onclick=async()=>{
    if(!coordinator||opening)return;
    const view=lastView, own=view?.members?.find(p=>p.seat===seat), selected=selectedDifficulty, token=epoch;
    if(view?.phase!=="lobby"||!own)return;
    const isHost=view.hostSeat===seat;
    const canControlLobby=controlsLobby(view);
    if(own.ready&&!canControlLobby){cancelOwnReady();return;}
    if(versionStatus(view).older.length)return;
    if(view.campaign?.automaticStart){
      if(canControlLobby){
        bridge.unlockRoomAudio?.();
        if(!coordinator.startRound())emit("The campaign cannot start yet. Check the players, difficulty, and track.");
      }
      return;
    }
    const active=view.members.filter(p=>isPlayerPlace(p.place));
    const othersReady=view.members.filter(p=>p.connected).length>=(view.campaign?1:2)&&active.length>0&&active.every(p=>p.seat===seat||p.connected&&p.ready);
    if(!isPlayerPlace(own.place)){if(canControlLobby&&othersReady&&!coordinator.startRound())emit("Wait until every player is ready.");return;}
    if(own.ready){
      if(canControlLobby){
        if(othersReady&&!coordinator.startRound())emit("Wait until every player is ready.");
      }
      return;
    }
    if(!view.track)return;
    autoStartRevision=isHost&&othersReady?view.revision:null;
    opening=true;paint();
    try{
      const preparing=view.campaign?.stage?.rivals?.includes(BOSS_RIVAL)?bossChallenge(selected)?.difficulty??selected:selected;
      await bridge.prepare(resolveTrack(view.track),preparing,view);
      const look=bridge.watchLook?.();
      if(view.mode!=="coop")requestedFfaDog=look?.dogId;
      if(token===epoch&&lastView?.revision===view.revision&&!coordinator.setReady(selected,true,look)){
        autoStartRevision=null;emit("The room changed. Ready up again.");
      }
    }catch(error){if(token===epoch){autoStartRevision=null;emit(error.message);}}
    finally{if(token===epoch){opening=false;paint();}}
  };
  function checkInviteAddress(){
    const invitation=parseRoomInvite(location.href,location.origin);
    if(invitation)showInvitation(invitation);
  }
  window.addEventListener("hashchange",checkInviteAddress);
  window.addEventListener("pagehide",()=>void disconnect("",true));
  const launchUrl=new URL(location.href), resumeBuild=launchUrl.searchParams.get("wbBuild");
  let resumeCreate=false;
  try{
    resumeCreate=Boolean(resumeBuild&&sessionStorage.getItem(actionKey)===resumeBuild);
    if(resumeCreate&&localBuild&&compareBuild(localBuild,resumeBuild)>=0)sessionStorage.removeItem(actionKey);
  }catch{}
  if(resumeBuild&&localBuild&&compareBuild(localBuild,resumeBuild)>=0){
    launchUrl.searchParams.delete("wbBuild");launchUrl.searchParams.delete("wbReload");
    history.replaceState(history.state,"",launchUrl);
  }
  checkInviteAddress();
  if(resumeCreate&&!new URLSearchParams(location.hash.slice(1)).has("group")&&!checkingEntry)void connect("create");
  document.documentElement.removeAttribute("data-room-create-resume");
}
