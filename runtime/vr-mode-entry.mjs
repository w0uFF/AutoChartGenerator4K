import {createVrMasteryGate} from "./freeplay-mastery-result.mjs?v=1";
export const VR_MODE = 'kibble-run';
export const VR_MODE_LABEL = 'WuffbeatVR';

export function mountVrModeEntry({ quietPreview, onAudioActivity=()=>{}, onDiscordPresence=()=>{}, previewVolume=()=>.35, onAudio=()=>{}, onRegenerate=()=>{}, getMasteryProfile=()=>null, awardMastery=()=>"" }) {
 const mastery=createVrMasteryGate(getMasteryProfile,awardMastery);
 const byId = id => document.getElementById(id);
 const multiplayer = byId('multiplayerView');
 const multiplayerPane = byId('multiplayerKibbleRun');
 const soloPane = byId('soloKibbleRun');
 const landing = byId('libraryView');
 let current = null, frame = null, tab = 'home', soloChoice = false, importReady = false, queuedTrack = null;
 const modeUrl = new URL('vr-a/', document.baseURI);
 const requested = new URL(location.href);
 let invite = new URLSearchParams(requested.hash.slice(1)).get('vrroom') ?? '';
 if (!/^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/.test(invite)) invite = '';
 const requestedVrRoom = requested.searchParams.get('view') === 'multiplayer' &&
  (requested.searchParams.get('mode') === VR_MODE || Boolean(invite));
 function show(pane, surface) {
  if (current === pane) return;
  mastery.clear();
  if(frame)onDiscordPresence(null);
  frame?.remove();
  frame = null;
  importReady=false;queuedTrack=null;
  if (current === soloPane) onAudioActivity(false);
  if (current) current.hidden = true;
  current = pane;
  if (!pane) return;
  if(surface==="multiplayer")quietPreview();
  const fallback = new URL(modeUrl);
  const ownUrl = new URL(modeUrl);
  ownUrl.searchParams.set('embed', surface);
  ownUrl.searchParams.set('content','single-generator');
  if (surface === 'multiplayer') {
   fallback.searchParams.set('mode', 'multiplayer');
   const back = new URL(requested);
   back.searchParams.delete('mode');
   back.hash = '';
   pane.querySelector('[data-vr-back]').href = back.href;
   if (invite) ownUrl.hash = fallback.hash = new URLSearchParams({ vrroom: invite });
  }
  pane.querySelector('.kibble-standalone').href = fallback.href;
  frame = document.createElement('iframe');
  frame.title = surface === 'freeplay' ? 'WuffbeatVR preview and controls' : 'WuffbeatVR private rooms';
  frame.allow = 'xr-spatial-tracking; fullscreen';
  frame.allowFullscreen = true;
  frame.src = ownUrl.href;
  pane.append(frame);
  pane.hidden = false;
 }
 function paint() {
  const pulseRoom = multiplayer.hasAttribute('data-group-room-active') || !byId('groupBetaPanel').hidden;
  const multiActive = !pulseRoom && tab === 'multiplayer' && requestedVrRoom;
  const soloActive = tab === 'free' && soloChoice;
  landing.toggleAttribute('data-kibble-run', soloActive);
  multiplayer.toggleAttribute('data-kibble-run', multiActive);
  byId('menu').toggleAttribute('data-kibble-run', soloActive || multiActive);
  if (soloActive) show(soloPane, 'freeplay');
  else if (multiActive) show(multiplayerPane, 'multiplayer');
  else show(null);
 }
 const groupPanel = byId('groupBetaPanel');
 const observer = new MutationObserver(paint);
 observer.observe(groupPanel, { attributes: true, attributeFilter: ['hidden'] });
 observer.observe(multiplayer, { attributes: true, attributeFilter: ['data-group-room-active'] });
 function deliverTrack(){
  if(!importReady||!queuedTrack||current!==soloPane||!frame?.contentWindow)return;
  frame.contentWindow.postMessage({type:'wuffbeat-vr-open-track',track:queuedTrack},modeUrl.origin);
  queuedTrack=null;
 }
 window.addEventListener('message', event => {
  if (!frame || event.origin !== modeUrl.origin || event.source !== frame.contentWindow) return;
  if (event.data?.type === 'wuffbeat-vr-discord-presence' && typeof event.data.active === 'boolean') {
   onDiscordPresence({...event.data,multiplayer:current===multiplayerPane});return;
  }
  if(current===soloPane&&event.data?.type==='wuffbeat-vr-audio-activity' &&typeof event.data.active==='boolean'){
   onAudioActivity(event.data.active);
   if(event.data.active&&Number.isSafeInteger(event.data.request))frame.contentWindow?.postMessage({type:'wuffbeat-vr-audio-paused',request:event.data.request,volume:previewVolume()},modeUrl.origin);
   return;
  }
  if (current===soloPane&&event.data?.type==='wuffbeat-vr-audio-picked'&&event.data.file instanceof File){onAudio(event.data.file);return;}
  if (current===soloPane&&event.data?.type==='wuffbeat-vr-regenerate'&&/^[a-z0-9-]{1,80}$/.test(event.data.track?.id??'')&&typeof event.data.track.title==='string'){
   onRegenerate({id:event.data.track.id,title:event.data.track.title.slice(0,120)});return;
  }
  if (current===soloPane&&event.data?.type==='wuffbeat-vr-import-ready'){importReady=true;deliverTrack();return;}
  if (current===soloPane&&event.data?.type==='wuffbeat-vr-mastery-start'){mastery.start(event.data);return;}
  if (current===soloPane&&event.data?.type==='wuffbeat-vr-mastery-finish'){
   const message=mastery.finish(event.data);
   if(message)frame.contentWindow?.postMessage({type:'wuffbeat-vr-mastery-status',message},modeUrl.origin);
   return;
  }
  if (event.data?.type !== 'wuffbeat-kibble-size' || !Number.isSafeInteger(event.data.height)) return;
  frame.style.height = Math.min(2800, Math.max(300, event.data.height)) + 'px';
 });
 window.addEventListener('pagehide', event => { if (!event.persisted) show(null); });
 return {
  sync({ page, solo }) { tab = page; soloChoice = solo; paint(); },
  selectTrack(id){ if(current!==soloPane||!(/^[a-z0-9-]{1,80}$/).test(id))return false;queuedTrack=id;deliverTrack();return true; },
  isSolo() { return tab === 'free' && soloChoice; }
 };
}
