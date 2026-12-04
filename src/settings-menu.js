import {fallbackRemovedSkinSettings} from './custom-skin-manager.js';
import {mountSoundSettings,soundSettingsMarkup} from './sound-settings.js';
import {normalizeSoundFx} from './sound-effects.js';
import {CENTER_PLAYFIELD,SCROLL_DIRECTIONS} from './playfield-preferences.js';
import {normalizeNickname,DEFAULT_PLAYER_NAME,MAX_NICKNAME_LENGTH} from './player-profile.js';
import {refreshSelectMenus} from './select-menu.js';
import {normalizeHudLayout,normalizeHudVisibility} from './hud-layout.js';
import {timingCalibrationMarkup,mountTimingCalibration} from './timing-calibration.js';
import {DEFAULT_SETTINGS,DEFAULT_KEYS,DEFAULT_ALT_KEYS} from './store.js';
import {bindingIsTaken,isBindableKey} from './bindings.js';
import {gamepadSettingsMarkup,mountGamepadSettings} from './gamepad-settings.js';
import {skinPanelMarkup,mountSkinPanel} from './skin-panel.js';

export const SETTINGS_SECTION=Object.freeze({GENERAL:0,TIMING:2,DISPLAY:4});
const sections=[
 ['General','Your profile and everyday preferences.','M5 7h14M5 12h14M5 17h14'],
 ['Audio','Balance game audio and song previews.','M4 10v4h4l5 4V6l-5 4Zm12-1a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10'],
 ['Timing','Tune sync, scroll speed and the start countdown.','M12 8v4l3 2m4-2a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z'],
 ['Controls','Assign the four keys you play with.','M3 7h18v10H3Zm3 3h1m2 0h1m2 0h1m2 0h1m2 0h1M7 14h10'],
 ['Display','Customize the playfield and visibility.','M4 5h16v11H4Zm5 15h6m-3-4v4'],
 ['Storage','Keep control of the library on this device.','M4 6h16v5H4Zm0 7h16v5H4Zm3-5h1m-1 7h1'],
 ['Skins','Mix note and HUD styles or bring your own.','m12 4 8 4-8 4-8-4Zm-8 8 8 4 8-4M4 16l8 4 8-4'],

];
const glyph=path=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const settingsPane=(i,content)=>`<section class="settings-pane" id="settingsPane${i}" role="tabpanel" data-settings-pane="${i}" aria-labelledby="settingsTab${i}"${i?' hidden':''}>
 <div class="settings-pane-heading"><h3>${sections[i][0]}</h3><p>${sections[i][1]}</p></div>
 ${content}
</section>`;
export function makeSettings({store,save,show,close,modal,keyName,toast,onSave,onCalibrationStart,onHudEdit,onSoundPreview,skinAllowed}){
 return ({fromPause=false,onlineMatch=false,allowHudEdit=true,section=0,returnToHud=null}={})=>{
  const s=store.settings;
  const settingsDialog=modal;
  const html=`<div class="settings-shell">
   <div class="settings-header">
    <div><span class="eyebrow">PERSONAL PREFERENCES</span><h2 id="settingsTitle"><span data-wordmark="settings"><span class="word-copy">Player settings</span></span></h2>${onlineMatch?'<p class="settings-pause-context">This match keeps playing while Settings is open.</p>':fromPause?'<p class="settings-pause-context">Paused. HUD, highway skin, scroll direction, hallway and volume apply now. Other changes apply to the next run.</p>':''}</div>
    <span class="settings-device" aria-label="Settings are stored on this device">${glyph('M6 4h12v16H6Zm5 13h2')}<span>THIS DEVICE</span></span>
   </div>
   <div class="settings-layout">
    <div class="settings-tabs" role="tablist" aria-label="Settings categories">${sections.map(([name,,path],i)=>`<button type="button" class="settings-tab" id="settingsTab${i}" role="tab" data-settings-section="${i}" aria-controls="settingsPane${i}" aria-selected="${i===0}" tabindex="${i===0?'0':'-1'}">${glyph(path)}<span data-wordmark="${name.toLowerCase()}"><span class="word-copy">${name}</span></span></button>`).join('')}</div>
    <div class="settings-scroll" id="settingsScroll">
     ${settingsPane(0,`
      <div class="settings-group">
       <label class="settingrow profile-nickname"><span class="settings-label">Player nickname<small>Used for new Free Play runs and replays.</small></span><input id="optNickname" type="text" maxlength="${MAX_NICKNAME_LENGTH}" placeholder="${DEFAULT_PLAYER_NAME}" autocomplete="off" spellcheck="false"></label>
       <label class="settingrow"><span class="settings-label">Auto-record runs<small>Save solo and multiplayer videos on this device only. Keep the game tab in focus.</small></span><input id="optAutoRecord" type="checkbox" class="settings-switch"></label>
       <label class="settingrow"><span class="settings-label">Auto-preview songs<small>Play a preview when you choose a song.</small></span><input id="optAutoplay" type="checkbox" class="settings-switch"></label>
      </div>
      <details class="settings-note settings-recording-details"><summary>How automatic recording works</summary><p>Download saved videos from Results or History. The game keeps up to five videos within 512 MiB. It uses MP4 when supported, otherwise WebM. Nothing is uploaded.</p></details>
     `)}
     ${settingsPane(1,`
      <div class="settings-group">
       <label class="settingrow"><span class="settings-label">Game volume<small>Music during a run.</small></span><span class="volume-control"><input id="optVolume" type="range" min="0" max="1" step=".01"><output for="optVolume"></output></span></label>
       <label class="settingrow"><span class="settings-label">Preview volume<small>Music in the song browser.</small></span><span class="volume-control"><input id="optPreviewVolume" type="range" min="0" max="1" step=".01"><output for="optPreviewVolume"></output></span></label>
      </div>
      ${soundSettingsMarkup}
     `)}
     ${settingsPane(2,`
      <div class="settings-group">
       <label class="settingrow"><span class="settings-label">Scroll lead<small>Lower values make the notes travel faster.</small></span><span class="settings-unit"><input id="optSpeed" type="number" min=".5" max="3" step=".05"><small>s</small></span></label>
       <label class="settingrow"><span class="settings-label">Timing offset<small>Try a negative value if your audio arrives late.</small></span><span class="settings-unit"><input id="optOffset" type="number" min="-250" max="250" step="1"><small>ms</small></span></label>
       ${timingCalibrationMarkup}
       <label class="settingrow"><span class="settings-label">Start countdown</span><select id="optCountdown"><option value="1">1 second</option><option value="3">3 seconds</option><option value="5">5 seconds</option></select></label>
      </div>
     `)}
     ${settingsPane(3,`
      <div id="bindKeys" class="key-bindings"></div>
      <p class="settings-note">Choose a primary and optional second key per lane. Press Delete to clear a second key, or Escape to cancel a binding.</p>
      ${gamepadSettingsMarkup}
     `)}
     ${settingsPane(4,`
      <div class="settings-group">
       <label class="settingrow"><span class="settings-label">Note direction<small>Choose how notes approach the hit line. Timing stays the same.</small></span><select id="optDirection">${Object.entries(SCROLL_DIRECTIONS).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
       <label class="settingrow"><span class="settings-label">Gameplay background visibility<small>Reduce background detail without changing lanes or notes.</small></span><select id="optHallway"><option value="full">Full</option><option value="dim">Dimmed</option><option value="off">Off</option></select></label>
       <label class="settingrow"><span class="settings-label">Input overlay<small>Show key presses in gameplay. Replays always show the recorded keys.</small></span><input id="optInputOverlay" type="checkbox" class="settings-switch"></label>
       <label class="settingrow"><span class="settings-label">Show FPS<small>Display live frames per second during gameplay. Hidden in replay videos.</small></span><input id="optShowFPS" type="checkbox" class="settings-switch"></label>
       <label class="settingrow"><span class="settings-label">Renderer</span><select id="optRenderer"><option value="auto">Auto (WebGL preferred)</option><option value="canvas">Canvas compatibility</option></select></label>
      </div>
      <div class="settings-note settings-hud-entry">
       <strong>In-game HUD editor</strong>
       <p>Move one widget, the whole HUD, or the playfield itself. The editor previews your saved display settings. Unsaved Options changes stay in this dialog.</p>
       ${onHudEdit&&allowHudEdit?'<button id="openHudLiveEditor" type="button" class="secondary">Edit HUD in game</button>':''}
      </div>
     `)}
     ${settingsPane(5,`
      <div class="settings-note"><strong>Your library stays on this device.</strong><p>Imported audio and charts are stored in this browser profile for this address. There is no account, upload or sync. Clearing site data removes them; keep your original files.</p></div>
      <button id="keepLibrary" class="secondary settings-inline-action" type="button">Request persistent storage</button><p id="storageNotice" role="status"></p>
     `)}
     ${settingsPane(6,skinPanelMarkup)}
    </div>
   </div>
   <div class="settings-actions">
    <button id="resetOpts" class="settings-reset" type="button">Restore defaults</button>
    <div class="settings-commit"><button id="closeOpts" class="secondary" type="button"><span data-wordmark="cancel"><span class="word-copy">Cancel</span></span></button><button id="saveOpts" class="primary" type="button"><span data-wordmark="save-settings"><span class="word-copy">Save settings</span></span></button></div>
   </div>
  </div>`;
  const el=id=>settingsDialog.querySelector('#'+id);
  const number=(id,lo,hi,fallback)=>{const x=el(id).valueAsNumber;return Number.isFinite(x)?Math.max(lo,Math.min(hi,x)):fallback;};
  let keys=[...s.keys],altKeys=[...s.altKeys],awaiting=null,hudLayout=normalizeHudLayout(s.hudLayout),hudVisibility=normalizeHudVisibility(s.hudVisibility),playfieldPosition=s.playfieldPosition;
  let soundOptions,inputOverlayChanged=false;
  const fields={optVolume:'volume',optPreviewVolume:'previewVolume',optSpeed:'speed',optOffset:'offset',optCountdown:'countdown',optHallway:'hallway',optDirection:'direction',optRenderer:'renderer'};
  const values=p=>{
   for(const [id,key] of Object.entries(fields))el(id).value=String(p[key]);
   soundOptions?.set(normalizeSoundFx(p.soundFx));
   el('optNickname').value=p.nickname;el('optAutoRecord').checked=p.autoRecordRuns;el('optAutoplay').checked=p.previewAutoplay;el('optShowFPS').checked=p.showFPS;el('optInputOverlay').checked=p.hudVisibility?.inputOverlay??p.inputOverlay;refreshSelectMenus(modal);
   for(const id of ['optVolume','optPreviewVolume'])el(id).nextElementSibling.value=Math.round(Number(el(id).value)*100)+'%';
  };
  show(html,{saveOpts:()=>{
   const gameplay=panel.gameplayBackground();
   Object.assign(s,{nickname:normalizeNickname(el('optNickname').value),soundFx:normalizeSoundFx(soundOptions.read()),volume:number('optVolume',0,1,.8),previewVolume:number('optPreviewVolume',0,1,.6),
    speed:number('optSpeed',.5,3,1.55),offset:number('optOffset',-250,250,0),
    autoRecordRuns:el('optAutoRecord').checked,showFPS:el('optShowFPS').checked,previewAutoplay:el('optAutoplay').checked,inputOverlay:el('optInputOverlay').checked,countdown:Number(el('optCountdown').value),
    hallway:el('optHallway').value,direction:el('optDirection').value,playfieldPosition,renderer:el('optRenderer').value,highwaySkin:panel.highwaySkin(),gameplayBackgroundSkin:gameplay.skin,gameplayBackgroundOverrides:gameplay.overrides,skinId:panel.selected().notes,hudId:panel.selected().hud,keys:[...keys],altKeys:[...altKeys],gamepadBindings:padEditor.read(),hudLayout,hudVisibility});
   save();close();onSave();
  },closeOpts:close,resetOpts:()=>{
   values(DEFAULT_SETTINGS);inputOverlayChanged=true;keys=[...DEFAULT_KEYS];altKeys=[...DEFAULT_ALT_KEYS];awaiting=null;renderKeys();padEditor.set(undefined);panel.reset();panel.resetBackground();panel.resetHighway();hudLayout={};hudVisibility={};playfieldPosition=CENTER_PLAYFIELD;calibration.stop();
  },keepLibrary:async()=>{
   const notice=el('storageNotice');
   try{
    const granted=await (navigator.storage?.persist?.()??false);
    notice.textContent=granted?'Persistent storage is active for this site.':'The browser did not grant persistent storage. Imports are still stored locally.';
   }catch{notice.textContent='Persistent storage is unavailable in this browser.';}
  }});
  const padEditor=mountGamepadSettings(el('gamepadSettings'),{value:returnToHud?.gamepadBindings??s.gamepadBindings,showToast:toast,onBegin:()=>{awaiting=null;renderKeys();}});
  soundOptions=mountSoundSettings({root:settingsDialog,onPreview:onSoundPreview});
  const previousLabel=modal.getAttribute('aria-labelledby'),shell=modal.querySelector('.settings-shell');
  modal.setAttribute('aria-labelledby','settingsTitle');
  const panel=mountSkinPanel({el,saveButton:el('saveOpts'),notes:returnToHud?.skin.notes??s.skinId,hud:returnToHud?.skin.hud??s.hudId,highwaySkin:returnToHud?.highwaySkin??s.highwaySkin,gameplayBackground:returnToHud?.gameplayBackground??{skin:s.gameplayBackgroundSkin,overrides:s.gameplayBackgroundOverrides},skinAllowed,onRemoved:ids=>{
   if(fallbackRemovedSkinSettings(s,ids)&&!save())toast('The skin was removed. Could not save fallback preferences; the game will choose a default.');
  }});
  el('openHudLiveEditor')?.addEventListener('click',()=>onHudEdit({fromPause,settingsReturn:{
   scrollTop:el('settingsScroll').scrollTop,sectionPath:[...sectionPath],keys:[...keys],altKeys:[...altKeys],gamepadBindings:padEditor.read(),
   hudLayout,hudVisibility,playfieldPosition,inputOverlayChanged,skin:{...panel.selected()},highwaySkin:panel.highwaySkin(),gameplayBackground:panel.gameplayBackground(),soundFx:soundOptions.read(),
   controls:Object.fromEntries([...Object.keys(fields),'optNickname','optAutoRecord','optAutoplay','optInputOverlay','optShowFPS'].map(id=>{
    const control=el(id);return [id,control.type==='checkbox'?control.checked:control.value];
   }))
  }}));
  el('optInputOverlay').addEventListener('change',()=>{inputOverlayChanged=true;delete hudVisibility.inputOverlay;});
  const calibration=mountTimingCalibration(el('timingCalibration'),{onStart:onCalibrationStart,onApply:ms=>{el('optOffset').value=String(ms);}});
  function focusSlot(lane,slot){
   el('bindKeys').querySelector(`button[data-lane="${lane}"][data-slot="${slot}"]`)?.focus();
  }
  function renderKeys(){
   el('bindKeys').replaceChildren(...keys.map((key,i)=>{
    const row=document.createElement('div');row.className='key-binding-card';
    const label=document.createElement('span');label.className='key-binding-lane';label.textContent=`Lane ${i+1}`;row.append(label);
    [key,altKeys[i]].forEach((value,slot)=>{
     const b=document.createElement('button'),kbd=document.createElement('kbd'),name=document.createElement('span');
     b.type='button';b.className='secondary';b.dataset.lane=i;b.dataset.slot=slot;
     name.textContent=slot===0?'Primary':'Second';
     const active=awaiting?.lane===i&&awaiting.slot===slot;
     kbd.textContent=active?'…':value?keyName(value):'Unbound';
     b.append(name,kbd);b.setAttribute('aria-pressed',String(active));b.setAttribute('aria-label',`Lane ${i+1} ${name.textContent}: ${kbd.textContent}`);
     b.addEventListener('click',()=>{padEditor.cancel();awaiting={lane:i,slot};renderKeys();focusSlot(i,slot);});
     row.append(b);
    });return row;
   }));
  }
  function capture(e){
   if(!modal.open||!awaiting)return;
   e.preventDefault();e.stopImmediatePropagation();
   if(e.repeat)return;
   const {lane,slot}=awaiting;
   if(e.code==='Escape'){awaiting=null;renderKeys();focusSlot(lane,slot);return;}
   if(slot===1&&(e.code==='Delete'||e.code==='Backspace'))altKeys[lane]=null;
   else{
    if(!isBindableKey(e.code)||bindingIsTaken({keys,altKeys},e.code,lane,slot)){
     toast('Choose a unique letter, number or arrow.');return;
    }
    (slot===0?keys:altKeys)[lane]=e.code;
   }
   awaiting=null;renderKeys();focusSlot(lane,slot);
  }
  document.addEventListener('keydown',capture,true);
  const tablist=modal.querySelector('.settings-tabs');
  const tabs=[...tablist.querySelectorAll('[data-settings-section]')], panes=[...modal.querySelectorAll('[data-settings-pane]')];
  const compact=matchMedia('(max-width: 660px)');
  const orientation=()=>tablist.setAttribute('aria-orientation',compact.matches?'horizontal':'vertical');
  orientation();compact.addEventListener('change',orientation);
  modal.addEventListener('close',()=>{
   document.removeEventListener('keydown',capture,true);
   padEditor.destroy();
   compact.removeEventListener('change',orientation);
   if(shell.isConnected&&modal.getAttribute('aria-labelledby')==='settingsTitle'){
    if(previousLabel===null)modal.removeAttribute('aria-labelledby');
    else modal.setAttribute('aria-labelledby',previousLabel);
   }
  },{once:true});
  let sectionPath=[0];
  let active=0;
  function activate(i,focus=false,{record=true}={}){
   if(record&&i!==active){
    const previous=sectionPath.lastIndexOf(i);
    sectionPath=previous>=0?sectionPath.slice(0,previous+1):[...sectionPath,i];
   }
   active=i;
   padEditor.setActive(i===3);
   awaiting=null;renderKeys();
   for(const [index,tab] of tabs.entries()){
    tab.setAttribute('aria-selected',String(index===i));tab.tabIndex=index===i?0:-1;
    panes[index].hidden=index!==i;
   }
   el('settingsScroll').scrollTop=0;
   if(i!==1)calibration.stop();
   if(focus)tabs[i].focus({preventScroll:true});
   const rail=tablist.getBoundingClientRect(), selected=tabs[i].getBoundingClientRect();
   if(compact.matches){
    if(selected.right>rail.right)tablist.scrollLeft+=selected.right-rail.right;
    else if(selected.left<rail.left)tablist.scrollLeft-=rail.left-selected.left;
   }else if(selected.bottom>rail.bottom)tablist.scrollTop+=selected.bottom-rail.bottom;
   else if(selected.top<rail.top)tablist.scrollTop-=rail.top-selected.top;
  }
  for(const [i,tab] of tabs.entries())tab.onclick=()=>activate(i);
  tablist.addEventListener('keydown',e=>{
   const i=tabs.indexOf(e.target);
   if(i<0)return;
   const move=compact.matches?{ArrowRight:1,ArrowLeft:-1}:{ArrowDown:1,ArrowUp:-1};
   let next;
   if(e.key==='Home')next=0;
   else if(e.key==='End')next=tabs.length-1;
   else if(Object.hasOwn(move,e.key))next=(i+move[e.key]+tabs.length)%tabs.length;
   else return;
   e.preventDefault();activate(next,true);
  });
  values(s);
  if(returnToHud){
   keys=[...returnToHud.keys];altKeys=[...returnToHud.altKeys];
   hudLayout=returnToHud.hudLayout;hudVisibility=returnToHud.hudVisibility;playfieldPosition=returnToHud.playfieldPosition;
   inputOverlayChanged=returnToHud.inputOverlayChanged;
   soundOptions.set(returnToHud.soundFx);
   for(const [id,value] of Object.entries(returnToHud.controls)){
    const control=el(id);
    if(control.type==='checkbox')control.checked=value;
    else control.value=value;
   }
   for(const id of ['optVolume','optPreviewVolume'])el(id).nextElementSibling.value=Math.round(Number(el(id).value)*100)+'%';
   refreshSelectMenus(modal);
   sectionPath=[...returnToHud.sectionPath];
   activate(SETTINGS_SECTION.DISPLAY,false,{record:false});
   el('settingsScroll').scrollTop=returnToHud.scrollTop;
   el('openHudLiveEditor')?.focus({preventScroll:true});
  }else activate(section,true);
  for(const id of ['optVolume','optPreviewVolume'])el(id).oninput=e=>e.target.nextElementSibling.value=Math.round(Number(e.target.value)*100)+'%';
  return {back(){
   if(panel.back())return true;
   if(sectionPath.length===1)return false;
   sectionPath.pop();activate(sectionPath.at(-1),true,{record:false});return true;
  }};
 };
}
