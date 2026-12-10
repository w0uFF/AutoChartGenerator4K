import {createVrMasteryGate} from "./freeplay-mastery-result.mjs?v=1";
export const VR_MODE = 'kibble-run';
export const VR_MODE_LABEL = 'KibbleRunVR';

export function mountVrModeEntry({ refreshSelect, quietPreview, getMasteryProfile=()=>null, awardMastery=()=>"" }) {
 const mastery=createVrMasteryGate(getMasteryProfile,awardMastery);
 const byId = id => document.getElementById(id);
 const multiplayer = byId('multiplayerView');
 const multiplayerPicker = byId('multiplayerGameMode');
 const multiplayerPane = byId('multiplayerKibbleRun');
 const soloPane = byId('soloKibbleRun');
 const landing = byId('libraryView');
 let current = null, frame = null, tab = 'home', soloChoice = false;
 const modeUrl = new URL('vr-a/', document.baseURI);
 const requested = new URL(location.href);
 let invite = new URLSearchParams(requested.hash.slice(1)).get('vrroom') ?? '';
 if (!/^[A-HJ-NP-Z2-9]{6}(?:\.[A-HJ-NP-Z2-9]{6}){0,4}$/.test(invite)) invite = '';
 if (requested.searchParams.get('view') === 'multiplayer' &&
     (requested.searchParams.get('mode') === VR_MODE || invite)) {
  multiplayerPicker.value = VR_MODE;
 }
 function show(pane, surface) {
  if (current === pane) return;
  mastery.clear();
  frame?.remove();
  frame = null;
  if (current) current.hidden = true;
  current = pane;
  if (!pane) return;
  quietPreview();
  const fallback = new URL(modeUrl);
  const ownUrl = new URL(modeUrl);
  ownUrl.searchParams.set('embed', surface);
  if (surface === 'multiplayer') {
   fallback.searchParams.set('mode', 'multiplayer');
   if (invite) ownUrl.hash = fallback.hash = new URLSearchParams({ vrroom: invite });
  }
  pane.querySelector('a').href = fallback.href;
  frame = document.createElement('iframe');
  frame.title = surface === 'freeplay' ? 'KibbleRunVR VR preview and controls' : 'KibbleRunVR VR private rooms';
  frame.allow = 'xr-spatial-tracking; fullscreen';
  frame.allowFullscreen = true;
  frame.src = ownUrl.href;
  pane.append(frame);
  pane.hidden = false;
 }
 function paint() {
  const pulseRoom = multiplayer.hasAttribute('data-group-room-active') || !byId('groupBetaPanel').hidden;
  const multiActive = !pulseRoom && tab === 'multiplayer' && multiplayerPicker.value === VR_MODE;
  const soloActive = tab === 'free' && soloChoice;
  landing.toggleAttribute('data-kibble-run', soloActive);
  multiplayer.toggleAttribute('data-kibble-run', multiActive);
  byId('menu').toggleAttribute('data-kibble-run', soloActive || multiActive);
  byId('multiplayerModeBar').hidden = pulseRoom;
  if (soloActive) show(soloPane, 'freeplay');
  else if (multiActive) show(multiplayerPane, 'multiplayer');
  else show(null);
 }
 multiplayerPicker.addEventListener('change', () => {
  if (multiplayerPicker.value !== VR_MODE) invite = '';
  paint();
  refreshSelect(multiplayerPicker);
 });
 const groupPanel = byId('groupBetaPanel');
 const observer = new MutationObserver(paint);
 observer.observe(groupPanel, { attributes: true, attributeFilter: ['hidden'] });
 observer.observe(multiplayer, { attributes: true, attributeFilter: ['data-group-room-active'] });
 window.addEventListener('message', event => {
  if (!frame || event.origin !== modeUrl.origin || event.source !== frame.contentWindow) return;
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
  isSolo() { return tab === 'free' && soloChoice; }
 };
}
