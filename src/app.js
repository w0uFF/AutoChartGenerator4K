import {createLiveSkinUpdater,replaySkinSnapshot} from './live-skins.js';
import {replayHighwaySkin} from './highway-skin.js';
import {mobileFrameBudget,useMobileGameplay} from './mobile-gameplay.js';
import {songList} from './lobby-song-list.js';
import {mountPartyNotices} from './multiplayer-party-notices.js';
import {GAMEPLAY_MODIFIERS,gameplayModifier,modifierAdjustedScore} from './gameplay-modifiers.js';
import {makeLobbyCover} from './multiplayer-lobby-art.js';
import {mountPartyIndicator} from './multiplayer-party-ui.js';
import {partyDuelScore,partyCoopCleared} from './multiplayer-party-scoring.js';
import {canPickRoomTrack,roomDifficulties,chartRoomKey,roomAudioKey,roomChartSetKey} from './multiplayer-room-library.js';
import {decodeRoomAudio,matchBuffer} from './multiplayer-room-audio.js';
import {createLibraryScrollMemory,libraryScrollKey} from './library-scroll-memory.js';
import {readDuelReplay,saveDuelReplay,duelReplayIds} from './multiplayer-replay-library.js';
import {verifyOpponentReplay} from './multiplayer-replay.js';
import {mountOpponentStage,opponentSnapshot} from './multiplayer-opponent.js';
import {mountMultiplayerRoom} from './multiplayer-room.js';
import {showMultiplayerDraft} from './multiplayer-entry.js';
import {hardResetCampaign,hasCampaignProgress} from './campaign-hard-reset.js';
import {placeReplayInputs} from './replay-frame.js';
import {makeReplayHitAudio} from './replay-hit-audio.js';
import {mountCampaignMedalDialog} from './campaign-medal-dialog.js';
import {campaignSkinSelectable,updateCampaignRewards} from './campaign-rewards.js';
import {initializePageBannerImages,updateSharedPageBanner} from './page-banners.js';
import {makeBannerPreview,previewNeighbor} from './banner-preview.js';
import {mountLiveDock} from './live-dock.js';
import {applyReplayPreset,DEFAULT_REPLAY_PRESET,normalizeReplayPreset,REPLAY_PRESET_MARKUP} from './replay-preset.js';
import {createStudioLibraryList} from './studio-library-list.js';
import {hallwayHud,makeReplayScene} from './replay-scene.js';
import {openAudioTrimDialog} from './audio-trim-dialog.js';
import {sliceAudioBuffer} from './audio-trim.js';
import {makeLibraryRatings} from './library-difficulty.js';
import {DEFAULT_LIBRARY_SORT,isDifficultySort,libraryReferenceSlot,libraryReferenceRating,sortLibraryRows,validAddedAt} from './library-sort.js';
import {searchLibrary} from './library-search.js';
import {GAME_MODES,DEFAULT_GAME_MODE,normalizeGameMode} from './game-modes.js';
import {createSoundEffects,gameplaySoundCues} from './sound-effects.js';
import {mountMobileAppOffer} from './mobile-app-offer.js';
import {mobilePlatform,mountBridgeDownloads} from './bridge-downloads.js';
import {mountBridgeHome} from './bridge-home.js';
import {mountPlayfieldPosition,normalizePlayfieldPosition,normalizeScrollDirection} from './playfield-preferences.js';
import {importOsuFolder} from './osu-folder-import.js';
import {exportBulkMaps,MAX_BULK_MAP_BYTES} from './bulk-map-export.js';
import {normalizeReplayAppearance} from './replay-appearance.js';
import {DEFAULT_BACKGROUND,normalizeBackgroundSkin,resolveGameplayBackground} from './gameplay-background.js';
import {renderMapDifficultyList} from './map-difficulty-list.js';
import {createNativeMapPack,importNativeMapPack} from './native-map-pack.js';
import {importOsuArchive,parseMania4K} from './osu-import.js';
import {mountLiveHudEditor} from './hud-live-editor.js';
import {openChartStudio,studioMapActionsMarkup} from './chart-studio.js';
import {createTrackOptions} from './track-options.js';
import {listStudioDrafts,readStudioDraft,writeStudioDraft,deleteStudioDraft} from './studio-drafts.js';
import {blankStudioChart,buildStudioCopy,studioDifficulty} from './chart-studio-library.js';
import {songWorkMarkup,showSongWorkStep,showSongWorkOutcome} from './song-work.js';
import {DEFAULT_PLAYER_NAME,normalizeNickname,playerName,MAX_NICKNAME_LENGTH} from './player-profile.js';
import {initializeCampaignSaves,activeCampaignSave,createCampaignSave,selectCampaignSave,renameCampaignSave,deleteCampaignSave,getCampaignScores,recordCampaignScore,MAX_CAMPAIGN_SAVES} from './campaign-saves.js';
import {mountCampaignProfilePage} from './campaign-profile-page.js';
import {exportCampaignBackup,hasCampaignBackupData,planCampaignBackupImport} from './campaign-backup.js';
import {availableCampaignProfile,createCampaignPageChoice} from './campaign-entry.js';
import {ORIGINAL,listSkins,loadSkin,skinSpriteURL,drawPreview} from './skins.js';
import {listManiaSkins} from './mania-skin.js';
import {loadThree,createStage} from './render.js?v=exp5-2';import {JudgeEngine,AudioClock,JUDGES} from './play-session-exp5.js';import {store,save,saveSnapshot,readSavedCampaignState,getSeasonScores as getScores,recordSeason as record} from './store.js';
import {campaignUnlocked,campaignGoals,commitCampaignRun} from './campaign.js';
import {CLASSIC_CHAPTER,CAMPAIGN_CHAPTERS,chapterTracks,publishedChapters,chapterClears,chapterUnlocked,chapterLockHint,nextCampaignTrack,loadEmpireChapter} from './campaign-chapters.js';
import {setupSongPreview} from './song-preview.js';
import {saveSong,readLibrary,readSong,removeSongs,saveSongArtwork} from './local-library.js';
import {createOsuArchive,detectOsuAudioType} from './osu-beatmap-export.js';
import {encodeVorbis} from './osu-audio.js';
import {mountImportManager} from './manage-imports.js';
import {readRunHistory,saveRun,renderRunHistory} from './run-history.js';
import {chartFingerprint,createRunRecorder,createReplayQueue} from './run-replay.js';
import {extractTrackArtwork,normalizeTrackArtwork} from './track-art.js';
import {readLastVideo,saveLastVideo,readRunVideoIndex,readRunVideo,readNewestRunVideo,saveRunVideo,videoCompletionTime} from './video-library.js';
import {indexVideo} from './seekable-video.js';
import {prepareReplayVideo,replayVideoFormats,videoIntroSeconds,recordingFrame} from './replay-video.js';
import {findBoundLane,isBindableKey,keyLabel,normalizeKeyBindings} from './bindings.js';
import {createGamepadLaneInput,gamepadLaneLabels,readGamepads} from './gamepad-controls.js';
import {mountGamepadMenu} from './gamepad-menu.js';
import {applyHudLayout,normalizeHudLayout,normalizeHudVisibility} from './hud-layout.js';
import {openYouTubeImport,helperInformationMarkup} from './youtube-import.js';
import {CHART_MODES,DEFAULT_CHART_MODE,chartMode,chartTitle,legacyChartTitle} from './engine-modes.js';
import {enhanceSelectMenus,refreshSelectMenus} from './select-menu.js';
import {chartModeFields,readChartMode,createSongImportMenu} from './song-import-menu.js';
import {openSongImportOptions} from './song-import-options.js';
import {makeSettings,SETTINGS_SECTION} from './settings-menu.js';
import {createPersonalPlaylists} from './personal-playlists.js';
const REPLAY_COUNTDOWN=3;
const textIfChanged=(element,value)=>{if(element.textContent!==value)element.textContent=value;};
const $=id=>document.getElementById(id),set=(id,v)=>$(id).textContent=v,DIFF=['easy','normal','hard','expert'],title=s=>s[0].toUpperCase()+s.slice(1),fmt=t=>`${Math.floor(Math.max(0,t)/60)}:${String(Math.floor(Math.max(0,t)%60)).padStart(2,'0')}`,keyName=keyLabel;
let activeStudio=null,pauseSettingsGame=null,liveHudEditor=null;
let tracks=[],custom=[],tab='home',activeGameMode=DEFAULT_GAME_MODE,selected=null,diff='normal',ctx=null,game=null,busy=false,toastTimer,loadToken=0;
const rootTheme=document.documentElement;
const syncMenuTheme=()=>{rootTheme.dataset.menuTheme=store.settings.menuTheme;};
syncMenuTheme();
const soundFx=createSoundEffects({getContext:()=>ctx});
function warmEffects(){
 if(typeof AudioContext!=='function')return;
 void audioContext().then(ac=>soundFx.preload(ac)).catch(()=>{});
}
function unlockEffects(event){
 if(!event.isTrusted||event.repeat)return;
 document.removeEventListener('pointerdown',unlockEffects,true);
 document.removeEventListener('keydown',unlockEffects,true);
 if(Object.values(store.settings.soundFx).some(value=>value===true))warmEffects();
}
document.addEventListener('pointerdown',unlockEffects,true);
document.addEventListener('keydown',unlockEffects,true);
document.addEventListener('pointerover',event=>{
 if(game&&!game.paused&&!game.ended||event.pointerType==='touch'||document.hidden)return;
 const target=event.target.closest?.('button[data-ui-hover]');
 if(!target||target.matches(':disabled,[aria-disabled="true"]')||target.closest('[inert]'))return;
 if(event.relatedTarget instanceof Node&&target.contains(event.relatedTarget))return;
 void soundFx.play('hover',store.settings.soundFx);
},{passive:true});
const modal=$('modal'),modalContent=$('modalContent'),dismissButton=$('modalDismiss');
const settingsModal=$('settingsModal'),settingsContent=$('settingsModalContent'),settingsDismiss=$('settingsDismiss');
const playfieldPosition=mountPlayfieldPosition({stage:$('stage'),slot:$('stageSlot'),space:$('game').querySelector('.game-layout'),root:$('game')});
const refreshLiveDock=mountLiveDock($('game'),$('stage'));
const gameTimeline=$('game').querySelector('.game-top .game-time');
let settingsNav=null;
function toast(s){set('toast',s);$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),4000);}
function message(s){set('message',s);}
function modalOpen(html,handlers){
 modalContent.innerHTML=html;modalContent.scrollTop=0;
 const heading=modalContent.querySelector('[data-dialog-title],h2');
 if(heading){
  heading.id=heading.id||'activeModalTitle';
  modal.setAttribute('aria-labelledby',heading.id);
 }else modal.removeAttribute('aria-labelledby');
 for(const [id,fn] of Object.entries(handlers))$(id).onclick=fn;
 const label=game?.paused?'Resume game':game?.ended?'Close results':game?.liveMenuOpen?'Back to match':'Close dialog';
 dismissButton.setAttribute('aria-label',label);dismissButton.title=label;dismissButton.disabled=false;
 if(!modal.open)modal.showModal();
 enhanceSelectMenus(modal);
}
function closeModal(){if(modal.open)modal.close();}
function dismissModal(){
 if(!modal.open)return;
 if(busy&&$('songWorkProgress')){
  const cancel=$('songWorkProgress').dataset.cancelOnDismiss==='true';
  closeModal();if(!cancel)toast('Still working. This will finish in the background.');return;
 }
 if(busy)return;
 if(game?.paused){resume();return;}
 if(game?.liveMenuOpen&&!game.ended){closeOnlineGameMenu(game);return;}
 if(game?.ended){leavePlaySession();return;}
 if(activeStudio?.root?.isConnected){activeStudio.dismiss();return;}
 if(!game)closeModal();
}
function openSongWork(kind){
 const osu=kind==='osu',native=kind==='native';
 const studio=kind==='studio',importing=kind!=='builtIn'&&!studio;
 modalOpen(`<span class="eyebrow">FREE PLAY · LOCAL PROCESSING</span><h2>${native?'Importing a shared map':osu?'Importing osu!mania maps':studio?'Opening Chart Studio':importing?'Importing song':'Generating charts'}</h2>
  ${songWorkMarkup('songWorkProgress',kind)}
  <p class="song-work-note">${studio?'Close this window to cancel opening the editor.':'Keep this tab open. You can hide this window while it finishes.'}</p>`,{});
 const dismissLabel=studio?'Cancel opening':'Hide progress';
 dismissButton.setAttribute('aria-label',dismissLabel);dismissButton.title=dismissLabel;
 const root=$('songWorkProgress');root.dataset.cancelOnDismiss=String(studio);
 const step=value=>{if(root.isConnected&&modal.open)showSongWorkStep(root,value);};
 step(osu||native?'read':'decode');
 const open=()=>root.isConnected&&modal.open;
 const done=()=>{if(open())closeModal();};
 const fail=(error,retry)=>{
  const detail=error?.message||'This audio could not be processed.';
  if(!retry||!open()){
   if(open())done();
   toast(detail);return;
  }
  modalOpen('<span class="eyebrow">LOCAL SONG IMPORT</span><h2>Could not process this audio</h2><p id="linkProcessingError" class="pf-media-error" role="alert"></p><div class="modal-actions"><button type="button" class="primary" id="retryLinkImport">Back to link import</button><button type="button" class="secondary" id="closeLinkError">Close</button></div>',{retryLinkImport:retry,closeLinkError:closeModal});
  set('linkProcessingError',detail);
 };
 const outcome=(stage,state,title)=>{if(open())showSongWorkOutcome(root,stage,state,title);};
 return {step,open,done,fail,outcome};
}
dismissButton.onclick=dismissModal;
modal.addEventListener('cancel',e=>{e.preventDefault();dismissModal();});
const songPreview=setupSongPreview({element:$('songPreview'),decode,getContext:()=>ctx,
 preferences:()=>store.settings,available:()=>!game&&!busy&&(tab==='free'||tab==='campaign'),format:fmt,onState:updateBannerPreview});
let freePreviewOrder=[],lastFreeSelection=null;
const bannerPreview=makeBannerPreview({onToggle:toggleBannerPreview,onPrevious:()=>jumpBannerPreview(-1),onNext:()=>jumpBannerPreview(1),
 onReveal:revealPreviewTrack,onMute:toggleMenuMute,onVolume:setMenuPreviewVolume,onVolumeCommit:saveMenuPreviewVolume
});
function saveMenuPreviewVolume(){if(!save())toast('Menu volume was changed for this session only.');}
function changeMenuPreviewVolume(){songPreview.refresh();updateBannerPreview();}
function toggleMenuMute(){
 if(game||busy)return;
 const s=store.settings;
 if(s.previewMuted||s.previewVolume===0){s.previewMuted=false;if(!s.previewVolume)s.previewVolume=.6;}
 else s.previewMuted=true;
 changeMenuPreviewVolume();saveMenuPreviewVolume();
}
function setMenuPreviewVolume(value){
 if(game||busy)return;
 const volume=Math.max(0,Math.min(1,Number(value)||0)),s=store.settings;
 if(volume>0){s.previewVolume=volume;s.previewMuted=false;}else s.previewMuted=true;
 changeMenuPreviewVolume();
}
function previewCatalog(){return [...tracks,...custom];}
function previewTrackForBanner(state=songPreview.state()){
 const all=previewCatalog();
 return [state.track,(tab==='free'||tab==='campaign'?selected:null),lastFreeSelection?.track].find(track=>all.includes(track))??all[0];
}
function adjacentPreview(track,direction){
 if(tab!=='free')return previewNeighbor(track,direction,freePreviewOrder,previewCatalog());
 if(!freePreviewOrder.includes(track))return direction>0?freePreviewOrder[0]:freePreviewOrder.at(-1);
 return previewNeighbor(track,direction,freePreviewOrder,freePreviewOrder);
}
function updateBannerPreview(state=songPreview.state()){
 const track=previewTrackForBanner(state);
  const muted=store.settings.previewMuted||store.settings.previewVolume===0;
 bannerPreview.update({...state,track,canPrevious:!!adjacentPreview(track,-1),canNext:!!adjacentPreview(track,1),disabled:!!(busy||game),
  muted,volume:muted?0:store.settings.previewVolume});
}
const quickHeader=document.querySelector('body > header');
const selectionPanel=document.querySelector('#libraryView > .selection');
const filterToolbar=$('freeLibraryToolbar');
const measureLibraryDock=()=>{
 const header=quickHeader.getBoundingClientRect().height;
 const filters=filterToolbar.hidden?0:filterToolbar.getBoundingClientRect().height;
 document.documentElement.style.setProperty('--quick-header-height',header+'px');
 const space=header+filters+12;
 document.documentElement.style.setProperty('--quick-header-clearance', space+'px');
 const dockHeight=selectionPanel.getBoundingClientRect().height;
 selectionPanel.style.setProperty('--selection-dock-top', Math.min(space,innerHeight-dockHeight-12)+'px');
};
const libraryDockObserver=new ResizeObserver(measureLibraryDock);
libraryDockObserver.observe(quickHeader);libraryDockObserver.observe(selectionPanel);libraryDockObserver.observe(filterToolbar);
window.addEventListener('resize',measureLibraryDock);
function mountBannerPreview(){
 const host=document.getElementById('quickPreviewHost');
 bannerPreview.mount(host);updateBannerPreview();
}
function revealPreviewTrack(){
 if(busy||game)return;
 const track=previewTrackForBanner();
 if(!track)return;
 tabTo('free');
 selected=track;diff=studioDifficulty(track,diff);
 lastFreeSelection={track,difficulty:diff};
 renderTrackList();renderSelection();
 const find=()=>Array.from($('trackList').children).find(row=>row.dataset.track===track.id);
 if(!find())clearLibraryQuery(true);
 const row=find();
 if(!row)return;
 row.focus({preventScroll:true});
 row.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
function toggleBannerPreview(){
 if(busy||game)return;
 const state=songPreview.state(),track=previewTrackForBanner(state);
 if(state.playing||state.pending)songPreview.pause();else songPreview.playTrack(track);
}
function jumpBannerPreview(direction){
 if(busy||game)return;
 const track=adjacentPreview(previewTrackForBanner(),direction);
 if(!track)return;
 const difficulty=studioDifficulty(track,diff);
 lastFreeSelection={track,difficulty};
 if((tab==='free'||tab==='campaign')&&available().includes(track)){
  selected=track;diff=difficulty;renderTrackList();renderSelection();
 }
 songPreview.playTrack(track);
}
let activeController=null;
function controllerLabels(bindings=store.settings.gamepadBindings){
 if(!activeController)return null;
 const names=gamepadLaneLabels(bindings,activeController);
 return names.some(Boolean)?names.map(name=>name??'—'):null;
}
function syncControlBadges(){
 const labels=controllerLabels();
 const label=labels?labels.join(' · ')+' · GAMEPAD':store.settings.keys.map(keyName).join(' ')+' · 4 KEY';
 textIfChanged($('menuKeys'),label);textIfChanged($('multiplayerKeys'),label);
 $('menu').toggleAttribute('data-gamepad-active',Boolean(labels));
}
function syncGameControlHints(g){
 if(!g||g.replay)return;
 const labels=controllerLabels(g.controllerBindings);
 g.controllerLabels=labels;
 if(!g.controlHintsReady)return;
 const legend=$('keyLegend'),overlay=$('inputOverlay');
 $('game').toggleAttribute('data-gamepad-active',Boolean(labels));
 for(let lane=0;lane<4;lane++){
  const first=keyName(g.prefs.keys[lane]),second=keyName(g.prefs.altKeys[lane]);
  textIfChanged(legend.children[lane],labels?.[lane]??(second?first+' / '+second:first));
  const [cap,alt]=overlay.children[lane].children;
  textIfChanged(cap,labels?.[lane]??first);
  if(alt){alt.hidden=Boolean(labels);textIfChanged(alt,second);}
 }
}
function setActiveController(pad){
 if((pad?.id??null)===(activeController?.id??null)&&(pad?.index??null)===(activeController?.index??null))return;
 activeController=pad;
 syncControlBadges();syncGameControlHints(game);
}
function gameplayGamepadPress(lane,source){
 const index=Number(/^gamepad:(\d+):/.exec(source)?.[1]);
 if(index!==activeController?.index){
  const pad=readGamepads().find(item=>item.index===index);
  if(pad)setActiveController(pad);
 }
 hit(lane,source);
}
syncControlBadges();
$('menu').toggleAttribute('data-mobile-device',Boolean(mobilePlatform()));
const importManager=mountImportManager({host:$('importManager'),onRequestRemove:confirmSongRemoval});
function showSettingsModal(html,handlers){
 settingsContent.innerHTML=html;settingsContent.scrollTop=0;
 for(const [id,fn] of Object.entries(handlers))settingsContent.querySelector('#'+id).onclick=fn;
 if(!settingsModal.open)settingsModal.showModal();
 enhanceSelectMenus(settingsModal);
}
function paintPausedAppearance(g){
 if(!g.replay)g.appearance=readGameAppearance(g.skin.id,g.hudSkin.id,g.appearance);
 $('game').dataset.hallway=g.appearance.hallway;
 $('game').dataset.highwaySkin=replayHighwaySkin(g.appearance);
 syncGameHud(g);paintHudEditStill(g);
}
function setLiveSkinStatus(g,state,failed=[]){
 const names=failed.map(role=>role==='notes'?'note skin':'HUD skin').join(' and ');
 g.liveSkinNotice=state==='loading'?'Applying skins…':state==='deferred'?'Skin choices saved for your next live run. This session keeps its original skins.':
  state==='error'?'Could not apply the '+names+' to this run.':'';
 const notice=$('pauseSkinNotice');
 if(notice){notice.hidden=!g.liveSkinNotice;notice.textContent=g.liveSkinNotice;}
 else if(state==='error')toast(g.liveSkinNotice);
}
function swapLiveNotes(g,skin){
 const host=$('renderHost'),oldStage=g.stage,children=[...host.childNodes];
 let nextStage;
 try{
  nextStage=createStage(host,skin,g.stageRenderer,normalizeScrollDirection(g.appearance.direction),{mobile:g.mobileRender});
  nextStage.mobileReduced=oldStage.mobileReduced;
  const t=g.clock.now()+g.prefs.offset/1000;
  nextStage.draw(g.engine.notes,t,g.prefs.speed,g.pressed,g.controllerLabels??g.prefs.keys.map(keyName),g.engine.holds);
 }catch{
  try{nextStage?.dispose();}catch{}
  host.replaceChildren(...children);return false;
 }
 g.stage=nextStage;g.skin=skin;
 try{oldStage.dispose();}catch{}
 $('game').dataset.notes=skin.id;
 set('rendererStatus',g.mobileRender?'Mobile performance · '+g.stage.kind:g.stage.kind);
 return true;
}
function applyLiveSkinChoices(g,{notes,hud}){
 const before={notes:g.skin.id,hud:g.hudSkin.id},failed=[];
 if(notes&&!swapLiveNotes(g,notes))failed.push('notes');
 if(hud){
  const judgment=g.liveJudgment,badge=hud.native?null:hud.judgments?.[judgment];
  g.hudSkin=hud;applyGameSkin(hud,g.appearance.hallway);
  if(badge)$('judgment').style.setProperty('--badge',`url("${skinSpriteURL(hud,badge)}")`);
 }
 if(g.skin.id!==before.notes||g.hudSkin.id!==before.hud){
  g.replaySkinIds??=before;
  if(g.online)g.appearance={...g.appearance,notes:g.skin.id,hud:g.hudSkin.id};
  else paintPausedAppearance(g);
 }
 return failed;
}
const updateLiveSkins=createLiveSkinUpdater({
 load:loadSkin,allowed:(id,role)=>campaignSkinSelectable(store,id,role),
 current:g=>game===g&&(g.paused||g.online)&&!g.ended&&!g.editorPreview,apply:applyLiveSkinChoices,onStatus:setLiveSkinStatus
});
const settings=makeSettings({store,save,show:showSettingsModal,close:closeSettings,modal:settingsModal,keyName,toast,skinAllowed:(id,role)=>campaignSkinSelectable(store,id,role),onCalibrationStart:()=>songPreview.pause(),
 onHudEdit:openLiveHudEdit,
 onSoundPreview:(event,cfg)=>audioContext().then(()=>soundFx.play(event,cfg,{preview:true})).catch(()=>false),
 onSave:()=>{
  soundFx.stop();syncMenuTheme();
  syncLandingProfile();songPreview.refresh();updateBannerPreview();syncControlBadges();
  if(game?.paused){
   game.clock.gain.gain.value=store.settings.volume;
   paintPausedAppearance(game);
   syncPerformanceReadout(game);
  }
  if(game&&!game.ended&&(game.paused||game.online))void updateLiveSkins(game,{notes:store.settings.skinId,hud:store.settings.hudId});
 }});
function closeSettings(){
 const g=pauseSettingsGame;
 pauseSettingsGame=null;settingsNav=null;
 if(settingsModal.open)settingsModal.close();
 if(g&&game===g&&g.liveMenuOpen&&!g.ended){
  if(!modal.open)showOnlineGameMenu(g);
  $('onlineMenuOptions')?.focus({preventScroll:true});
 }else if(g&&game===g&&g.paused&&!g.ended){
  const button=$('pauseOptions');
  if(!button||!modal.open||g.videoNotice)showPauseMenu(g);
  $('pauseOptions')?.focus({preventScroll:true});
 }
}
function settingsBack(){
 if(!settingsNav?.back())closeSettings();
}
settingsDismiss.onclick=closeSettings;
let settingsBackdropPointer=null;
function isSettingsBackdrop(e){
 if(e.target!==settingsModal)return false;
 const {left,right,top,bottom}=settingsModal.getBoundingClientRect();
 return e.clientX<left||e.clientX>=right||e.clientY<top||e.clientY>=bottom;
}
settingsModal.addEventListener('pointerdown',e=>{
 settingsBackdropPointer=e.isPrimary&&e.button===0&&isSettingsBackdrop(e)?e.pointerId:null;
});
settingsModal.addEventListener('pointercancel',()=>{settingsBackdropPointer=null;});
settingsModal.addEventListener('close',()=>{settingsBackdropPointer=null;});
settingsModal.addEventListener('click',e=>{
 const fromBackdrop=settingsBackdropPointer!==null;
 settingsBackdropPointer=null;
 if(fromBackdrop&&e.detail>0&&isSettingsBackdrop(e))closeSettings();
});
settingsModal.addEventListener('cancel',e=>{e.preventDefault();settingsBack();});
function openSettings({section=0,returnToHud=null}={}){
 if(settingsModal.open||game?.videoFormat)return;
 if(!returnToHud&&!game&&tab==='home'&&!modal.open)saveLandingProfile();
 const activeGame=game;
 if(activeGame?.online&&!activeGame.ended){
  if(!activeGame.started)return;
  if(!activeGame.liveMenuOpen)showOnlineGameMenu(activeGame);
 }else if(activeGame?.started&&!activeGame.ended&&(!activeGame.paused||activeGame.resumeDeadline!=null))pause();
 pauseSettingsGame=activeGame&&!activeGame.ended?activeGame:null;
 const fromPause=Boolean(activeGame?.paused&&!activeGame.ended);
 const onlineMatch=Boolean(activeGame?.liveMenuOpen&&!activeGame.ended);
 const label=onlineMatch?'Back to match menu':fromPause?'Back to pause':'Close settings';
 settingsDismiss.setAttribute('aria-label',label);settingsDismiss.title=label;
 settingsNav=settings({fromPause,onlineMatch,section,returnToHud,allowHudEdit:!onlineMatch&&(!modal.open||fromPause)});
}
function openPauseSettings(g){
 if(game===g&&g.paused&&!g.ended)openSettings();
}
function paintHudEditStill(g){
 const t=g.clock.now()+g.prefs.offset/1000;
 g.stage.draw(g.engine.notes,t,g.prefs.speed,g.pressed,g.prefs.keys.map(keyName),g.engine.holds);
 renderInputs(g);set('score',String(g.engine.score).padStart(7,'0'));set('accuracy',g.engine.accuracy.toFixed(2)+'%');
 set('maxCombo',g.engine.maxCombo);set('elapsed',fmt(g.clock.now()));
 for(const j of JUDGES)set('judge'+j,g.engine.counts[j]);
 $('bar').style.width=`${Math.max(0,Math.min(100,g.clock.now()/g.clock.buffer.duration*100))}%`;
}
function setHudEditorTransport(playing){
 const g=game;
 if(!liveHudEditor||!g?.editorPreview||g.paused===!playing)return;
 if(playing){
  if(g.clock.position>=g.clock.buffer.duration){
   g.clock.position=0;g.engine=new JudgeEngine(g.chart,{modifier:g.modifier});g.recorder=createRunRecorder();g.lastEvent=-10;
   g.pressed.fill(false);for(const lane of g.inputs)lane.clear();
   set('judgment','');set('combo','');set('holdStatus','');$('judgment').style.removeProperty('--badge');
  }
  g.paused=false;g.clock.start(g.clock.position);frame();
 }else{
  g.clock.pause();g.paused=true;cancelAnimationFrame(g.raf);paintHudEditStill(g);
 }
 liveHudEditor.controls?.setPlaying?.(playing);
}
function closeLiveHudEditor(saveDraft){
 const editor=liveHudEditor;
 if(!editor)return;
 let returnToHud=editor.settingsReturn;
 if(saveDraft){
  const next=editor.draft;
  store.settings.hudLayout=normalizeHudLayout(next.layout);
  store.settings.playfieldPosition=normalizePlayfieldPosition(next.playfieldPosition);
  store.settings.hudVisibility=normalizeHudVisibility(next.visibility);
  if(returnToHud){
   const hudVisibility={...store.settings.hudVisibility},controls={...returnToHud.controls};
   if(returnToHud.inputOverlayChanged)delete hudVisibility.inputOverlay;
   else controls.optInputOverlay=hudVisibility.inputOverlay??store.settings.inputOverlay;
   returnToHud={...returnToHud,controls,hudVisibility,hudLayout:store.settings.hudLayout,playfieldPosition:store.settings.playfieldPosition};
  }
  save();
  if(game&&!game.replay)game.appearance=readGameAppearance(game.skin.id,game.hudSkin.id,game.appearance);
 }
 if(game?.editorPreview&&!game.paused)setHudEditorTransport(false);
 liveHudEditor=null;editor.controls.destroy();
 $('pause').hidden=editor.pauseHidden;$('backToSongs').hidden=editor.backHidden;
 if(game?.editorPreview){
  exitGame();
 }else if(game){
  syncGameHud(game);paintHudEditStill(game);showPauseMenu(game);
  if(returnToHud)openSettings({section:SETTINGS_SECTION.DISPLAY,returnToHud});
  return;
 }
 if(returnToHud)openSettings({section:SETTINGS_SECTION.DISPLAY,returnToHud});
 if(saveDraft)toast('HUD settings saved.');
}
function attachLiveHudEditor(g,settingsReturn){
 const draft={layout:normalizeHudLayout(store.settings.hudLayout),visibility:normalizeHudVisibility(store.settings.hudVisibility),playfieldPosition:normalizePlayfieldPosition(store.settings.playfieldPosition)};
 const editor={draft,pauseHidden:$('pause').hidden,backHidden:$('backToSongs').hidden,controls:null,settingsReturn};
 $('backToSongs').hidden=true;
 $('pause').hidden=true;
 liveHudEditor=editor;
 editor.controls=mountLiveHudEditor({
  root:$('game'),...draft,getPlayfieldTravel:()=>playfieldPosition.travel(),inputOverlay:g.replay||store.settings.inputOverlay,
  transport:g.editorPreview,onTransport:setHudEditorTransport,
  onChange(next){
   editor.draft=next;syncGameHud(g,next);if(g.paused)paintHudEditStill(g);
  },
  onSave(next){editor.draft=next;closeLiveHudEditor(true);},
  onCancel(){closeLiveHudEditor(false);},
  onEscape:backFromHudEditor
 });
}
function backFromHudEditor(){
 closeLiveHudEditor(false);
}
async function openLiveHudEdit({fromPause,settingsReturn=null}={}){
 if(busy||liveHudEditor)return;
 const paused=fromPause&&game&&game===pauseSettingsGame&&game.paused?game:null;
 if(game&&!paused)return;
 if(paused?.replay){toast('A replay keeps the original HUD. Edit your HUD from the song list.');return;}
 if(paused){
  closeSettings();closeModal();attachLiveHudEditor(paused,settingsReturn);return;
 }
 const canEdit=t=>t&&isUnlocked(t)&&DIFF.some(level=>t.charts[level]?.notes?.length);
 const track=canEdit(selected)?selected:available().find(canEdit);
 if(!track){toast('Choose a playable song to edit the HUD in game.');return;}
 const difficulty=track.charts[diff]?.notes?.length?diff:DIFF.find(level=>track.charts[level]?.notes?.length);
 closeSettings();
 await start({track,difficulty,editorPreview:true});
 if(game?.editorPreview)attachLiveHudEditor(game,settingsReturn);
 else if(settingsReturn)openSettings({section:SETTINGS_SECTION.DISPLAY,returnToHud:settingsReturn});
}
const EMPTY_CAMPAIGN={cleared:[],medals:{}};
const campaignProgress=()=>activeCampaignSave(store)??EMPTY_CAMPAIGN;
function isUnlocked(t){
 if(tab!=='campaign')return true;
 const cleared=campaignProgress().cleared;
 return t.official&&chapterUnlocked(t.chapter??CLASSIC_CHAPTER,publishedChapters(tracks),cleared)&&(cleared.includes(t.id)||campaignUnlocked(t,cleared));
}
let activeChapter=CLASSIC_CHAPTER;
const currentChapter=()=>CAMPAIGN_CHAPTERS.find(chapter=>chapter.id===activeChapter)??CAMPAIGN_CHAPTERS[0];
function available(){return tab==='campaign'?chapterTracks(tracks,activeChapter):[...tracks,...custom];}
const chapterPicker=document.createElement('section');
chapterPicker.className='campaign-chapter-picker';chapterPicker.hidden=true;
chapterPicker.setAttribute('aria-labelledby','campaignChapterTitle');
chapterPicker.innerHTML='<h3 id="campaignChapterTitle">Choose a chapter</h3><div class="campaign-chapter-list" role="group" aria-labelledby="campaignChapterTitle"></div>';
$('trackList').before(chapterPicker);
function renderCampaignChapters(){
 const chapters=publishedChapters(tracks);
 chapterPicker.hidden=tab!=='campaign'||chapters.length<2;
 const list=chapterPicker.querySelector('.campaign-chapter-list'), focused=list.contains(document.activeElement)?document.activeElement.dataset.chapter:null;
 list.replaceChildren(...chapters.map(chapter=>{
  const button=document.createElement('button'), title=document.createElement('strong'), detail=document.createElement('span');
  button.type='button';button.className='secondary';button.dataset.chapter=chapter.id;
  button.setAttribute('aria-pressed',String(chapter.id===activeChapter));
  title.textContent=chapter.title;
  const cleared=campaignProgress().cleared,unlocked=chapterUnlocked(chapter.id,chapters,cleared);
  button.setAttribute('aria-disabled',String(!unlocked));
  detail.textContent=unlocked?`${chapterClears(chapter.tracks,cleared)} / ${chapter.tracks.length} cleared`:chapterLockHint(chapter,chapters);
  button.append(title,detail);
  if(chapter.cover){
   const image=document.createElement('img');
   image.className='campaign-chapter-cover';image.alt='';image.src=chapter.cover;
   image.width=56;image.height=56;image.decoding='async';button.prepend(image);
   button.classList.add('has-album-cover');
  }
  if(chapter.notice){
   const notice=document.createElement('span');notice.className='campaign-chapter-notice';
   notice.textContent=chapter.notice;button.append(notice);
  }
  button.onclick=()=>chooseCampaignChapter(chapter.id);return button;
 }));
 if(focused)Array.from(list.children).find(button=>button.dataset.chapter===focused)?.focus({preventScroll:true});
}
function chooseCampaignChapter(chapter){
 if(busy||game||chapter===activeChapter||!chapterTracks(tracks,chapter).length)return;
 const slot=activeCampaignSave(store);if(!slot||!chapterUnlocked(chapter,publishedChapters(tracks),slot.cleared))return;
 activeChapter=chapter;slot.lastChapter=chapter;save();
 selected=nextCampaignTrack(available(),slot.cleared);diff='normal';
 tabTo('campaign',{focus:false});
}

function syncLandingProfile(){
 const input=$('landingNickname');
 input.value=store.settings.nickname;
 if($('partyNickname'))$('partyNickname').value=store.settings.nickname;
}
function savePlayerNickname(input,{force=false}={}){
 const nickname=normalizeNickname(input);
 const changed=nickname!==store.settings.nickname;
 store.settings.nickname=nickname;
 const saved=!changed&&!force||save();
 if(changed)multiplayerRoom?.updateIdentity();
 syncLandingProfile();
 return saved;
}
function saveLandingProfile({feedback=false,force=false}={}){
 const saved=savePlayerNickname($('landingNickname').value,{force});
 if(feedback)set('landingNameStatus',saved?'Name saved':'Saved for this session only');
}
function savePartyNickname(input,status){
 const name=normalizeNickname(input);
 if(!name||name.toLowerCase()===DEFAULT_PLAYER_NAME.toLowerCase()){
  set(status,'Enter a nickname other than Player.');return false;
 }
 const saved=savePlayerNickname(name,{force:true});
 set(status,saved?'Nickname saved.':'Nickname updated for this session only.');
 return true;
}
function campaignSlots(){
 const before=store.campaignSaves;
 const saves=initializeCampaignSaves(store,{trackIds:tracks.map(t=>t.id)});
 const rewards=updateCampaignRewards(store,tracks);
 if(before!==saves||rewards.changed)save();
 return saves;
}
const campaignPageChoice=createCampaignPageChoice();
function enterCampaign(slot){
 if(!slot)return;
 campaignPageChoice.select(slot.id);
 const persisted=save();
 closeModal();
 activeChapter=chapterUnlocked(slot.lastChapter,publishedChapters(tracks),slot.cleared)?slot.lastChapter:CLASSIC_CHAPTER;
 selected=nextCampaignTrack(chapterTracks(tracks,activeChapter),slot.cleared);
 diff='normal';
 if(tab===CAMPAIGN_PROFILES_TAB&&profileOrigin==='multiplayer'&&partyInfo){setPartyLobbyMode('coop');tabTo('multiplayer');}
 else tabTo('campaign');
 if(!persisted)toast('Browser storage is unavailable. This save lasts for this session only.');
}
const CAMPAIGN_PROFILES_TAB='campaign-profiles';
let profileOrigin='home';
const campaignProfileReturn=()=>profileOrigin==='campaign'&&activeCampaignSave(store)?.id!==campaignPageChoice.id?'home':profileOrigin;
const campaignProfilePage=mountCampaignProfilePage($('sectionIntro'),{
 read:()=>({...campaignSlots(),total:tracks.length,count:slot=>chapterClears(tracks,slot.cleared),limit:MAX_CAMPAIGN_SAVES,nickname:store.settings.nickname,canExportBackup:hasCampaignBackupData(store),canResetCampaign:hasCampaignProgress(store),
  backLabel:({home:'Back to main menu',free:'Back to Free Play',scores:'Back to History',multiplayer:'Back to party room',campaign:'Back to campaign'})[campaignProfileReturn()]??'Back to main menu'}),
 back:()=>tabTo(campaignProfileReturn()),
 exportBackup:()=>{
  const {text,filename}=exportCampaignBackup(store);
  downloadLocalFile({blob:new Blob([text],{type:'application/json'}),filename});
 },
 resetCampaign:()=>{
  if(game||busy||tab!==CAMPAIGN_PROFILES_TAB)throw Error('Finish your current action before resetting.');
  hardResetCampaign(store,saveSnapshot);
  activeChapter=CLASSIC_CHAPTER;
  if(profileOrigin==='campaign'){selected=chapterTracks(tracks,CLASSIC_CHAPTER)[0];diff='normal';}
 },
 importBackup:text=>{
  const result=planCampaignBackupImport(store,text);
  if(!result.changed)return result;
  const previousSaves=store.campaignSaves,previousRewards=store.campaignRewards;
  store.campaignSaves=result.saves;
  if(result.rewardsChanged)store.campaignRewards=result.rewards;
  updateCampaignRewards(store,tracks);
  if(!save()){
   store.campaignSaves=previousSaves;
   if(previousRewards===undefined)delete store.campaignRewards;
   else store.campaignRewards=previousRewards;
   throw Error('Could not update browser storage. No profiles or rewards were changed.');
  }
  return result;
 },
 load:id=>enterCampaign(selectCampaignSave(store,id)),
 create:nickname=>{
  const slot=createCampaignSave(store,nickname);
  if(!slot)throw Error('All profile slots are in use. Delete one to free a slot.');
  enterCampaign(slot);
 },
 rename:(id,nickname)=>{
  const previous=store.campaignSaves?.slots?.find(slot=>slot.id===id)?.nickname;
  const slot=renameCampaignSave(store,id,nickname);
  if(!slot)throw Error('This profile no longer exists.');
  if(!save()){slot.nickname=previous;throw Error('Could not update browser storage. The name was not changed.');}
 },
 remove:id=>{
  updateCampaignRewards(store,tracks);
  const snapshot=store.campaignSaves;
  if(!deleteCampaignSave(store,id))throw Error('This profile no longer exists.');
  if(!save()){store.campaignSaves=snapshot;throw Error('Could not update browser storage. The profile was not deleted.');}
  if(campaignPageChoice.id===id)campaignPageChoice.select(null);
 }
});
function requestCampaign(){
 if(busy||game)return;
 if(!tracks.length){toast('The campaign is still loading.');return;}
 const slot=availableCampaignProfile(campaignSlots(),campaignPageChoice.id);
 if(!slot){openCampaignSaves();return;}
 if(tab==='campaign'&&activeCampaignSave(store)?.id===slot.id&&campaignPageChoice.id===slot.id)return;
 enterCampaign(selectCampaignSave(store,slot.id));
}
function openCampaignSaves(){
 if(game||busy)return;
 if(!tracks.length){toast('The campaign is still loading.');return;}
 if(tab!==CAMPAIGN_PROFILES_TAB)profileOrigin=tab;
 closeModal();
 tabTo(CAMPAIGN_PROFILES_TAB);
}
const trackOptions=createTrackOptions($('trackOptionsSlot'),$('trackOptionsToggle'),$('trackOptions'),{
 read:()=>({...store.settings,skinId:campaignSkinSelectable(store,store.settings.skinId,'notes')?store.settings.skinId:'arrow-neon'}),
 async skins(){
  const [builtIn,imported]=await Promise.all([listSkins().catch(()=>[ORIGINAL,{id:'arrow-neon',name:'Arrow Neon'}]),listManiaSkins().catch(()=>[])]);
  return [...builtIn,...imported].filter(item=>campaignSkinSelectable(store,item.id,'notes'));
 },
 save(patch){
  if(patch.skinId&&!campaignSkinSelectable(store,patch.skinId,'notes'))return;
  Object.assign(store.settings,patch);
  if(!save())toast('Browser storage is unavailable. These settings last for this session only.');
 }
});
const multiplayerDraft=showMultiplayerDraft(window.location);
let soloGameplayModifier='standard';
const soloModifierSelect=$('soloGameplayModifier');
soloModifierSelect?.replaceChildren(...Object.values(GAMEPLAY_MODIFIERS).map(option=>new Option(modifierLabel(option.id),option.id)));
if(soloModifierSelect)soloModifierSelect.onchange=()=>{soloGameplayModifier=gameplayModifier(soloModifierSelect.value);set('soloGameplayModifierDetail',GAMEPLAY_MODIFIERS[soloGameplayModifier].description);};
function versusPoints(raw,difficulty,modifier){
 const base=Math.min(1000000,Math.max(0,Math.round(raw)||0));
 return partyDuelScore(base,difficulty)+modifierAdjustedScore(base,modifier)-base;
}
function modifierLabel(value){const mode=GAMEPLAY_MODIFIERS[gameplayModifier(value)];return mode.scorePercent?mode.label+' ('+(mode.scorePercent>0?'+':'')+mode.scorePercent+'%)':mode.label;}
let partyInfo=null,pendingPartyRun=null,partyLobbyMode='duel',lastPartyOffer=null,partyNoteSkin=null,roomSkinRevision=0;
const partyNoticeRoot=$('partyNotices');
const partyNotices=partyNoticeRoot?mountPartyNotices(partyNoticeRoot):null;
let partyStartNoticeTimer;
function notifyParty(event){
 if(!partyNotices)return;
 if(event.kind==='clear'){clearTimeout(partyStartNoticeTimer);partyNotices.clear();return;}
 if(event.kind==='remove'){partyNotices.remove(event.slot);return;}
 const from=playerName(event.from),title=event.title||'Selected song';
 if(event.kind==='offer'){
  partyNotices.push({id:'offer',kind:'offer',title:from+(event.mode==='coop'?' picked a co-op stage':' offered a song'),body:title,
   actionLabel:'Review download',action:()=>{
    if(game||busy||modal.open||settingsModal.open)return false;
    setPartyLobbyMode(event.mode);tabTo('multiplayer');
    return Boolean(multiplayerRoom?.acceptPartyNotice());
   }});
 }else if(event.kind==='start'){
  partyNotices.push({id:'start',kind:'start',title:'Match starting',body:title});
  clearTimeout(partyStartNoticeTimer);partyStartNoticeTimer=setTimeout(()=>partyNotices.remove('start'),6500);
 }
}
const partyIndicator=mountPartyIndicator($('partyIndicatorHost'),{
 onOpen:()=>tabTo('multiplayer'),onCampaign:()=>{setPartyLobbyMode('coop');tabTo('multiplayer');},onLeave:()=>{pendingPartyRun=null;multiplayerRoom?.close();}
});
function updateParty(info){
 const wasConnected=Boolean(partyInfo);partyInfo=info;
 if(wasConnected!==Boolean(info)){
  if(info)void refreshRoomSkinOptions();
  else{partyNoteSkin=null;roomSkinRevision++;}
 }
 if(!info){partyLobbyMode='duel';lastPartyOffer=null;mapPickerOpen=false;coopStageId='';coopStageKey='';}
 const offer=info?.offeredTitle&&info?.kind?info.kind+'|'+info.offeredTitle:null;
 if(offer&&offer!==lastPartyOffer){partyLobbyMode=info.kind==='coop'?'coop':'duel';mapPickerOpen=false;}
 lastPartyOffer=offer;
 renderPartyMode();
 partyIndicator.update(info);
 for(const button of [$('landingFree'),document.querySelector('#nav [data-tab="free"]')]){
  button.disabled=Boolean(info);
  if(info)button.title='Leave the party to play solo.';
  else button.removeAttribute('title');
 }
 $('landingCampaign').querySelector('strong').textContent=info?'Campaign Co-op':'Campaign';
 const navCampaign=document.querySelector('#nav [data-tab="campaign"]');
 navCampaign.setAttribute('aria-label',info?'Campaign Co-op':'Campaign');
 if(!game&&['campaign','free'].includes(tab))renderSelection();
}
function campaignPartyAccess(track,slot){
 const cleared=slot?.cleared??[];
 return Boolean(slot&&track?.official&&chapterUnlocked(track.chapter??CLASSIC_CHAPTER,publishedChapters(tracks),cleared)
  &&(cleared.includes(track.id)||campaignUnlocked(track,cleared)));
}
async function refreshRoomSkinOptions(){
 const select=$('roomNoteSkin'),preview=$('roomNoteSkinPreview');
 if(!select||!partyInfo)return;
 const token=++roomSkinRevision;
 select.disabled=true;
 const [official,customSkins]=await Promise.all([listSkins().catch(()=>[{id:'arrow-neon',name:'Arrow Neon'}]),listManiaSkins().catch(()=>[])]);
 if(!partyInfo||token!==roomSkinRevision)return;
 const skins=[...official,...customSkins].filter(skin=>campaignSkinSelectable(store,skin.id,'notes'));
 const wanted=partyNoteSkin??store.settings.skinId??'arrow-neon';
 const initial=skins.some(skin=>skin.id===wanted)?wanted:'arrow-neon';
 select.replaceChildren(...skins.map(skin=>new Option(skin.name,skin.id)));
 select.value=initial;
 select.disabled=false;
 async function renderSkin(){
  const target=select.value,version=++roomSkinRevision;
  if(preview)preview.hidden=true;
  const skin=await loadSkin(target).catch(()=>null);
  if(version!==roomSkinRevision||!partyInfo||!skin||!preview)return;
  const collection=document.createElement('div'),image=document.createElement('canvas');
  drawPreview(collection,skin);image.width=144;image.height=36;
  const ctx=image.getContext('2d');
  for(const [i,tile] of [...collection.children].entries())ctx.drawImage(tile,i*36,0,36,36);
  preview.src=image.toDataURL();preview.hidden=false;
 }
 select.onchange=()=>{
  partyNoteSkin=select.value;
  set('roomSkinStatus','Applies to your highway in this party.');
  void renderSkin();
 };
 void renderSkin();
}
let mapPickerOpen=false,coopStageId='',coopStageKey='';
function campaignNextStage(g){
 const active=activeCampaignSave(store),match=g.track.partyCampaign;
 if(!active||active.id!==match?.saveId||!active.cleared.includes(match.id))return null;
 const ordered=publishedChapters(tracks).flatMap(chapter=>chapter.tracks);
 const index=ordered.findIndex(track=>track.id===match.id),next=index>=0?ordered[index+1]:null;
 if(!campaignPartyAccess(next,active)||!canPickRoomTrack(next))return null;
 const levels=roomDifficulties(next);
 return {id:next.id,slot:levels.includes(g.diff)?g.diff:levels.includes('hard')?'hard':levels[0]};
}
function renderResultsNext(view){
 const g=game,button=$('nextPartySong'),message=$('nextPartySongStatus');
 if(!g?.ended||!g.online||!button||g.online.roundId!==view.roundId)return;
 button.hidden=!view.track&&!view.waiting;
 button.disabled=Boolean(view.ready||view.waiting);
 button.textContent=g.online.kind==='coop'?'Next stage':'Next song';
 message.textContent=view.message||(view.ready?'Waiting for the other player…':view.track?'Next: '+view.track.title:'');
}
function setMapPicker(open,{focus=false}={}){
 mapPickerOpen=Boolean(open);
 renderPartyMode();
 if(focus){
  const target=mapPickerOpen?(partyLobbyMode==='coop'?$('roomCoopStage').querySelector(':checked')??$('roomCoopProfile'):$('roomLibrarySearch')):$('roomToggleMapPicker');
  if(target&&!target.hidden)target.focus({preventScroll:true});
 }
}
function setPartyLobbyMode(mode){
 const next=mode==='coop'?'coop':'duel';
 if(partyLobbyMode!==next)mapPickerOpen=false;
 partyLobbyMode=next;
 renderPartyMode();
}
function renderPartyMode(){
 const picker=$('roomCoopStage'),panel=$('roomCoopPanel');
 if(!picker||!panel)return;
 const root=$('multiplayerView'),coop=partyLobbyMode==='coop',plus=$('roomToggleMapPicker');
 const lead=partyInfo?.role==='host',canPick=Boolean(partyInfo&&(lead||coop||partyInfo.canSuggest));
 if(!canPick)mapPickerOpen=false;
 root.dataset.lobbyMode=coop?'coop':'duel';
 $('roomModeDuel').setAttribute('aria-pressed',String(!coop));
 $('roomModeCoop').setAttribute('aria-pressed',String(coop));
 plus.hidden=!canPick;plus.disabled=Boolean(partyInfo?.busy)&&!mapPickerOpen;
 plus.setAttribute('aria-expanded',String(mapPickerOpen));
 set('roomToggleMapLabel',mapPickerOpen?'Close picker':lead?'Choose map':coop?'Campaign profile':'Choose map');
 plus.firstElementChild.textContent=mapPickerOpen?'−':'+';
 $('roomMapPicker').hidden=!mapPickerOpen;
 set('roomNoMapHint',(lead||(!coop&&canPick))?'Use the + button to pick the next map.':coop?'Waiting for the host to choose a campaign stage.':'Waiting for the host to choose a song.');
 panel.hidden=!coop||!partyInfo;
 if(!coop||!partyInfo)return;
 const profile=activeCampaignSave(store);
 const unlocked=lead&&profile?tracks.filter(track=>campaignPartyAccess(track,profile)&&canPickRoomTrack(track)):[];
 if(!unlocked.some(track=>track.id===coopStageId))coopStageId=(unlocked.find(track=>!profile.cleared.includes(track.id))??unlocked[0])?.id??'';
 const key=unlocked.map(track=>track.id).join('|');
 if(coopStageKey!==key||!picker.hasChildNodes()){
  coopStageKey=key;
  songList(picker,[{songs:unlocked}],{name:'coopStage',selected:coopStageId,artwork:lobbyTrackThumbnail,
   empty:'No unlocked stages.',onSelect:track=>{coopStageId=track.id;}});
 }
 $('roomCoopStagePicker').hidden=!lead||!profile;
 $('roomCoopChoose').disabled=!unlocked.length||partyInfo.busy;
 $('roomCoopProfile').disabled=Boolean(partyInfo.busy);
 $('roomCoopProfile').textContent=profile?'Change profile':'Choose profile';
 set('roomCoopProfileStatus',profile?'Your profile: '+playerName(profile.nickname):'No Campaign profile selected.');
 set('roomCoopHelp',!profile?'Choose a Campaign profile first. The stage must be unlocked on both profiles.':
  !lead?'The host picks the stage. You choose your own difficulty.':
  unlocked.length?'Offer a stage to your teammate. Then each of you picks a difficulty and selects Ready.':
  'There are no playable stages unlocked on this profile.');
}
function playWithParty(){
 if(!partyInfo){void start();return;}
 if(tab!=='campaign'){toast('Leave the party to play solo.');return;}
 if(partyInfo.role!=='host'){toast('The party host chooses the Campaign stage.');return;}
 if(!selected||!isUnlocked(selected)||busy||game)return;
 const track=selected,level=diff;
 setPartyLobbyMode('coop');tabTo('multiplayer');
 void multiplayerRoom?.offerCampaignTrack(track.id,level).catch(error=>toast(error.message));
}
const lobbyCoverCache=new WeakMap();
function lobbyTrackThumbnail(track){
 return artworkURL(track)||(track.official?CAMPAIGN_CHAPTERS.find(row=>row.id===(track.chapter??CLASSIC_CHAPTER))?.cover:'');
}
function getLobbyTrackCover(track){
 if(!track)return Promise.resolve(null);
 const embedded=track.artworkOverride??track.sourceArtwork??track.embeddedArtwork;
 const chapter=track.official?CAMPAIGN_CHAPTERS.find(row=>row.id===(track.chapter??CLASSIC_CHAPTER))?.cover:null;
 const cacheKey=embedded??chapter;
 const prior=lobbyCoverCache.get(track);
 if(prior&&prior.key===cacheKey)return prior.task;
 const task=Promise.resolve().then(async()=>{
  let source=embedded;
  if(!source&&chapter){const r=await fetch(chapter);if(r.ok)source=await r.blob();}
  return source?makeLobbyCover(source):null;
 }).catch(()=>null);
 lobbyCoverCache.set(track,{key:cacheKey,task});return task;
}
const multiplayerRoom=multiplayerDraft?mountMultiplayerRoom($('multiplayerView'),{
 getNickname:()=>store.settings.nickname,onPartyChange:updateParty,onPartyNotice:notifyParty,getTrackCover:getLobbyTrackCover,trackThumbnail:lobbyTrackThumbnail,onNextSong:renderResultsNext,canContinueCampaign:id=>campaignPartyAccess(tracks.find(t=>t.id===id),activeCampaignSave(store)),onMapChosen:()=>setMapPicker(false,{focus:!$('roomMapPicker').hidden}),
 listTracks:()=>[...tracks,...custom].filter(canPickRoomTrack),
 async packTrack(id,level){
  const track=[...tracks,...custom].find(t=>t.id===id&&canPickRoomTrack(t));
  if(!track||!track.charts[level]?.notes?.length)throw Error('This map or difficulty is no longer in your library.');
  const audio=await studioSourceFile(track);
  const slots=roomDifficulties(track);
  const charts=Object.fromEntries(slots.map(slot=>[slot,track.charts[slot]]));
  const difficulties=Object.fromEntries(slots.map(slot=>[slot,difficultyName(track,slot)]));
  const artwork=await getLobbyTrackCover(track);
  const pack=await createNativeMapPack({title:track.title,artist:track.subtitle,audio,artwork,charts,difficulties});
  return {file:new File([pack.blob],pack.filename,{type:pack.blob.type}),track,audio,chart:charts[level],setKey:await roomChartSetKey({charts})};
 },
 async findRoomTrack(choice){
  const rows=[...tracks,...custom].filter(t=>canPickRoomTrack(t)&&roomDifficulties(t).includes(choice.slot));
  const normalize=value=>String(value??'').normalize('NFC').trim().toLowerCase();
  rows.sort((a,b)=>Number(b.id===choice.trackId)-Number(a.id===choice.trackId)
    ||Number(normalize(b.title)===normalize(choice.title))-Number(normalize(a.title)===normalize(choice.title)));
  for(const candidate of rows){
   if(choice.kind==='coop'&&(!candidate.official||candidate.id!==choice.trackId))continue;
   if(choice.setKey&&await roomChartSetKey(candidate)!==choice.setKey)continue;
   if(await chartRoomKey(candidate.charts[choice.slot])!==choice.chartKey)continue;
   try{
    const audio=await studioSourceFile(candidate);
    if(await roomAudioKey(audio)!==choice.audioKey)continue;
    return {id:candidate.id,slot:choice.slot};
   }catch{}
  }
  return null;
 },
 async prepareMatch(map,level){
  songPreview.pause();
  const ac=await audioContext();
  const buffer=Object.values(map.charts).reduce((audio,chart)=>matchBuffer(ac,audio,chart),map.buffer);
  let partyCampaign=null;
  if(map.kind==='coop'){
   const source=tracks.find(t=>t.official&&t.id===map.trackId),slot=activeCampaignSave(store);
   if(!slot)throw Error('Select a Campaign profile, then return to the party and ready up.');
   if(!campaignPartyAccess(source,slot))throw Error('Unlock this stage on your Campaign profile first.');
   if(await roomChartSetKey(source)!==await roomChartSetKey(map)||await roomAudioKey(await studioSourceFile(source))!==await roomAudioKey(map.audio))
    throw Error('This co-op stage does not match your campaign chart and audio.');
   partyCampaign={id:source.id,saveId:slot.id};
  }
  return {id:'multiplayer-session',title:map.title,chartNames:map.difficulties,charts:map.charts,buffer,duelAudio:map.audio,color:'#dca780',partyCampaign};
 },
 async startMatch(track,difficulty,deadline,report,getOpponent,progress,options={}){
  if(options.continued&&game?.online&&game.ended)exitGame();
  if(game||busy){multiplayerRoom?.returnToLobby({abort:true});toast('Finish the current activity before starting a party match.');return;}
  if(modal.open)closeModal();
  if(tab!=='multiplayer')tabTo('multiplayer');
  const opponentDifficulty=options.opponentDifficulty??difficulty;
  await start({track,difficulty,online:{deadline,report,getOpponent,progress,opponentDifficulty,roundId:options.roundId,
   opponentChart:track.charts[opponentDifficulty]??track.charts[difficulty],modifier:gameplayModifier(options.modifier),opponentModifier:gameplayModifier(options.opponentModifier),noteSkin:partyNoteSkin,kind:track.partyCampaign?'coop':'duel'}});
 },
 onPeerProgress(snapshot){game?.online?.stage?.update(snapshot);},
 onPeerResult(result){
  const g=game?.online?game:pendingPartyRun;
  if(g?.ended){if(game===g)showOnlineOpponent(result);void saveCompletedDuel(g);}
 },
 onPeerReplay(replay){
  const g=game?.online?game:pendingPartyRun;
  if(g?.online){g.online.peerReplay=replay;void saveCompletedDuel(g);}
 },
 onPeerAbort(){
  pendingPartyRun=null;
  const g=game;if(!g?.online)return;
  ++loadToken;exitGame();tabTo('multiplayer');toast('Your teammate left the match. The party is still connected.');
 },
 onPeerDisconnect(){
  pendingPartyRun=null;
  const g=game;if(!g?.online)return;
  g.online.disconnected=true;
  if(g.ended&&!g.online.run&&!g.online.saving){
   if(!g.online.getOpponent())set('onlineOpponentScore','Opponent disconnected');
   set('duelReplayStatus','A two-player replay is unavailable because the opponent disconnected.');
  }
 }
}):null;
function showOnlineOpponent(result){
 if(!result||!$('onlineOpponentScore')||!game?.online?.result)return;
 const mine=game.online.result;
 const g=game,coop=g.online.kind==='coop';
 const a=versusPoints(mine.score,g.diff,g.modifier),b=versusPoints(result.score,g.online.opponentDifficulty,g.online.opponentModifier);
 set('onlineOpponentScore',coop?(partyCoopCleared(mine,result)?'Stage cleared together':'Stage not cleared'):a===b?'Draw':b>a?'Opponent wins':'You win');
 set('onlineOpponentDifficulty',difficultyName(g.track,g.online.opponentDifficulty));
 set('onlineScoreOther',result.score.toLocaleString());
 set('onlineOpponentModifier',modifierLabel(g.online.opponentModifier));
 set('onlineAdjustedOther',modifierAdjustedScore(result.score,g.online.opponentModifier).toLocaleString());
 set('onlineMatchPointsOther',b.toLocaleString());
 set('onlineAccuracyOther',result.accuracy.toFixed(2)+'%');
 set('onlineComboOther',result.maxCombo.toLocaleString());
}
function tabTo(t,{focus=true,restoreFree=false}={}){
 if(t==='multiplayer'&&!multiplayerDraft)return;
 if(game||(busy&&t!=='home'))return;
 if(t==='campaign'&&(!activeCampaignSave(store)||activeCampaignSave(store).id!==campaignPageChoice.id)){requestCampaign();return;}
 if(tab==='home'&&t!=='home')saveLandingProfile();
 const pageChanged=tab!==t;
 if(pageChanged&&t!=='campaign')campaignMedalDialog.close();
 if(pageChanged)message('');
 if(tab==='free'&&t!=='free')lastFreeSelection={track:selected,difficulty:diff};
 trackOptions.close();
 tab=t;
 if(t!=='free')$('mobilePlayDock').hidden=true;
 trackOptions.update(t==='free',selected,busy);
 const profiles=t===CAMPAIGN_PROFILES_TAB;
 const library=t==='free'||t==='campaign';
 importManager.update({enabled:t==='free',tracks:available(),busy});
 document.querySelectorAll('#nav button').forEach(b=>{
  const active=b.dataset.tab===(profiles?'campaign':t);b.classList.toggle('active',active);
  if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 });
 $('landingView').hidden=t!=='home';
 $('sectionIntro').hidden=t==='home'||profiles||t==='studio'||t==='multiplayer';
 $('multiplayerView').hidden=t!=='multiplayer';
 $('studioView').hidden=t!=='studio';
 $('freeLibraryToolbar').hidden=t!=='free';
 $('libraryView').hidden=!library;
 $('scoreView').hidden=t!=='scores';
 if(focus&&pageChanged)window.scrollTo({top:0,left:0,behavior:'instant'});
 if(focus&&pageChanged&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(const panel of document.querySelectorAll('#landingView,#sectionIntro,#freeLibraryToolbar,#studioView,#libraryView,#scoreView,#campaignProfilesView,#multiplayerView')){
   panel.getAnimations().filter(animation=>animation.id==='menu-fade').forEach(animation=>animation.cancel());
   panel.animate([{opacity:.63},{opacity:1}],{duration:160,easing:'ease-out',id:'menu-fade'});
  }
 }
 if(library||t==='scores')updateSharedPageBanner($('sectionPageBanner'),t);
 mountBannerPreview(t);
 if(profiles){campaignProfilePage.show(focus);return;}
 campaignProfilePage.hide();
 if(t==='studio'){renderStudioLauncher({focus});return;}
 if(t==='multiplayer'){multiplayerRoom?.refreshLibrary?.();renderPartyMode();$('partyNickname').value=store.settings.nickname;if(focus)$('multiplayerTitle').focus({preventScroll:true});return;}
 if(t==='home'){syncLandingProfile();if(focus)$('landingTitle').focus({preventScroll:true});return;}
 $('sectionIntro').dataset.section=t;
 syncLibraryMode();
 set('sectionKicker',t==='campaign'?currentChapter().label.toUpperCase():t==='free'?'SONG LIBRARY':'YOUR PROFILE');
 set('pageTitle',t==='campaign'?'Campaign':t==='free'?'Free Play':'History');
 $('pageTitle').dataset.sceneHeading=t;
 set('pageDescription',t==='campaign'?currentChapter().description:t==='free'?'Play any official chart or generate your own.':'See your recent runs across all songs.');
 if(focus)$('pageTitle').focus({preventScroll:true});
 if(t==='scores'){renderScores();void refreshRunVideos();return;}
 if(pageChanged&&t==='free'&&restoreFree&&lastFreeSelection&&available().includes(lastFreeSelection.track)){
  selected=lastFreeSelection.track;diff=lastFreeSelection.difficulty;
 }
 if(!available().includes(selected)||!selected)selected=available()[0];
 updateBannerPreview();renderMenu();
}
const artworkUrls=new WeakMap();
function dropArtwork(t){const old=artworkUrls.get(t);if(old){URL.revokeObjectURL(old.url);artworkUrls.delete(t);}}
function artworkURL(t){
 const blob=t.artworkOverride??t.sourceArtwork??t.embeddedArtwork;
 if(!blob){dropArtwork(t);return '';}
 const old=artworkUrls.get(t);if(old?.blob===blob)return old.url;
 dropArtwork(t);const url=URL.createObjectURL(blob);artworkUrls.set(t,{blob,url});return url;
}
function drawArtwork(root,image,t){
 const chapterCover=t.official&&CAMPAIGN_CHAPTERS.find(chapter=>chapter.trackCover&&chapter.id===t.chapter)?.cover;
 const url=artworkURL(t)||chapterCover||'';
 root.classList.toggle('has-album-cover',Boolean(chapterCover));root.classList.toggle('has-cover',Boolean(url));image.hidden=!url;
 if(url)image.src=url;else image.removeAttribute('src');
}
const librarySearchState={query:'',scope:'all',sort:DEFAULT_LIBRARY_SORT};
const freeScrollMemory=createLibraryScrollMemory();
function currentFreeScrollKey(){return libraryScrollKey({...librarySearchState,playlist:personalPlaylists.currentId});}
function visibleFreeScrollAnchor(){
 const toolbar=$('freeLibraryToolbar').getBoundingClientRect();
 const divider=Math.max(0,toolbar.bottom);
 if(divider>=innerHeight)return null;
 for(const row of $('trackList').querySelectorAll('[data-track]')){
  const bounds=row.getBoundingClientRect();
  if(bounds.bottom>divider&&bounds.top<innerHeight)return {id:row.dataset.track,offset:bounds.top-divider};
 }
 return null;
}
function saveFreeScroll(){if(tab==='free'&&!game)freeScrollMemory.save(currentFreeScrollKey(),{top:window.scrollY,anchor:visibleFreeScrollAnchor()});}
function renderFreeSortChange(){
 const {scrollY:top,scrollX:left}=window;
 renderTrackList();
 if(window.scrollY!==top||window.scrollX!==left)window.scrollTo({top,left,behavior:'instant'});
}
function renderFreeFilterChange(){
 renderTrackList();
 const position=freeScrollMemory.read(currentFreeScrollKey());
 if(!position)return;
 window.scrollTo({top:position.top,left:0,behavior:'instant'});
 const anchor=position.anchor;
 if(!anchor)return;
 const row=$('trackList').querySelector('[data-track="'+CSS.escape(anchor.id)+'"]');
 if(!row)return;
 const top=row.getBoundingClientRect().top-$('freeLibraryToolbar').getBoundingClientRect().bottom;
 if(Math.abs(top-anchor.offset)>1)window.scrollBy({top:top-anchor.offset,left:0,behavior:'instant'});
}
const personalPlaylists=createPersonalPlaylists({
 root:$('personalPlaylists'),modal,show:modalOpen,close:closeModal,tracks:()=>[...tracks,...custom],
 beforeSelect:saveFreeScroll,
 onChange:({switched}={})=>{if(tab==='free'&&!game){if(switched)renderFreeFilterChange();else renderTrackList();}},refresh:refreshSelectMenus
});
const starFormat=new Intl.NumberFormat(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const starsLabel=stars=>starFormat.format(stars)+' ★ est.';
const librarySort=$('librarySort');
let libraryRatingsUnavailable=false;
const ratings=makeLibraryRatings({
 onUpdate:()=>{if(game)return;if(tab==='free')renderFreeSortChange();else if(tab==='campaign')renderDifficultyRatings();},
 onUnavailable:()=>{libraryRatingsUnavailable=true;}
});
const referenceRating=track=>libraryRatingsUnavailable?null:libraryReferenceRating(track,ratings.get(track)?.ratings,isDifficultySort(librarySearchState.sort));
const sortDirections = {
 date:{choices:['newest','oldest'],name:'Date',order:['Newest first','Oldest first'],arrows:['↓','↑'],current:0},
 difficulty:{choices:['hardest','easiest'],name:'Difficulty',order:['Hardest first','Easiest first'],arrows:['↓','↑'],current:0},
 title:{choices:['title-az','title-za'],name:'Title',order:['A–Z','Z–A'],arrows:['↑','↓'],current:0}
};
function syncSortButtons(){
 for(const button of librarySort.querySelectorAll('button[data-sort-kind]')){
  const kind=button.dataset.sortKind,rule=sortDirections[kind];
  const active=rule?librarySearchState.sort===rule.choices[rule.current]:librarySearchState.sort===DEFAULT_LIBRARY_SORT;
  button.setAttribute('aria-pressed',String(active));
  if(!rule)continue;
  const direction=rule.order[rule.current];
  button.querySelector('span').textContent=rule.arrows[rule.current];
  button.setAttribute('aria-label',rule.name+': '+direction);
  button.title=active?direction+' · Click to reverse':direction;
 }
}
librarySort.addEventListener('click',event=>{
 const button=event.target.closest('button[data-sort-kind]');
 if(!button||!librarySort.contains(button)||busy)return;
 const kind=button.dataset.sortKind,rule=sortDirections[kind];
 saveFreeScroll();
 if(!rule)librarySearchState.sort=DEFAULT_LIBRARY_SORT;
 else{
  if(librarySearchState.sort===rule.choices[rule.current])rule.current=1-rule.current;
  librarySearchState.sort=rule.choices[rule.current];
 }
 syncSortButtons();renderFreeSortChange();saveFreeScroll();
});
syncSortButtons();
const libraryQuery=$('libraryQuery');
function clearLibraryQuery(all=false){
 saveFreeScroll();
 libraryQuery.value='';librarySearchState.query='';
 if(all){
  personalPlaylists.reset();
  librarySearchState.scope='all';
 }
 renderFreeFilterChange();
 libraryQuery.focus({preventScroll:true});
}
libraryQuery.addEventListener('input',()=>{
 saveFreeScroll();librarySearchState.query=libraryQuery.value;renderFreeFilterChange();
});
$('libraryClearQuery').onclick=()=>clearLibraryQuery();
$('libraryResetSearch').onclick=()=>clearLibraryQuery(true);
const sourceFilters=$('freeLibraryToolbar').querySelector('.library-filters');
sourceFilters.addEventListener('click',event=>{
 const button=event.target.closest('button[data-library-scope]');
 if(!button||!sourceFilters.contains(button)||busy)return;
 saveFreeScroll();librarySearchState.scope=button.dataset.libraryScope;
 renderFreeFilterChange();
});
function renderOfficialFilters(){
 const chapters=publishedChapters(tracks);
 const current=Array.from(sourceFilters.querySelectorAll('[data-official-chapter]'));
 if(chapters.length===current.length&&chapters.every((chapter,i)=>current[i].dataset.officialChapter===chapter.id))return;
 current.forEach(button=>button.remove());
 for(const chapter of chapters){
  const button=document.createElement('button');
  button.type='button';
  button.dataset.officialChapter=chapter.id;
  button.dataset.libraryScope='chapter:'+chapter.id;
  button.setAttribute('aria-controls','trackList');
  button.textContent=chapter.title;
  sourceFilters.append(button);
 }
}
function renderMenu(){
 const campaign=tab==='campaign';
 $('campaignSavesButton').hidden=!campaign;
 $('import').hidden=campaign;
 if(tab==='free')renderOfficialFilters();
 $('bulkExportMapsButton').hidden=tab!=='free'||!custom.some(canExportMap);
 set('listTitle',campaign?(activeChapter===CLASSIC_CHAPTER?'Campaign stages':currentChapter().title):'Song library');
 renderCampaignChapters();
 renderTrackList();
 renderSelection();
}
function renderTrackList(){
 const campaign=tab==='campaign',free=tab==='free',all=available(),list=$('trackList');
 const sourceFiltering=free&&(librarySearchState.query.trim()!==''||librarySearchState.scope!=='all');
 const filtering=sourceFiltering||(free&&personalPlaylists.active);
 const sort=librarySearchState.sort,starsSort=free&&isDifficultySort(sort);
 const candidates=free?personalPlaylists.filter(searchLibrary(all,librarySearchState)):all.map((track,index)=>({track,index}));
 if(free)for(const {track} of candidates)ratings.ensure(track);
 const pending=starsSort&&candidates.some(({track})=>ratings.get(track)?.pending);
 const results=free?sortLibraryRows(candidates,sort,referenceRating):candidates;
 if(free){freePreviewOrder=results.map(row=>row.track);updateBannerPreview();}
 const focused=list.contains(document.activeElement)?document.activeElement?.dataset?.track:null;
 $('librarySearch').hidden=!free;
 $('libraryClearQuery').hidden=!libraryQuery.value;
 $('libraryOutside').hidden=!(filtering&&selected&&!results.some(row=>row.track===selected));
 $('libraryNoResults').hidden=!(free&&filtering&&!results.length);
 $('librarySortHint').hidden=!free||sort===DEFAULT_LIBRARY_SORT;
 set('librarySortHint',starsSort?libraryRatingsUnavailable?'Star estimates unavailable. Library order is unchanged.':
  'Sorted by estimated Hard ★ (Expert if there is no Hard chart). Unrated songs go last.':
  sort.startsWith('title-')?'Sorted by song title.':'Sorted by date added. Built-in and undated songs go last.');
 $('libraryResetSearch').textContent=librarySearchState.query.trim()?'Clear search and filters':'Show all songs';
 for(const button of sourceFilters.querySelectorAll('[data-library-scope]')){
  button.setAttribute('aria-pressed',String(button.dataset.libraryScope===librarySearchState.scope));
 }
 if(!$('libraryNoResults').hidden)set('libraryEmptyHint',personalPlaylists.emptyMessage||(librarySearchState.scope==='my-songs'&&!custom.length?'Songs you import or create will appear here.':'Try another search or choose a different filter.'));
 const count=campaign?
  `${playerName(campaignProgress().nickname)} · ${chapterClears(all,campaignProgress().cleared)} / ${all.length} cleared`:
  pending?'Estimating difficulty…':filtering?`${results.length} of ${all.length} tracks`:`${all.length} ${all.length===1?'track':'tracks'}`;
 if($('progressText').textContent!==count)set('progressText',count);
 const rows=document.createDocumentFragment();
 for(const [rowIndex,{track:t,index}] of results.entries()){
  const button=document.createElement('button'),locked=!isUnlocked(t),cleared=campaign&&campaignProgress().cleared.includes(t.id);
  button.type='button';button.className=`track ${t===selected?'selected':''} ${locked?'locked':''}`;button.dataset.track=t.id;button.dataset.uiHover='';
  button.setAttribute('aria-pressed',String(t===selected));
  button.innerHTML='<span class="track-index"></span><span class="miniart"><span class="mini-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span><img class="mini-cover-image" alt="" hidden></span><span class="trackname"><b></b><small></small></span><span class="trackstate"></span>';
  button.querySelector('.track-index').textContent=String((free&&sort!==DEFAULT_LIBRARY_SORT?rowIndex:index)+1).padStart(2,'0');
  button.querySelector('.miniart').style.setProperty('--c',t.color);
  drawArtwork(button.querySelector('.miniart'),button.querySelector('.mini-cover-image'),t);
  button.querySelector('b').textContent=t.title;
  const reference=libraryReferenceSlot(t),chart=t.charts[reference??studioDifficulty(t,diff)],source=t.official?'Fixed charts':t.imported&&!t.persisted?'Session only':
   (t.source==='youtube'||t.source==='link')?'Link import · saved locally':t.source==='studio'?'Studio chart':t.source==='osu'?'osu!mania · 4K':t.source==='native'?'Shared map · 4K':'Imported';
  const rowStars=free?referenceRating(t):null;
  button.querySelector('small').textContent=`${fmt(chart.duration)} · ${chart.bpm} BPM est. · ${source}`;
  if(rowStars)button.querySelector('small').append(' · '+starsLabel(rowStars.stars)+(rowStars.slot==='normal'?' (Normal)':isDifficultySort(librarySearchState.sort)?' ('+title(rowStars.slot)+')':' (Reference)'));
  const state=button.querySelector('.trackstate');
  state.textContent=locked?'LOCKED':cleared?'CLEARED':t.official?'READY':'LOCAL';
  if(cleared)state.classList.add('cleared');
  button.onclick=()=>{
   if(busy)return;
   for(const before of list.querySelectorAll('.selected')){before.classList.remove('selected');before.setAttribute('aria-pressed','false');}
   button.classList.add('selected');button.setAttribute('aria-pressed','true');$('libraryOutside').hidden=true;
   selected=t;diff=studioDifficulty(t,diff);lastFreeSelection={track:t,difficulty:diff};songPreview.select(t,{gesture:true});renderSelection();
  };
  rows.append(button);
 }
 list.replaceChildren(rows);
 if(focused)Array.from(list.children).find(button=>button.dataset.track===focused)?.focus({preventScroll:true});
 renderDifficultyRatings();
}
function renderLabButtons(official){
 $('import').disabled=busy;
 $('openChartStudio').hidden=tab!=='free';
 $('openChartStudio').disabled=busy;
 $('generateCurrent').hidden=tab!=='free'||!official;
 $('generateCurrent').disabled=busy;
}
const campaignMedalDialog=mountCampaignMedalDialog($('campaignRewards'),{store,readStore:readSavedCampaignState,trackTitle:id=>tracks.find(track=>track.id===id)?.title});
function renderCampaignGoals(track,chart){
 const panel=$('campaignGoals'),rewards=$('campaignRewards');
 rewards.hidden=panel.hidden=tab!=='campaign';
 if(panel.hidden)return;
 const prior=campaignProgress().medals[track.id+'/'+diff]||[];
 const list=$('campaignGoalList');list.replaceChildren();
 for(const goal of campaignGoals(chart)){
  const item=document.createElement('li');
  const earned=prior.includes(goal.id);
  item.dataset.earned=String(earned);
  item.innerHTML='<span class="campaign-medal-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 3h8l-1 6H9z"/><circle cx="12" cy="15" r="6"/><path class="campaign-medal-check" d="m9.5 15 1.6 1.8 3.4-3.5"/></svg></span><span class="campaign-medal-copy"><b></b><small></small></span><span class="campaign-medal-status"></span>';
  item.querySelector('b').textContent=goal.title;
  item.querySelector('small').textContent=goal.detail;
  item.querySelector('.campaign-medal-status').textContent=earned?'Earned':'To earn';
  list.append(item);
 }
 set('campaignRoute',track.route||'Campaign');
 const next=(track.requires||[]).filter(id=>!campaignProgress().cleared.includes(id));
 set('campaignUnlock',next.length?'Clear at 75%: '+next.map(id=>tracks.find(t=>t.id===id)?.title||id).join(' + '):'Clear at 75% accuracy to advance. Earn optional medals for skins.');
}
const importedMaps=track=>track?.source==='osu'||track?.source==='native';
const difficultyName=(track,level)=>track?.chartNames?.[level]||track?.osuDifficulties?.[level]||title(level);
function renderDifficulties(track){
 if(tab==='campaign')ratings.ensure(track);
 const host=$('difficulties');
 const prior=host.contains(document.activeElement)?document.activeElement.dataset.diff:null;
 const choose=level=>{if(!busy){diff=level;renderSelection();}};
 if(importedMaps(track)){
  host.classList.remove('difficulty');
  renderMapDifficultyList(host,{charts:track.charts,labels:track.chartNames??track.osuDifficulties,selectedSlot:diff,onSelect:choose,disabled:busy});
 }else{
  host.classList.remove('map-difficulty-list');host.classList.add('difficulty');
  host.setAttribute('role','group');host.setAttribute('aria-label','Map difficulty');
  host.replaceChildren(...DIFF.map(d=>{
   const b=document.createElement('button');b.type='button';b.innerHTML=`<span data-wordmark="${d}"><span class="word-copy">${title(d)}</span></span>`;b.dataset.diff=d;b.dataset.uiHover='';b.disabled=busy;
   b.setAttribute('aria-pressed',String(d===diff));
   b.className=d===diff?'active':'';b.onclick=()=>choose(d);return b;
  }));
  if(prior)Array.from(host.children).find(button=>button.dataset.diff===prior)?.focus({preventScroll:true});
 }
 renderDifficultyRatings();
}
function renderDifficultyRatings(){
 const host=$('difficulties'),hint=$('selectedChartRating');
 const enabled=(tab==='free'||tab==='campaign')&&Boolean(selected);
 const estimates=enabled?ratings.get(selected)?.ratings??[]:[];
 host.classList.toggle('has-chart-stars',enabled);
 hint.hidden=!enabled||!estimates.length;
 if(!enabled)return;
 for(const button of host.querySelectorAll('button[data-diff]')){
  let rating=button.querySelector('.difficulty-stars');
  if(!rating){
   rating=document.createElement('span');rating.className='difficulty-stars';
   (button.querySelector('.map-difficulty-main')??button).append(rating);
  }
  const estimate=estimates.find(row=>row.slot===button.dataset.diff);
  rating.textContent=estimate?starFormat.format(estimate.stars)+' ★':'—';
  rating.setAttribute('aria-label',estimate?starFormat.format(estimate.stars)+' estimated stars':'Star estimate unavailable');
 }
}
function syncMobilePlayDock(){
 const dock=$('mobilePlayDock');
 const action=$('mobilePlayTrack');
 const play=$('play');
 const select=$('mobilePlayDifficulty');
 const visible=tab==='free'&&Boolean(selected)&&!partyInfo&&$('menu').hasAttribute('data-mobile-device');
 dock.hidden=!visible;
 if(!visible)return;
 const levels=DIFF.filter(level=>selected.charts[level]?.notes?.length);
 action.disabled=play.disabled;
 textIfChanged(action,busy?'Loading…':'Play Track');
 textIfChanged($('mobilePlayTitle'),selected.title);
 const options=levels.map(level=>[level,difficultyName(selected,level)]);
 if(select.options.length!==options.length||options.some(([value,label],i)=>select.options[i].value!==value||select.options[i].text!==label)){
  select.replaceChildren(...options.map(([value,label])=>new Option(label,value)));
 }
 select.disabled=busy||!levels.length;
 select.value=diff;
}
$('mobilePlayTrack').onclick=()=>{if(!$('mobilePlayDock').hidden&&!$('play').disabled)playWithParty();};
$('mobilePlayDifficulty').onchange=event=>{
 const level=event.target.value;
 if(tab==='free'&&!busy&&!partyInfo&&selected?.charts[level]?.notes?.length){
  diff=level;renderDifficulties(selected);renderSelection();
 }
};
function renderSelection(){if($('soloGameplayModifiers'))$('soloGameplayModifiers').hidden=tab!=='free'||Boolean(partyInfo);trackOptions.update(tab==='free',selected,busy);importManager.update({enabled:tab==='free',tracks:available(),busy});if(busy)songPreview.pause();songPreview.showTrack(selected);if(!selected){syncMobilePlayDock();return;}const t=selected;diff=studioDifficulty(t,diff);const c=t.charts[diff];renderSessionImport(t);$('removeSong').hidden=!t.imported&&!t.persisted;$('removeSong').disabled=busy;$('exportOsu').hidden=$('removeSong').hidden;$('exportOsu').disabled=busy;$('exportNative').hidden=tab!=='free'||t.official||(!t.audio&&!t.imported&&!t.persisted);$('exportNative').disabled=busy;$('coverActions').hidden=$('removeSong').hidden;$('changeCover').disabled=busy;$('resetCover').disabled=busy||!t.artworkOverride;renderLabButtons(t.official);renderCampaignGoals(t,c);$('cover').style.setProperty('--c',t.color);drawArtwork($('cover'),$('coverImage'),t);set('coverLabel',t.official?`STAGE ${String(chapterTracks(tracks,t.chapter??CLASSIC_CHAPTER).indexOf(t)+1).padStart(2,'0')}`:'CUSTOM TRACK');set('trackSource',t.official?'OFFICIAL / FIXED CHART':t.source==='studio'?'LOCAL / STUDIO CHART':t.source==='osu'?'LOCAL / OSU!MANIA 4K':t.source==='native'?'LOCAL / SHARED MAP':'LOCAL / GENERATED');set('trackTitle',t.title);set('trackMeta',`${t.subtitle?t.subtitle+' · ':''}${fmt(c.duration)} · ${c.bpm} BPM estimate`);renderDifficulties(t);set('difficultyHint',importedMaps(t)?'Original map names':({easy:'Core rhythm',normal:'Balanced',hard:'Fast patterns',expert:'Dense patterns'})[diff]);set('noteCount',c.notes.length);set('holdCount',c.notes.reduce((n,x)=>n+Number(x.end>x.t),0)+' HOLDS');set('density',(c.notes.length/c.duration).toFixed(2));set('best',(tab==='campaign'&&t.official?getCampaignScores(activeCampaignSave(store),t.id,diff):getScores(t.id,diff))[0]?.score.toLocaleString()||'—');$('play').disabled=busy||!isUnlocked(t)||!c.notes.length||Boolean(partyInfo&&(tab!=='campaign'||partyInfo.role!=='host'));$('play').innerHTML=!isUnlocked(t)?'STAGE LOCKED <span>×</span>':busy?'LOADING AUDIO…':'<span data-wordmark="play"><span class="word-copy">PLAY TRACK</span></span> <span aria-hidden="true">→</span>';if(partyInfo&&tab==='campaign'&&isUnlocked(t)&&!busy)set('play','Play in co-op');set('playHint',partyInfo?(tab==='campaign'?(partyInfo.role==='host'?'Both players must ready up in Multiplayer.':'The party host chooses the stage.'):'Leave the party to play solo.'):!isUnlocked(t)?'See the campaign route to unlock this stage.':'SPACE to start · ESC for settings');syncMobilePlayDock();}
function replayTrack(run){
 const t=[...tracks,...custom].find(t=>t.id===run.trackId);
 return t&&t.charts[run.difficulty]&&chartFingerprint(t.charts[run.difficulty])===run.fingerprint?t:null;
}
const storedDuelIds=new Set();
let sessionDuel=null,loadingDuel=false;
const duelAvailable=run=>storedDuelIds.has(run.id)||sessionDuel?.id===run.id;
async function refreshDuelReplays(){
 try{
  const ids=await duelReplayIds();
  storedDuelIds.clear();for(const id of ids)storedDuelIds.add(id);
  if(tab==='scores'&&!game)renderScores();
 }catch{}
}
async function startStoredReplay(run,videoFormat){
 if(busy||game||loadingDuel)return;
 if(run.mode!=='multiplayer'){
  const track=replayTrack(run);
  if(!track){toast('The original song or chart is not available on this device.');return;}
  return start({track,difficulty:run.difficulty,replay:run,videoFormat});
 }
 loadingDuel=true;
 try{
  await audioContext();
  const entry=sessionDuel?.id===run.id?sessionDuel.entry:await readDuelReplay(run.id);
  if(!entry||chartFingerprint(entry.chart)!==run.fingerprint)throw Error('This duel replay is no longer available on this device.');
  const track={id:run.trackId,title:run.title,charts:{[run.difficulty]:entry.chart},chartNames:{[run.difficulty]:run.difficultyLabel},duelAudio:entry.audio,duelOpponentChart:entry.opponent?.chart};
  return start({track,difficulty:run.difficulty,replay:{...run,events:entry.events,opponent:entry.opponent},videoFormat});
 }catch(error){toast(error.message);}
 finally{loadingDuel=false;}
}
function watchReplay(run){void startStoredReplay(run);}
void refreshDuelReplays();
function openReplayPreset(){
 if(busy||game)return;
 const recent=readRunHistory().find(run=>run.mode==='multiplayer'?duelAvailable(run):Array.isArray(run.events)&&replayTrack(run));
 const hint='Song, difficulty, player and key inputs always stay visible.';
 const commit=(preview=false)=>{
  const palette=modalContent.querySelector('input[name=replayPalette]:checked')?.value;
  const previous=store.settings.replayPreset;
  store.settings.replayPreset=normalizeReplayPreset({palette,performance:$('replayPresetPerformance').checked,hitSound:$('replayPresetHits').checked,hitVoice:$('replayPresetVoice').value,missSound:$('replayPresetMiss').checked,effectsLevel:Number($('replayEffectsLevel').value)/100});
  if(!save()){
   if(previous===undefined)delete store.settings.replayPreset;else store.settings.replayPreset=previous;
   set('replayPresetHint','This browser could not save the replay look. Your previous look is unchanged.');
   return;
  }
  closeModal();
  if(preview&&recent)watchReplay(recent);
  else toast('Replay look saved.');
 };
 const syncReplayEffectsControl=()=>{
  const level=$('replayEffectsLevel'),text=level.value+'%';
  level.disabled=!$('replayPresetHits').checked&&!$('replayPresetMiss').checked;
  level.setAttribute('aria-valuetext',text);set('replayEffectsValue',text);
 };
 const populate=value=>{
  const preset=normalizeReplayPreset(value);
  modalContent.querySelector(`input[name=replayPalette][value="${preset.palette}"]`).checked=true;
  $('replayPresetPerformance').checked=preset.performance;
  $('replayPresetHits').checked=preset.hitSound;$('replayPresetVoice').value=preset.hitVoice;$('replayPresetMiss').checked=preset.missSound;
  $('replayEffectsLevel').value=Math.round(preset.effectsLevel*100);syncReplayEffectsControl();
  refreshSelectMenus(modal);
 };
 modalOpen(REPLAY_PRESET_MARKUP,{replayPresetSave:()=>commit(),replayPresetPreview:()=>commit(true),replayPresetReset:()=>{
  populate(DEFAULT_REPLAY_PRESET);set('replayPresetHint','Defaults selected. Save to apply. '+hint);
 }});
 for(const id of ['replayPresetHits','replayPresetMiss'])$(id).addEventListener('change',syncReplayEffectsControl);
 $('replayEffectsLevel').addEventListener('input',syncReplayEffectsControl);
 populate(store.settings.replayPreset);
 $('replayPresetPreview').disabled=!recent;
 if(!recent)set('replayPresetHint',hint+' Finish one run to preview the look here.');
}
function offerVideoExport(run,preferredFormat){
 if(busy||game||!run||!(run.mode==='multiplayer'?duelAvailable(run):replayTrack(run)))return;
 const formats=replayVideoFormats();
 if(!formats.length){toast('This browser does not support local video recording.');return;}
 const top=formats[0], mp4=formats.find(f=>f.extension==='mp4');
 modalOpen(`<span class="eyebrow">LOCAL VIDEO EXPORT</span><h2>Export replay video</h2>
  <p>Records the playfield, song and input overlay at 720p, including a 3‑2‑1 countdown before the music.</p>
  <p class="settings-note"><strong>Stay on this tab and keep it focused.</strong> Switching tabs, minimizing or clicking another window cancels the recording. This warning won’t appear in the video.</p>
  <label class="settingrow">Recording format <select id="videoFormat"></select></label>
  <p id="videoFormatHint" class="muted"></p><div class="modal-actions"><button class="primary" id="startVideoExport">Start export</button><button class="secondary" id="closeVideoExport">Cancel</button></div>`,{
  startVideoExport:()=>{
   const selectedFormat=formats[Number($('videoFormat').value)]??top;
   closeModal();void startStoredReplay(run,selectedFormat);
  },closeVideoExport:closeModal});
 const select=$('videoFormat');
 select.replaceChildren(...formats.map((f,i)=>new Option(f.label??(f.extension==='mp4'?'MP4':'WebM'),String(i))));
 const preferred=formats.find(f=>f.extension===preferredFormat)||mp4;
 if(preferred)select.value=String(formats.indexOf(preferred));
 const explain=()=>set('videoFormatHint',(formats[Number(select.value)]??top).extension==='mp4'?
  'Saves an MP4 on this device. Nothing is sent to YouTube.':'This browser uses WebM for this selection. The video is not uploaded.');
 select.onchange=explain;explain();refreshSelectMenus(modal);
}
let lastVideo=null,videoIssue=null,videoUrl='',videoSaved=null,lastVideoSource='replay';
function renderVideoExports(){
 const panel=$('videoExports'),link=$('videoDownload'),retry=$('videoRetry');
 panel.hidden=!lastVideo&&!videoIssue;
 $('latestVideo').hidden=!lastVideo;
 $('videoExportIssue').hidden=!videoIssue;
 if(lastVideo){
  link.href=videoUrl;link.download=lastVideo.filename;
  set('videoExportTitle',lastVideo.title);
  const size=(lastVideo.blob.size/(1024*1024)).toFixed(1);
  const storage=videoSaved===true?(lastVideoSource==='auto'?'Kept with this run until newer recordings replace it.':'Kept in this browser until the next successful replay export.'):
   videoSaved===false?'Download it before closing this page. Browser storage could not keep a copy.':'Saving a copy in this browser…';
  set('videoExportDetails',`${lastVideoSource==='auto'?'Auto-recorded run':'Replay export'} · ${lastVideo.extension.toUpperCase()} · ${size} MB. ${storage}`);
 }
 if(videoIssue){
  set('videoExportError',videoIssue.reason);
  const webm=videoIssue.extension==='mp4'&&replayVideoFormats().some(f=>f.extension==='webm');
  retry.hidden=!videoIssue.run||!replayTrack(videoIssue.run);
  retry.textContent=webm?'Retry with WebM':'Retry export';
  retry.onclick=()=>offerVideoExport(videoIssue.run,webm?'webm':videoIssue.extension);
 }
}
function setLastVideo(video,saved,source){
 if(!(video?.blob instanceof Blob)||video.blob.size===0)return;
 if(lastVideo&&videoCompletionTime(video)<=videoCompletionTime(lastVideo))return;
 if(videoUrl)URL.revokeObjectURL(videoUrl);
 lastVideo=video;videoSaved=saved;lastVideoSource=source;
 videoUrl=URL.createObjectURL(video.blob);renderVideoExports();
}
function updateLastVideoStorage(video,saved){
 if(lastVideo!==video)return;
 videoSaved=saved;renderVideoExports();
}
function toExportHistory(){
 exitGame();if(!busy)tabTo('scores');
}
function videoFailure(reason,run,format){
 busy=false;
 videoIssue={reason,run,extension:format?.extension};
 toExportHistory();renderVideoExports();toast(reason);
}
let savedRunVideos=new Set(),pendingRunVideos=new Map(),sessionRunVideo=null,videoIndexRequest=0;
async function refreshRunVideos(){
 const request=++videoIndexRequest;
 const manual=readLastVideo().catch(()=>null);
 try{
  const rows=await readRunVideoIndex();
  if(request!==videoIndexRequest)return;
  savedRunVideos=new Set(rows.map(row=>row.id));
  const [replay,auto]=await Promise.all([manual,readNewestRunVideo(rows).catch(()=>null)]);
  if(request!==videoIndexRequest)return;
  setLastVideo(replay,true,'replay');
  setLastVideo(auto,true,'auto');
  if(tab==='scores'&&!game)renderScores();
 }catch{
  const replay=await manual;
  if(request===videoIndexRequest)setLastVideo(replay,true,'replay');
 }
}
void refreshRunVideos();
function downloadLocalFile(video){
 const url=URL.createObjectURL(video.blob),link=document.createElement('a');
 link.href=url;link.download=video.filename;document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
async function downloadIndexed(video){
 if(video.seekable!==true)toast('Preparing the video for seeking…');
 let result;
 try{result=await indexVideo(video);}
 catch{toast('Could not index this recording. Downloading the original; seeking may not work.');result=video;}
 downloadLocalFile(result);
}
$('videoDownload').addEventListener('click',e=>{
 if(!lastVideo||lastVideo.seekable===true)return;
 e.preventDefault();void downloadIndexed(lastVideo);
});

async function downloadRunVideo(run){
 try{
  const video=pendingRunVideos.get(run.id)??(sessionRunVideo?.id===run.id?sessionRunVideo.video:await readRunVideo(run.id));
  if(!video?.blob)throw Error('This recording is no longer available on this device.');
  await downloadIndexed(video);
 }catch(e){toast(e.message||'Could not download this video.');void refreshRunVideos();}
}
function renderScores(){
 renderVideoExports();
 const byId=new Map([...tracks,...custom].map(track=>[track.id,track]));
 const legacy=Object.entries(store.leaderboardExp58).flatMap(([key,rows])=>{
  const split=key.lastIndexOf('/'),trackId=key.slice(0,split),difficulty=key.slice(split+1);
  const t=byId.get(trackId);
  return Array.isArray(rows)?rows.map(r=>({...r,trackId,difficulty,title:t?.title??'Removed local song',mode:t?.official?'campaign':'free'})):[];
 });
 const entries=readRunHistory(legacy).map(run=>{
  const t=byId.get(run.trackId);
  const title=t?.title??(!run.titleStyle&&/^(local-|lab-)/.test(run.trackId)?legacyChartTitle(run.title,run.chartVersion):run.title);
  return {...run,title};
 });
 const renderCover=(host,run)=>{
  const track=byId.get(run.trackId);
  if(!track)return;
  host.style.setProperty('--history-cover-color',track.color||'#88d8ff');
  const cover=artworkURL(track);
  if(!cover)return;
  const image=document.createElement('img');
  image.alt='';image.loading='lazy';image.src=cover;
  host.append(image);host.classList.add('has-song-image');
 };
 renderRunHistory($('scoreTable'),{entries,renderCover,onWatch:watchReplay,onExport:offerVideoExport,hasReplay:run=>run.mode==='multiplayer'?duelAvailable(run):Array.isArray(run.events),canWatch:run=>run.mode==='multiplayer'?duelAvailable(run):Boolean(replayTrack(run)),
  hasVideo:run=>savedRunVideos.has(run.id)||pendingRunVideos.has(run.id)||sessionRunVideo?.id===run.id,onDownload:downloadRunVideo});enhanceSelectMenus($('scoreTable'));
}
async function audioContext(){ctx??=new AudioContext();await ctx.resume();return ctx;}
let decodedTrack=null,decodedPromise=null;
async function decode(t){
 const ac=await audioContext();
 if(t.buffer)return t.buffer;
 if(t.duelAudio)return decodeRoomAudio(t.duelAudio).then(buffer=>[...Object.values(t.charts),t.duelOpponentChart].filter(Boolean).reduce((audio,chart)=>matchBuffer(ac,audio,chart),buffer));
 let task=decodedTrack===t?decodedPromise:null;
 if(!task){
  task=(async()=>{if(t.persisted){const file=await readSong(t.id);if(!file)throw Error('Local audio is missing. Import it again.');return ac.decodeAudioData(await file.arrayBuffer());}const r=await fetch(t.audio);if(!r.ok)throw Error(`Audio HTTP ${r.status}`);return ac.decodeAudioData(await r.arrayBuffer());})();
  decodedTrack=t;decodedPromise=task;
  task.catch(()=>{if(decodedPromise===task){decodedTrack=null;decodedPromise=null;}});
 }
 return task;
}
async function resample(buf) {
  const rate=22050;
  const off=new OfflineAudioContext(1,Math.ceil(buf.duration*rate),rate);
  const source=off.createBufferSource();
  source.buffer=buf;source.connect(off.destination);source.start();
  return (await off.startRendering()).getChannelData(0);
}

async function generateCharts(buf, requestedMode = DEFAULT_CHART_MODE, guideBuffer = null, progress = ()=>{}) {
  const engine=chartMode(requestedMode);
  if(!CHART_MODES[engine].holds)guideBuffer=null;
  if (buf.duration > 1800) throw Error('Maximum import length is 30 minutes.');
  if (buf.duration < 2) throw Error('Audio must be at least two seconds long.');
  if(guideBuffer && Math.abs(guideBuffer.duration-buf.duration)>.07)throw Error('Stem duration does not match the mix. Use the same audio without trims.');
  message('Analyzing musical attacks and local tempo…');
  progress('prepare');
  const pcm=await resample(buf);
  let guide=null;
  if(guideBuffer){
    const raw=await resample(guideBuffer);guide=new Float32Array(pcm.length);guide.set(raw.subarray(0,pcm.length));
  }
  progress('generate');
  const worker = new Worker(engine==='layered'?new URL('../runtime/chart-layered-568.js',import.meta.url):new URL('../runtime/chart-exp5-16.js',import.meta.url), {type:'module'});
  const charts = await new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => { worker.terminate(); data.error ? reject(Error(data.error)) : resolve(data.charts); };
    worker.onerror = e => { worker.terminate(); reject(Error(e.message)); };
    worker.onmessageerror = () => { worker.terminate(); reject(Error('Invalid chart generator response')); };
    worker.postMessage({pcm:pcm.buffer,rate:22050,engine,guide:guide?.buffer},guide?[pcm.buffer,guide.buffer]:[pcm.buffer]);
  });
  const expected = CHART_MODES[engine].version;
  if (!DIFF.every(level => charts?.[level]?.version === expected && Array.isArray(charts[level].notes))) {
    throw Error('Chart worker version mismatch. Close the old launcher and reopen the new build.');
  }
  if (!charts.normal.notes.length) throw Error('No playable musical attacks detected.');
  return charts;
}

function selectGenerated(id, title, color, buffer, charts, flags={},publish=true) {
  let track = custom.find(x => x.id === id);
  if (!track) {
    track = { id, title, color, buffer, charts, official: false, addedAt:Date.now(), ...flags };
    custom.push(track);
  }
  if(flags.imported&&(!track.persisted||flags.persisted))Object.assign(track,{...flags,title,buffer});
  if(publish){selected=track;busy=false;tabTo('free');toast('Four difficulty charts generated.');}
  return track;
}


function continueWithGenerated(){
 closeModal();
 ($('mobilePlayDock').hidden?$('play'):$('mobilePlayTrack')).focus({preventScroll:true});
}
function offerGeneratedActions(track,coverMissing){
 modalOpen(`<section class="library-modal generated-ready"><span class="eyebrow">FREE PLAY · GENERATED</span>
  <h2 id="generatedReadyTitle">Your charts are ready</h2><p id="generatedTrackName"></p>
  <p id="generatedCoverStatus" class="song-work-note" hidden></p>
  <p>Play the generated charts as they are, or open a copy in Chart Studio to edit it.</p>
  <div class="modal-actions"><button type="button" class="primary" id="continueGenerated">Continue without editing</button>
  <button type="button" class="secondary" id="editGenerated">Edit in Chart Studio</button></div>
 </section>`,{continueGenerated:continueWithGenerated,editGenerated:()=>void prepareStudio(track)});
 set('generatedTrackName',track.title);
 if(coverMissing){
  $('generatedCoverStatus').hidden=false;
  set('generatedCoverStatus',coverMissing==='update-bridge'?'The running Local Bridge cannot retrieve SoundCloud covers. Update it and import the link again, or choose a cover in Track options.':'No usable cover was found. You can choose one in Track options.');
 }
 $('continueGenerated').focus({preventScroll:true});
}

let pendingLocalImport=null;
const showSongImport=createSongImportMenu({modal,show:modalOpen,close:closeModal,
 chooseFile:options=>{
  pendingLocalImport=options;
  const input=$('file');
  input.multiple=!options.manual;
  input.accept='audio/*,.mp3,.wav,.ogg,.m4a,.flac,.mp4,.webm';
  input.click();
 },
 chooseOsu:()=>{$('osuPackageFile').multiple=true;$('osuPackageFile').click();},
 chooseOsuFolder:()=>$('osuFolder').click(),
 chooseYouTube:(options,onBack)=>openYouTubeImport({modal,show:modalOpen,close:closeModal,onBack,
  importFile:(file,thumbnail,source,retryLink,coverHint)=>showAudioImportOptions([file],{...options,source,thumbnail,retryLink,coverHint},retryLink)})});
function showAudioImportOptions(files,options={},onBack=()=>showSongImport(null,null,options.manual?'manual':'auto','generate')){
 if(busy||game||!files.length)return;
 openSongImportOptions({modal,show:modalOpen,close:closeModal,files,options,onBack,onContinue:next=>{
  const backToOptions=()=>showAudioImportOptions(files,next,onBack);
  if(files.length>1){void importBatch(files,{engine:next.engine});return;}
  return importWithIntent(files[0],{...next,backToOptions});
 }});
}
function openSongImport(flow='generate',intent='auto',engine=DEFAULT_CHART_MODE){
 if(busy||game||(!selected&&!tracks.length))return;
 if(tab!=='free'&&tab!=='studio')tabTo('free');
 songPreview.pause();showSongImport(null,null,intent,flow==='import'?'import':'generate',false,engine);
}
async function prepareTrimmedImport(file,options){
 if(busy||game||!file)return;
 songPreview.pause();busy=true;
 const progress=openSongWork('file');
 try{
  if(file.size>96*1024*1024)throw Error('Use an audio file smaller than 96 MiB.');
  const ac=await audioContext();
  const buffer=await ac.decodeAudioData(await file.arrayBuffer());
  if(buffer.duration<2||buffer.duration>1800)throw Error('Choose audio between two seconds and 30 minutes.');
  if(!progress.open())return;
  busy=false;
  openAudioTrimDialog({modal,show:modalOpen,close:()=>{},file,buffer,
   onCancel:()=>{if(options.backToOptions)options.backToOptions();else{closeModal();openSongImport('generate',options.manual?'manual':'auto',options.engine);}},
   onApply:async({start,end})=>{
    if(busy||game)return;
    busy=true;dismissButton.disabled=true;
    let trimmed,stem=options.stem,artworkOverride=options.artworkOverride;
    try{
     if(start<=.001&&end>=buffer.duration-.002)trimmed=file;
     else{
      const out=sliceAudioBuffer(ac,buffer,start,end);
      const encoded=await encodeVorbis(out);
      const name=file.name.replace(/\.[^.]+$/,'')+' · Trimmed.ogg';
      trimmed=new File([encoded],name,{type:'audio/ogg'});
      if(!artworkOverride&&!options.thumbnail)artworkOverride=(await extractTrackArtwork(file))??undefined;
      if(stem){
       const guide=await ac.decodeAudioData(await stem.arrayBuffer());
       if(Math.abs(guide.duration-buffer.duration)>.07)throw Error('The hold guide must match the untrimmed audio.');
       const sliced=sliceAudioBuffer(ac,guide,start,Math.min(end,guide.duration));
       stem=new File([await encodeVorbis(sliced)],'trimmed-guide.ogg',{type:'audio/ogg'});
      }
     }
    }finally{busy=false;dismissButton.disabled=false;}
    closeModal();
    await importWithIntent(trimmed,{...options,stem,artworkOverride,trim:false});
   }
  });
 }catch(error){if(progress.open())progress.fail(error,options.retryLink);}
 finally{busy=false;}
}
async function importWithIntent(file,options={}){
 if(options.trim){await prepareTrimmedImport(file,options);return;}
 if(options.manual){
  await prepareStudio(null,file,options.artworkOverride??options.thumbnail,undefined,options.retryLink);
  return;
 }
 await importFile(file,options);
}
async function importFile(file,{engine=DEFAULT_CHART_MODE,stem=null,source='file',artworkOverride,thumbnail,retryLink,coverHint}={},batch=null) {
  if (!file || (busy&&!batch) || game || !selected) return;
  engine=chartMode(engine);
  if(!CHART_MODES[engine].holds)stem=null;
  if(!batch){busy=true;renderSelection();message('Decoding local audio…');}
  const linked=source==='youtube'||source==='link';
  const progress=batch??openSongWork(linked?'youtube':'file');
  try {
    const sourceArtwork=thumbnail?await normalizeTrackArtwork(thumbnail).catch(()=>undefined):undefined;
    if(linked)progress.outcome?.('thumbnail',sourceArtwork?'done':'unavailable',sourceArtwork?'Cover image found':coverHint==='update-bridge'?'Update Local Bridge for SoundCloud covers':'Cover image unavailable');
    if(file.size>96*1024*1024)throw Error('Use an audio file smaller than 96 MiB.');
    const ac = await audioContext();
    const bytes = await file.arrayBuffer();
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash = Array.from(digest, x => x.toString(16).padStart(2, '0')).join('');
    const buf = await ac.decodeAudioData(bytes);
    if(buf.duration<.25||buf.duration>1800)throw Error('Choose audio between a quarter second and 30 minutes.');
    let guide=null,stemKey='';
    if(stem){
      const stemBytes=await stem.arrayBuffer();
      const stemDigest=new Uint8Array(await crypto.subtle.digest('SHA-256',stemBytes));
      stemKey='-guide-'+Array.from(stemDigest,x=>x.toString(16).padStart(2,'0')).join('');
      guide=await ac.decodeAudioData(stemBytes);
    }
    const charts = await generateCharts(buf, engine, guide, progress.step);
    progress.step('cover');
    const title = chartTitle(file.name.replace(/\.[^.]+$/, ''),charts.normal.version);
    const id='local-'+charts.normal.version+'-'+hash+stemKey;
    const previous=custom.find(song=>song.id===id);
    const addedAt=validAddedAt(previous?.addedAt)?previous.addedAt:Date.now();
    const embeddedArtwork=await extractTrackArtwork(file);
    const artwork={embeddedArtwork,sourceArtwork:sourceArtwork??previous?.sourceArtwork,
     artworkOverride:artworkOverride??previous?.artworkOverride};
    const hasCover=Boolean(artwork.sourceArtwork||artwork.embeddedArtwork||artwork.artworkOverride);
    progress.outcome?.('cover',hasCover?'done':'unavailable',hasCover?'Cover image prepared':'No cover image saved');
    let persisted=false,saveIssue='';
    progress.step('save');
    try{await saveSong({id,title,color:'#88d8ff',charts,...artwork,source,addedAt},file);persisted=true;}
    catch(e){saveIssue=localSaveIssue(e);}
    const track=selectGenerated(id,title,'#88d8ff',persisted?null:buf,charts,{persisted,imported:true,source,addedAt,sourceFile:persisted?null:file,...artwork,artScanned:true,saveIssue},!batch);
    if(batch)return {track,count:DIFF.length,skipped:0,unsaved:!track.persisted};
    void soundFx.play('generated',store.settings.soundFx);
    message(selected.persisted?'Saved to Free Play in this browser. Audio was not uploaded.':'Not saved. This copy is available for this session only.');
    if(!selected.persisted)toast('This song could not be saved. You can retry or download the audio.');
    if(progress.open())offerGeneratedActions(track,linked&&!hasCover?(coverHint??'unavailable'):undefined);
    return {track,count:DIFF.length,skipped:0,unsaved:!track.persisted};
  } catch (e) {
    if(batch)throw e;
    message('Import failed.');
    progress.fail(e,retryLink);
  } finally {
    if(!batch){progress.done();busy=false;renderSelection();$('file').value='';}
  }
}

let pendingOsuMap=null;
$('osuPackageFile').onchange=()=>{
 const input=$('osuPackageFile'),files=[...input.files],file=files[0];input.value='';
 if(!file||busy||game)return;
 if(files.length>1){
  if(files.some(item=>!/\.(pfmap|osz)$/i.test(item.name))){toast('Choose .pfmap or .osz packs in bulk, or one .osu with its audio.');return;}
  void importBatch(files);return;
 }
 if(/\.osu$/i.test(file.name)){
  pendingOsuMap=file;
  modalOpen('<span class="eyebrow">OSU!MANIA · 4K</span><h2>Add the map’s audio</h2><p>A .osu file contains the chart only. Pick the original audio, or use an .osz package with the audio included.</p><div class="modal-actions"><button class="primary" id="pickOsuAudio">Choose audio</button><button class="secondary" id="osuChooseBack">Back</button></div>',{
   pickOsuAudio:()=>$('osuAudioFile').click(),osuChooseBack:()=>{pendingOsuMap=null;showSongImport(null,null,'auto','import');}
  });
  return;
 }
 void importOsu(file);
};
$('osuAudioFile').onchange=()=>{
 const input=$('osuAudioFile'),audio=input.files[0],file=pendingOsuMap;input.value='';
 if(!audio||!file)return;
 pendingOsuMap=null;void importOsu(file,audio);
};
function mapImportView(){return tab==='free'||tab==='studio';}
function renderAfterMapImport(){
 renderMenu();
 if(tab==='studio')studioLibrary.render([...tracks,...custom]);
}
async function importOsu(file,audio,batch=null,packed=null){
 if((!file&&!packed)||(busy&&!batch)||game||!mapImportView())return;
 const native=/\.pfmap$/i.test(file?.name??'');
 if(!batch){busy=true;songPreview.release();renderSelection();}
 const progress=batch??openSongWork(native?'native':'osu');
 try{
  let pack;
  if(packed)pack=packed;
  else if(native)pack={songs:[await importNativeMapPack(file)],skipped:0};
  else if(audio){
   if(file.size>2*1024*1024||audio.size>96*1024*1024)throw Error('The map or audio file is too large.');
   const parsed=parseMania4K(await file.arrayBuffer());
   if(!parsed)throw Error('Choose an osu!mania map with exactly four keys.');
   const {title,artist,difficulty,chart}=parsed;
   pack={songs:[{title,artist,audio,artwork:null,charts:{normal:chart},difficulties:{normal:difficulty}}],skipped:0};
  }else pack=await importOsuArchive(file);
  const ac=await audioContext(),artCache=new Map(),added=[];
  let previousAudio=null,previousDecoded=null;
  const old=Number.isFinite(pack.skipped)?pack.skipped:Array.isArray(pack.skipped)?pack.skipped.length:0;
  let skipped=old,count=0,errors=[];
  async function audioInfo(f){
   const bytes=await f.arrayBuffer();
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   const buffer=await ac.decodeAudioData(bytes);
   if(buffer.duration<=0||buffer.duration>1800.2)throw Error('The audio must be playable and under 30 minutes.');
   return {hex,buffer,embeddedArtwork:await extractTrackArtwork(f)};
  }
  for(const entry of pack.songs){
   progress.step('decode');
   const {audio:f,difficulties,artwork,artist,title}=entry;
   const candidateCount=Object.keys(entry.charts).length;
   if(f!==previousAudio){previousAudio=f;previousDecoded=audioInfo(f);}
   let info;
   try{info=await previousDecoded;}catch(e){skipped+=candidateCount;errors.push(e);continue;}
   const {buffer,hex,embeddedArtwork}=info,charts={},osuDifficulties={};
   for(const level of DIFF){
    const c=entry.charts[level];
    if(!c?.notes?.length||c.notes.some(n=>(n.end??n.t)>buffer.duration+.05)){
     if(c?.notes?.length){skipped++;errors.push(Error('A chart extends past the end of the audio.'));}
     charts[level]=blankStudioChart(buffer.duration);continue;
    }
    osuDifficulties[level]=difficulties?.[level]||level[0].toUpperCase()+level.slice(1);
    charts[level]={...c,difficulty:level,duration:buffer.duration};
   }
   const levels=Object.keys(osuDifficulties);
   if(!levels.length)continue;
   if(artwork&&!artCache.has(artwork))artCache.set(artwork,normalizeTrackArtwork(artwork).catch(()=>undefined));
   const sourceArtwork=artwork?await artCache.get(artwork):undefined;
   const key=new TextEncoder().encode(JSON.stringify([title,artist,levels.map(d=>[d,osuDifficulties[d],chartFingerprint(charts[d])])]));
   const digest=await crypto.subtle.digest('SHA-256',key);
   const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   const id=(native?'native-':'osu-')+hex+'-'+hash,previous=custom.find(t=>t.id===id);
   if(previous){added.push(previous);count+=levels.length;continue;}
   const track={id,title,color:'#a0caff',source:native?'native':'osu',imported:true,official:false,addedAt:Date.now(),subtitle:artist,charts,chartNames:osuDifficulties,sourceArtwork,embeddedArtwork,artScanned:true};
   progress.step('save');
   try{await saveSong(track,f);track.persisted=true;}
   catch(e){Object.assign(track,{buffer,sourceFile:f,persisted:false,saveIssue:localSaveIssue(e)});}
   custom.push(track);added.push(track);count+=levels.length;
  }
  if(!added.length)throw Error(errors[0]?.message||'No playable 4K charts were found.');
  const unsaved=added.some(t=>!t.persisted);
  if(batch)return {track:added[0],count,skipped,unsaved};
  selected=added[0];diff=studioDifficulty(selected,'normal');
  const mapType=native?'shared 4K':'osu!mania 4K';
  message(`Imported ${count} ${mapType} ${count===1?'chart':'charts'}.${skipped?` Skipped ${skipped} incompatible ${skipped===1?'map':'maps'}.`:''}${added.some(t=>!t.persisted)?' Some songs are session only.':' Saved in Free Play.'}`);
  toast(`${count} ${mapType} ${count===1?'chart':'charts'} ready.${skipped?` ${skipped} skipped.`:''}`);
 }catch(e){if(batch)throw e;message('Map import failed.');toast(e.message||'Could not read the beatmap.');}
 finally{if(!batch){progress.done();busy=false;renderAfterMapImport();}}
}
$('osuFolder').onchange=()=>{
 const input=$('osuFolder'),files=[...input.files];input.value='';
 if(files.length)void scanOsuFolder(files);
};
async function scanOsuFolder(files){
 if(busy||game||!mapImportView())return;
 busy=true;songPreview.release();renderSelection();
 const controller=new AbortController();
 modalOpen('<section class="library-modal"><span class="eyebrow">OSU!STABLE · LOCAL FOLDER</span><h2>Finding 4K maps</h2><p id="folderImportStatus" role="status">Reading maps from the folder you selected…</p><div class="modal-actions"><button type="button" class="secondary" id="stopFolderScan">Cancel</button></div></section>',{stopFolderScan:()=>{controller.abort();closeModal();}});
 const status=$('folderImportStatus'),onClose=()=>{if(!modal.open)controller.abort();};
 modal.addEventListener('close',onClose);
 dismissButton.onclick=()=>{controller.abort();closeModal();};
 try{
  const result=await importOsuFolder(files,{signal:controller.signal,onProgress:({phase,scanned,total,found})=>{
   if(status.isConnected&&phase==='scan')status.textContent=`Checked ${scanned} / ${total} maps · ${found} compatible`;
  }});
  if(controller.signal.aborted||!status.isConnected)return;
  showOsuFolderMaps(result);
 }catch(e){if(!controller.signal.aborted)showOsuFolderError(e);}
 finally{modal.removeEventListener('close',onClose);dismissButton.onclick=dismissModal;busy=false;renderSelection();}
}
function showOsuFolderError(error) {
  modalOpen('<section class="library-modal"><span class="eyebrow">OSU!STABLE · LOCAL FOLDER</span><h2>Could not import this folder</h2><p id="osuFolderError" role="alert"></p><div class="modal-actions"><button type="button" class="primary" id="retryOsuFolder">Choose another folder</button><button type="button" class="secondary" id="closeOsuFolderError">Close</button></div></section>', {
    retryOsuFolder: () => $("osuFolder").click(),
    closeOsuFolderError: closeModal
  });
  set("osuFolderError", error?.message || "Could not read the selected osu! folder.");
}
function showOsuFolderMaps(result){
 const tracks=result.songs;
 modalOpen('<section class="library-modal"><span class="eyebrow">OSU!STABLE · LOCAL FOLDER</span><h2>Choose 4K maps to import</h2><p id="folderImportSummary"></p><div class="bulk-map-controls"><button type="button" class="secondary" id="selectFolderMaps">Select first 20</button><button type="button" class="secondary" id="clearFolderMaps">Clear</button><span id="folderSelected" role="status"></span></div><div class="bulk-map-list" id="folderMapChoices"></div><div class="modal-actions"><button type="button" class="primary" id="confirmFolderMaps">Import selected</button><button type="button" class="secondary" id="cancelFolderMaps">Cancel</button></div></section>',{
  selectFolderMaps:()=>{rows.forEach((row,i)=>{row.checked=i<20;});sync();},
  clearFolderMaps:()=>{rows.forEach(row=>{row.checked=false;});sync();},
  confirmFolderMaps:()=>{const songs=tracks.filter((_,i)=>rows[i].checked);if(songs.length<=20&&songs.length)void importOsu(null,null,null,{songs,skipped:result.skipped.length});},
  cancelFolderMaps:closeModal
 });
 const list=$('folderMapChoices'),rows=[];
 set('folderImportSummary',`${tracks.length} compatible ${tracks.length===1?'entry':'entries'} found.${result.notScanned?` ${result.notScanned} maps were not scanned; try a smaller folder.`:''} Import up to 20 entries at a time.`);
 for(const [i,t] of tracks.entries()){
  const label=document.createElement('label'),check=document.createElement('input'),text=document.createElement('span');
  check.type='checkbox';check.checked=tracks.length<=20;check.addEventListener('change',sync);rows[i]=check;
  text.textContent=`${t.title} · ${Object.keys(t.charts).length} ${Object.keys(t.charts).length===1?'difficulty':'difficulties'}`;
  label.append(check,text);list.append(label);
 }
 function sync(){
  const n=rows.filter(row=>row.checked).length;
  $('confirmFolderMaps').disabled=!n||n>20;
  set('folderSelected',n>20?`${n} selected · limit 20`:`${n} selected`);
 }
 sync();
}
const batchLimit=20;
const stepLabel={read:'Reading the map pack',decode:'Decoding audio',prepare:'Preparing audio',generate:'Generating charts',cover:'Preparing the cover',save:'Saving to Free Play'};
async function importBatch(picked,options={}){
 if(busy||game||!picked.length)return;
 if(picked.length>batchLimit){toast(`Select up to ${batchLimit} files at a time.`);return;}
 const files=[...picked],errors=[],total=files.length;
 busy=true;songPreview.release();renderSelection();
 let stopped=false,successful=0,skipped=0,sessionOnly=0,first=null,generatedTrack=null;
 modalOpen('<span class="eyebrow">FREE PLAY · LOCAL IMPORT</span><h2>Importing files</h2><p id="batchImportStatus" role="status"></p><progress id="batchImportProgress" aria-label="Files processed" value="0"></progress><p id="batchImportDetail"></p><div class="modal-actions"><button class="secondary" id="stopBatchImport" type="button">Stop after this file</button></div>',{
  stopBatchImport:()=>{stopped=true;if($('stopBatchImport'))$('stopBatchImport').disabled=true;}
 });
 const status=$('batchImportStatus'),detail=$('batchImportDetail'),bar=$('batchImportProgress');
 bar.max=total;
 function step(value){if(detail.isConnected)detail.textContent=(stopped?'Finishing the current file. ':options.stem?'Single-file hold guide ignored for bulk import. ':'')+(stepLabel[value]||'Preparing this file')+'…';}
 try{
  for(const [index,file] of files.entries()){
   if(stopped)break;
   status.textContent=`${index+1} / ${total} · ${file.name}`;
   step('read');
   try{
    if(/\.osu$/i.test(file.name))throw Error('Import a standalone .osu file separately with its audio, or use a complete .osz pack.');
    const isMap=/\.(osz|pfmap)$/i.test(file.name);
    const result=isMap?await importOsu(file,null,{step}):await importFile(file,{...options,stem:null},{step});
    if(!result?.track)throw Error('No playable chart was found.');
    if(!isMap)generatedTrack??=result.track;
    first??=result.track;successful++;skipped+=result.skipped;sessionOnly+=Number(result.unsaved);
   }catch(e){errors.push({file:file.name,reason:e.message||'This file could not be read.'});}
   bar.value=index+1;
  }
 }finally{
  busy=false;
  if(first){selected=first;diff=studioDifficulty(selected,'normal');}
  renderAfterMapImport();
 }
 const unprocessed=total-successful-errors.length;
 const summary=[`${successful} of ${total} files accepted`,errors.length?`${errors.length} failed`:'',skipped?`${skipped} incompatible maps skipped`:'',sessionOnly?`${sessionOnly} session only`:'',unprocessed?`${unprocessed} cancelled`:''].filter(Boolean).join(' · ');
 message(summary);
 modalOpen(`<span class="eyebrow">FREE PLAY · LOCAL IMPORT</span><h2>Import complete</h2>
  <p id="batchImportSummary" role="status"></p><ul id="batchImportErrors" class="batch-import-errors" hidden></ul>
  ${generatedTrack?'<p id="batchGeneratedName"></p>':''}
  <div class="modal-actions"><button class="primary" id="finishBatchImport" type="button">${generatedTrack?'Continue without editing':'Done'}</button>
  ${generatedTrack?'<button type="button" class="secondary" id="editBatchGenerated">Edit in Chart Studio</button>':''}</div>`,
  {finishBatchImport:generatedTrack?continueWithGenerated:closeModal,
   ...(generatedTrack?{editBatchGenerated:()=>void prepareStudio(generatedTrack)}:{})});
 set('batchImportSummary',summary);
 if(generatedTrack){
  set('batchGeneratedName',`Ready to edit: ${generatedTrack.title}. You can open the other charts later from Free Play.`);
  void soundFx.play('generated',store.settings.soundFx);
 }
 const list=$('batchImportErrors');list.hidden=!errors.length;
 for(const {file,reason} of errors){const li=document.createElement('li');li.textContent=`${file}: ${reason}`;list.append(li);}
}
function localSaveIssue(error){
 return error?.name==='QuotaExceededError'?'Browser storage is full.':'This browser could not save the song.';
}
function renderSessionImport(track){
 const temporary=Boolean(track?.imported&&!track.persisted&&track.sourceFile);
 $('sessionImport').hidden=!temporary;
 $('retrySaveSong').disabled=busy;
 $('downloadImportedAudio').disabled=busy;
 if(temporary)set('sessionImportNotice',`${track.saveIssue||'The song could not be saved.'} This copy disappears when you close the page.`);
}
$('retrySaveSong').onclick=async()=>{
 const track=selected;
 if(busy||game||!track?.sourceFile||track.persisted)return;
 busy=true;renderSelection();
 try{
  await saveSong(track,track.sourceFile);
  Object.assign(track,{persisted:true,sourceFile:null,saveIssue:''});
  message('Saved to Free Play in this browser.');toast('Song saved locally.');
 }catch(e){track.saveIssue=localSaveIssue(e);toast(track.saveIssue);}
 finally{busy=false;renderMenu();}
};
$('downloadImportedAudio').onclick=()=>{
 const file=selected?.sourceFile;
 if(file&&!busy)downloadLocalFile({blob:file,filename:file.name||'PulseFour audio'});
};

function offerGeneratePreview(){
 if(!selected?.official||busy||game||tab!=='free')return;
 songPreview.pause();
 modalOpen(`<span class="eyebrow">FREE PLAY</span><h2 id="generateTitle" data-dialog-title>Auto-generate charts</h2>
  <p>Make a separate playable version. The original charts and scores stay unchanged.</p>
  ${chartModeFields('generateEngine')}
  <div class="modal-actions"><button type="button" id="confirmGenerate" class="primary">Generate</button><button type="button" id="cancelGenerate" class="secondary">Cancel</button></div>`,
  {confirmGenerate:()=>{const engine=readChartMode($('generateEngine'));closeModal();void generatePreview(engine);},cancelGenerate:closeModal});
}
async function generatePreview(engine){
  const track = selected;
  if (!track?.official || busy || game || tab !== 'free') return;
  const {version}=CHART_MODES[engine];
  const cached = custom.find(t => t.id === 'lab-' + track.id + '-' + version);
  if (cached) { selected = cached; renderMenu(); offerGeneratedActions(cached); return; }
  busy = true;
  renderSelection();
  message('Loading built-in audio…');
  const progress=openSongWork('builtIn');
  try {
    const buf = await decode(track);
    const charts = await generateCharts(buf, engine,null,progress.step);
    progress.step('ready');
    const generatedTrack=selectGenerated('lab-' + track.id + '-' + charts.normal.version, chartTitle(track.title,charts.normal.version), track.color, buf, charts,{audio:track.audio});
    void soundFx.play('generated',store.settings.soundFx);
    message('New charts ready. Campaign charts and scores are unchanged.');
    if(progress.open())offerGeneratedActions(generatedTrack);
  } catch (e) {
    message('Chart Lab generation failed.');
    toast(e.message);
  } finally {
    progress.done();
    busy = false;
    renderSelection();
  }
}
async function studioSourceFile(track){
 if(track.sourceFile)return track.sourceFile;
 if(track.persisted){
  const file=await readSong(track.id);
  if(file)return file;
 }
 if(track.audio){
  const url=new URL(track.audio,location.href);
  if(url.origin!==location.origin)throw Error('Only locally imported songs and built-in tracks can be edited.');
  const response=await fetch(url);
  if(!response.ok)throw Error('Could not read the song audio.');
  const blob=await response.blob();
  return new File([blob],url.pathname.split('/').at(-1)||'song.mp3',{type:blob.type});
 }
 throw Error('This song’s audio is missing. Import it again.');
}
function studioDraftSession(id,{track,file,difficulty},stored=false){
 const source={file,difficulty,track:{
  title:track.title,color:track.color,charts:track.charts,chartNames:track.chartNames,osuDifficulties:track.osuDifficulties,
  artworkOverride:track.artworkOverride,sourceArtwork:track.sourceArtwork,embeddedArtwork:track.embeddedArtwork,
 }};
 let queue=Promise.resolve();
 const schedule=work=>{
  const result=queue.then(work);queue=result.catch(()=>{});return result;
 };
 return {
  change:snapshot=>schedule(async()=>{
   await writeStudioDraft({id,updatedAt:Date.now(),trackTitle:track.title,
    label:difficultyName(track,difficulty),...snapshot},stored?null:source);
   stored=true;
  }),
  discard:()=>schedule(async()=>{if(stored){await deleteStudioDraft(id);stored=false;}}),
 };
}
async function recoverStudioDraft(id){
 if(busy||game)return;
 songPreview.release();busy=true;
 const progress=openSongWork('studio');
 try{
  const draft=await readStudioDraft(id);
  if(!draft)throw Error('This draft is no longer available.');
  const ac=await audioContext();
  const buffer=await ac.decodeAudioData(await draft.file.arrayBuffer());
  if(!progress.open())return;
  progress.step('ready');
  const context={track:draft.track,file:draft.file,buffer,difficulty:draft.difficulty};
  context.draftSession=studioDraftSession(id,context,true);
  busy=false;
  mountStudio(context,{name:draft.name,chart:draft.chart,mode:draft.mode,recovery:true});
 }catch(error){if(progress.open()){progress.done();toast(error.message||'This draft could not be recovered.');}}
 finally{busy=false;renderSelection();}
}
let studioDraftListRevision=0;
function showStudioDrafts(container){
 const revision=++studioDraftListRevision;
 const current=()=>revision===studioDraftListRevision&&tab==='studio';
 const list=container.querySelector('.studio-draft-list');
 const help=container.querySelector('.studio-drafts-help');
 void (async()=>{
  try{
   const drafts=await listStudioDrafts();
   if(!current())return;
   list.replaceChildren();
   container.hidden=!drafts.length;
   help.textContent='Drafts stay in this browser.';
   for(const draft of drafts){
    const row=document.createElement('div'),detail=document.createElement('div');
    const name=document.createElement('strong'),meta=document.createElement('small');
    row.className='studio-draft-row';name.textContent=draft.name.trim()||'Untitled draft';
    meta.textContent=[draft.trackTitle,draft.label,new Date(draft.updatedAt).toLocaleString()].filter(Boolean).join(' · ');
    detail.append(name,meta);
    const resume=document.createElement('button'),remove=document.createElement('button');
    for(const button of [resume,remove]){button.type='button';button.className='secondary';}
    resume.textContent='Resume';remove.textContent='Discard';remove.title='Discard this local draft';
    resume.onclick=()=>void recoverStudioDraft(draft.id);
    let confirming=false;
    remove.onclick=async()=>{
     if(!confirming){confirming=true;remove.textContent='Confirm discard';return;}
     resume.disabled=true;remove.disabled=true;
     try{
      await deleteStudioDraft(draft.id);row.remove();
      if(!list.children.length)container.hidden=true;
      (list.querySelector('button')??$('studioLaunchAudio'))?.focus({preventScroll:true});
     }catch{toast('Could not discard this draft.');resume.disabled=false;remove.disabled=false;}
    };
    row.append(detail,resume,remove);list.append(row);
   }
  }catch{if(current()){list.replaceChildren();container.hidden=false;help.textContent='Local draft storage is unavailable.';}}
 })();
}
function mountStudio(context,draft={}){
 const {track,file,buffer,difficulty}=context;
 context.draftSession??=studioDraftSession(crypto.randomUUID(),context);
 const original=track.charts?.[difficulty]??blankStudioChart(buffer.duration);
 activeStudio=openChartStudio({
  modal,show:modalOpen,close:closeModal,title:track.title,difficulty:difficultyName(track,difficulty),
  chart:draft.chart??original,originalChart:original,initialName:draft.name??(track.charts?`${track.title} · Studio`:track.title),dirtyInitially:Boolean(draft.chart),initialMode:draft.mode,audioBuffer:buffer,audioContext:ctx,recovery:draft.recovery,
  onDraftChange:context.draftSession.change,onDiscard:context.draftSession.discard,
  onMapAction:action=>openSongImport(action==='import'?'import':'generate',action==='create'?'manual':'auto'),
  onSave:async({name,chart,mode})=>{
   const charts=buildStudioCopy(mode==='blank'?null:track.charts,difficulty,chart);
   const id='studio-'+crypto.randomUUID();
   const copy={id,title:name,color:track.color||'#88d8ff',charts,source:'studio',
    artworkOverride:track.artworkOverride,sourceArtwork:track.sourceArtwork,embeddedArtwork:track.embeddedArtwork,
    official:false,persisted:true,imported:true,artScanned:true,addedAt:Date.now()};
   try{await saveSong(copy,file);}
   catch(e){throw Error(`${localSaveIssue(e)} Your draft is still open.`);}
   custom.push(copy);selected=copy;diff=difficulty;tabTo('free');
   message('Studio chart saved locally as a separate copy.');
   try{await context.draftSession.discard();toast('Studio chart saved.');}
   catch{toast('Chart copy saved. The old draft could not be removed.');}
  },
  onTest:async({name,chart,mode})=>{
   const charts=buildStudioCopy(null,difficulty,chart);
   const testTrack={id:'studio-preview',title:name||track.title,color:track.color,charts,buffer,official:false};
   const restore=()=>mountStudio(context,{name,chart,mode});
   closeModal();
   await start({track:testTrack,difficulty,studioReturn:restore});
   if(!game)restore();
  }
 });
}
function syncLibraryMode(){
 const library=tab==='free'||tab==='campaign';
 const intro=$('sectionIntro');
 if(library)intro.dataset.mode=activeGameMode;
 else delete intro.dataset.mode;
 $('sectionMode').hidden=!library;
 if(library)set('sectionModeName',GAME_MODES[activeGameMode].label);
}
function setGameMode(value){
 activeGameMode=normalizeGameMode(value);
 const control=$('libraryGameMode');
 control.value=activeGameMode;
 refreshSelectMenus(control);
 syncLibraryMode();
}
function openPlayModes(){
 if(partyInfo){toast('Leave the party to play solo.');return;}
 if(busy||game)return;
 modalOpen(`<section class="library-modal play-mode-dialog"><span class="eyebrow">WUFFBEAT</span><h2 id="playModesTitle">Choose a game mode</h2>
  <div class="play-mode-list">${Object.entries(GAME_MODES).map(([id,mode])=>`
   <button id="playMode-${id}" type="button" class="play-mode-choice secondary">
    ${mode.art?`<span class="mode-art" aria-hidden="true" style="--mode-art:url('${new URL(mode.art,document.baseURI).href}')"></span>`:''}
    <strong>${mode.label}</strong><small>${mode.description}</small><span aria-hidden="true">→</span>
   </button>`).join('')}</div>
  </section>`,Object.fromEntries(Object.keys(GAME_MODES).map(id=>['playMode-'+id,()=>{
   setGameMode(id);closeModal();tabTo('free',{restoreFree:true});
  }])));
 $('playMode-'+activeGameMode)?.focus({preventScroll:true});
}
const studioLibrary=createStudioLibraryList($('studioLaunchLibrary'),{
 difficultyName,drawArtwork,onEdit:(track,slot)=>void prepareStudio(track,null,undefined,slot),
 canRemove:removableLocalSong,onRemove:track=>confirmSongRemoval([track],{studio:true})
});
function renderStudioLauncher({focus=false}={}){
 studioLibrary.render([...tracks,...custom]);
 if(focus)$('studioLauncherTitle').focus({preventScroll:true});
 showStudioDrafts($('studioDrafts'));
}
async function prepareStudio(track,file=null,artworkOverride,preferredDifficulty=diff,retryLink){
 if(busy||game)return;
 songPreview.release();busy=true;renderSelection();
 const progress=openSongWork('studio');
 try{
  let buffer,difficulty;
  if(file){
   const ac=await audioContext();buffer=await ac.decodeAudioData(await file.arrayBuffer());difficulty='normal';
   track={title:file.name.replace(/\.[^.]+$/,''),sourceFile:file,color:'#88d8ff',artworkOverride,embeddedArtwork:await extractTrackArtwork(file)};
  }else{
   difficulty=studioDifficulty(track,preferredDifficulty);
   file=await studioSourceFile(track);
   const buffered=track.buffer||(decodedTrack===track?await decodedPromise.catch(()=>null):null);
   buffer=buffered??await (await audioContext()).decodeAudioData(await file.arrayBuffer());
  }
  if(buffer.duration<.25||buffer.duration>1800)throw Error('Choose a song between a quarter second and 30 minutes.');
  if(!progress.open())return;
  progress.step('ready');
  busy=false;
  mountStudio({track,file,buffer,difficulty});
 }catch(e){if(progress.open())progress.fail(e,retryLink);}
 finally{busy=false;renderSelection();$('file').value='';}
}
function leavePlaySession(){
 const restore=game?.studioReturn,online=game?.online;
 if(online){multiplayerRoom?.returnToLobby({abort:false});exitGame();tabTo('multiplayer');return;}
 exitGame();
 restore?.();
}
function readGameAppearance(notes,hud,session=null){
 let backgroundSkin=normalizeBackgroundSkin(session?session.backgroundSkin:store.settings.gameplayBackgroundSkin);
 if(backgroundSkin!==DEFAULT_BACKGROUND&&!campaignSkinSelectable(store,backgroundSkin,'notes'))backgroundSkin=DEFAULT_BACKGROUND;
 const backgroundId=session?session.backgroundId:store.settings.gameplayBackgroundOverrides?.[backgroundSkin];
 return normalizeReplayAppearance({notes,hud,hallway:store.settings.hallway,highwaySkin:store.settings.highwaySkin,layout:store.settings.hudLayout,direction:store.settings.direction,playfieldPosition:store.settings.playfieldPosition,
  backgroundSkin,backgroundId,visibility:{...store.settings.hudVisibility,inputOverlay:store.settings.hudVisibility?.inputOverlay??store.settings.inputOverlay}});
}
function setGameplayBackground(art){
 const root=$('game');
 root.toggleAttribute('data-gameplay-background',Boolean(art?.url));
 root.toggleAttribute('data-uploaded-gameplay-background',Boolean(art?.uploaded));
 if(art?.url)root.style.setProperty('--gameplay-background',`url(${JSON.stringify(art.url)})`);
 else root.style.removeProperty('--gameplay-background');
}

async function start(options={}){
 const replay=options.replay??null,videoFormat=options.videoFormat??null,editorPreview=options.editorPreview===true,studioReturn=options.studioReturn??null,t=options.track??selected,d=options.difficulty??diff,mode=editorPreview?'hud-edit':studioReturn?'studio':replay?'replay':tab;
 const online=options.online??null;
 if(busy||game||!t||(!replay&&!online&&!isUnlocked(t))||!t.charts[d]?.notes?.length)return;
 if(partyInfo&&!online&&!replay&&!studioReturn&&!editorPreview){toast('Leave the party to play solo.');return;}
 const autoVideo=!replay&&!studioReturn&&!editorPreview&&store.settings.autoRecordRuns;
 const campaignSave=mode==='campaign'&&t.official?activeCampaignSave(store):null;
 if(mode==='campaign'&&!campaignSave)return;
 const nickname=normalizeNickname(replay?replay.nickname:campaignSave?.nickname??store.settings.nickname);
 const modifier=gameplayModifier(replay?.settings?.modifier??online?.modifier??(mode==='free'?soloGameplayModifier:'standard'));
 const chart=t.charts[d],prefs={modifier,
  speed:replay?.settings?.speed??store.settings.speed,offset:replay?.settings?.offset??store.settings.offset,
  ...normalizeKeyBindings(replay?.settings?.keys??store.settings.keys,replay?.settings?.keys?replay.settings.altKeys:store.settings.altKeys)
 };
 songPreview.release();busy=true;renderSelection();const token=++loadToken;
 let backgroundArt;
 try{
  const buffer=await decode(t);if(token!==loadToken)return;
  const queue=replay?createReplayQueue(replay.events,{useRecordedAdvance:replay.useRecordedAdvance}):null;
  soundFx.stop();
  if(!replay&&!editorPreview&&(store.settings.soundFx.hit||store.settings.soundFx.miss))void soundFx.preload(ctx,store.settings.soundFx);
  const clock=new AudioClock(ctx,buffer,store.settings.volume);
  const mobileRender=useMobileGameplay({replay,videoFormat,editorPreview});
  $('game').toggleAttribute('data-mobile-render',mobileRender);
  $('menu').hidden=true;$('game').hidden=false;document.querySelector('header').hidden=true;
  const fallback=id=>loadSkin(id).catch(()=>loadSkin('arrow-neon').catch(()=>ORIGINAL));
  const savedAppearance=normalizeReplayAppearance(replay?.appearance);
  const currentSkin=(id,role)=>campaignSkinSelectable(store,id,role)?id:'arrow-neon';
  const [skin,hudSkin]=await Promise.all([fallback(savedAppearance?.notes??currentSkin(online?.noteSkin??store.settings.skinId,'notes')),
   fallback(savedAppearance?.hud??currentSkin(store.settings.hudId,'hud'))]);
  const appearance=savedAppearance??readGameAppearance(skin.id,hudSkin.id,replay?{}:null);
  if(replay&&!savedAppearance)appearance.highwaySkin=replayHighwaySkin(null);
  if(appearance.backgroundId||appearance.backgroundSkin){
   backgroundArt=await resolveGameplayBackground(appearance,loadSkin);
   if(token!==loadToken){backgroundArt.revoke();return;}
  }
  const replayPreset=normalizeReplayPreset(store.settings.replayPreset);
  const replayHitAudio=replay||autoVideo?makeReplayHitAudio(ctx,clock,replayPreset,Boolean(videoFormat||autoVideo)):null;
  applyGameSkin(hudSkin,appearance.hallway);$('game').dataset.notes=skin.id;
  $('game').dataset.highwaySkin=replayHighwaySkin(appearance);
  $('game').toggleAttribute('data-replay',Boolean(replay));
  const alignedDock=!editorPreview&&!studioReturn;
  $('game').toggleAttribute('data-aligned-dock',alignedDock);
  if(alignedDock&&!videoFormat){
   const action=online?'Open match menu':replay?'Pause replay':'Pause track';
   gameTimeline.setAttribute('role','button');gameTimeline.setAttribute('aria-label',action);
   gameTimeline.tabIndex=0;
   gameTimeline.title=action;
  }else{
   for(const name of ['role','aria-label','tabindex','title'])gameTimeline.removeAttribute(name);
  }
  applyReplayPreset($('game'),replayPreset);
  playfieldPosition.set(appearance.playfieldPosition);
  applyGameDirection(appearance.direction);
  const stageRenderer=mobileRender&&autoVideo?'canvas':store.settings.renderer;
  const stage=createStage($('renderHost'),skin,stageRenderer,normalizeScrollDirection(appearance.direction),{mobile:mobileRender});
  const perfParam=new URLSearchParams(location.search);
  const frameBudget=mobileRender?mobileFrameBudget(perfParam.get('perf')==='low'):null;
  stage.mobileReduced=Boolean(frameBudget?.reduced);
  $('game').toggleAttribute('data-mobile-lite',stage.mobileReduced);
  set('rendererStatus',mobileRender?'Mobile performance · '+stage.kind:stage.kind);
  game={track:t,diff:d,mode,chart,prefs,nickname,online,studioReturn,editorPreview,mobileRender,backgroundArt,frameBudget,perfOverride:perfParam.has('perf'),fpsMeter:null,modifier,engine:new JudgeEngine(chart,{modifier}),clock,stage,stageRenderer,skin,hudSkin,appearance,campaignSave,replayPreset,replayHitAudio,
   replay,queue,video:null,videoFormat,autoVideo,videoLead:0,videoNotice:'',lastVideoFrame:undefined,started:false,recorder:replay?null:createRunRecorder(),pressed:queue?.pressed??[false,false,false,false],
   inputs:Array.from({length:4},()=>new Set()),paused:false,ended:false,lastEvent:-10,raf:0,resumeRaf:0,resumeDeadline:null};
  syncPerformanceReadout(game);
  game.controllerBindings=store.settings.gamepadBindings;
  setGameplayBackground(backgroundArt);
  game.gamepad=replay?null:createGamepadLaneInput(game.controllerBindings,{onPress:gameplayGamepadPress,onRelease:release});
  game.gamepad?.waitForNeutral();
  $('game').toggleAttribute('data-online',Boolean(online||replay?.opponent));
  $('game').toggleAttribute('data-duel-replay',Boolean(replay?.opponent));
  if(online){
   online.index=new WeakMap(game.engine.notes.map((note,index)=>[note,index]));
   online.stage=mountOpponentStage($('opponentStage'),online.opponentChart);
   online.pulses=0;online.lastReport=-Infinity;online.progressBlocked=false;
  }
  set('opponentStageName',replay?.opponent?playerName(replay.opponent.nickname):online&&partyInfo?.name?partyInfo.name:'Opponent');
  if(replay?.opponent){
   const other=replay.opponent,otherChart=other.chart??chart,engine=new JudgeEngine(otherChart,{modifier:other.modifier});
   const index=new WeakMap(engine.notes.map((note,i)=>[note,i]));
   game.opponentReplayStage=mountOpponentStage($('opponentStage'),otherChart,{replay:{
    ...other,engine,index,queue:createReplayQueue(other.events,{useRecordedAdvance:true})
   }});
   const building=game;
   await building.opponentReplayStage.ready;
   if(game!==building)return;
   building.opponentReplayStage.draw(performance.now(),-1);
  }
  set('gameTitle',t.title);set('replayPlayerName',playerName(nickname));set('gameDifficulty',difficultyName(t,d)+' · '+chart.bpm+' BPM est. · '+playerName(nickname)+(modifier!=='standard'?' · '+modifierLabel(modifier):''));
  $('videoExportBanner').hidden=!videoFormat&&!autoVideo;$('pause').hidden=Boolean(replay);$('pause').disabled=Boolean(videoFormat);$('pause').setAttribute('aria-label',online?'Open match menu':'Pause track');$('backToSongs').hidden=Boolean(videoFormat||editorPreview||studioReturn);$('backToSongs').disabled=true;
  const monitor=$('videoMonitorMute');monitor.hidden=!videoFormat;monitor.disabled=false;
  monitor.setAttribute('aria-pressed','false');
  $('cancelReplayVideo').textContent=videoFormat?'Cancel export':'Stop recording';
  set('gameMode',(replay?'WuffBeat · PulseFour':GAME_MODES[activeGameMode].name.toUpperCase())+' · '+(editorPreview?'HUD EDITOR':studioReturn?'STUDIO TEST':replay?.opponent?'MULTIPLAYER REPLAY':replay?'REPLAY':mode==='campaign'?'CAMPAIGN':online?.kind==='coop'?'CAMPAIGN CO-OP':online?'MULTIPLAYER':'FREE PLAY'));
  set('total',fmt(buffer.duration));set('speedLabel',`Scroll: ${prefs.speed.toFixed(2)} s`);
  set('timingLabel',`AUDIO CLOCK · ${prefs.offset} ms OFFSET`);
  const keyCap=k=>{const el=document.createElement('kbd');el.textContent=keyName(k);el.dataset.key=k;return el;};
  $('keyLegend').replaceChildren(...prefs.keys.map((k,i)=>{const el=keyCap(k);if(prefs.altKeys[i])el.textContent+=' / '+keyName(prefs.altKeys[i]);return el;}));
  $('inputOverlay').replaceChildren(...prefs.keys.map((k,i)=>{
   const lane=document.createElement('span');lane.className='input-lane';
   lane.append(keyCap(k));if(prefs.altKeys[i])lane.append(keyCap(prefs.altKeys[i]));return lane;
  }));$('inputOverlay').hidden=!replay&&!store.settings.inputOverlay;
  game.controlHintsReady=true;syncGameControlHints(game);
  $('judges').replaceChildren(...JUDGES.map(j=>{
   const row=document.createElement('div');row.className='judge-row';
   const a=document.createElement('span'),b=document.createElement('span');
   a.textContent=j;a.dataset.judgment=j;b.id='judge'+j;b.textContent='0';row.append(a,b);return row;
  }));
  set('combo','');set('judgment','');set('holdStatus','');set('replayLiveComboValue','0');
  if(autoVideo)makeReplayShell(game);
  syncGameHud(game);
  window.scrollTo(0,0);
  const current=game;
  const prepareVideo=async()=>{
   set('videoProgress','Preparing local video…');
   try{
    if(document.hidden||!document.hasFocus())throw Error('Keep this tab visible and focused to record.');
    const sprites=hudSkin.native?[]:[...new Set([...Object.values(hudSkin.hud),...Object.values(hudSkin.judgments)])].filter(name=>hudSkin.sprites[name]).map(name=>[skinSpriteURL(hudSkin,name),hudSkin.sprites[name]]);
    const stageSource=$('renderHost').querySelector('canvas');
    const opponentSource=online?$('opponentStage').querySelector('canvas'):null;
    const scene=await makeReplayScene(current.recordingShell??$('game'),{sprites,stageSource,opponentSource,update:()=>syncReplayFrame(current)});
    if(game!==current)return;
    const video=await prepareReplayVideo({scene,audioContext:ctx,stageCanvas:$('renderHost').querySelector('canvas'),title:t.title,
     difficulty:difficultyName(t,d),nickname,keys:prefs.keys.map((k,i)=>[k,prefs.altKeys[i]].filter(Boolean)),hallway:appearance.hallway,hudSkin,hudVisibility:appearance.visibility,
     direction:appearance.direction,format:videoFormat,duration:buffer.duration,kind:videoFormat?'replay':'run'});
    if(game!==current||(!videoFormat&&current.videoNotice)){video.cancel();if(game!==current)return;}
    else{
     current.video=video;
     if(document.hidden||!document.hasFocus())throw Error('Keep this tab visible and focused to record.');
     const lead=online?-clock.now():videoIntroSeconds({replay:Boolean(replay),recording:true,preferred:store.settings.countdown});
     if(online&&lead<.25)throw Error('Recording could not start before the match. You can export the replay from History.');
     current.videoLead=lead;
     set('videoProgress','Starting recorder…');
     const card={intro:{remaining:lead,total:lead}};
     set('countdown',Math.ceil(lead));
     current.stage.draw(current.engine.notes,0,prefs.speed,current.pressed,prefs.keys.map(keyName),current.engine.holds);
     if(online)online.stage?.draw(performance.now(),-lead);
     video.draw(card);
     video.start(current.replayHitAudio?.captureGain??clock.captureGain);
     video.draw(card);
     await video.ready;
    }
   }catch(e){
    if(game!==current)return;
    if(videoFormat)throw e;
    stopAutoVideo(current,e.message||'Could not start the video recording.');
   }
  };
  if(!online&&(videoFormat||autoVideo))await prepareVideo();
  if(game!==current)return;
  current.started=true;$('backToSongs').disabled=false;
  if(editorPreview){
   current.paused=true;
   clock.position=Math.max(0,Math.min(buffer.duration-0.01,chart.notes[0].t-.55));
   set('countdown','');paintHudEditStill(current);return;
  }
  const lead=videoIntroSeconds({replay:Boolean(replay),recording:Boolean(current.video),preferred:store.settings.countdown});
  if(online){
   const remaining=(online.deadline-performance.now())/1000;
   if(remaining<.25)throw Error('Missed the synced countdown. Create a new room to retry.');
   clock.start(-remaining);frame();if(autoVideo)void prepareVideo();return;
  }
  clock.start(-lead);
  if(!videoFormat&&settingsModal.open){pause(false,{showMenu:false});pauseSettingsGame=current;}
  else if(!videoFormat&&(document.hidden||!document.hasFocus()))pause(true);else frame();
 }catch(e){
  if(!game)backgroundArt?.revoke();
  console.error('PulseFour could not start the play session:',e);
  if(videoFormat){busy=false;videoFailure(e.message||'Could not start the video recording.',replay,videoFormat);return;}
  toast('Cannot start: '+e.message);
  if(game)exitGame();else{$('menu').hidden=false;$('game').hidden=true;document.querySelector('header').hidden=false;}
 }finally{busy=false;renderSelection();}
}
function applyGameDirection(value){
 const direction=normalizeScrollDirection(value),root=$('game');
 root.dataset.direction=direction;
 root.dataset.scrollAxis=direction==='left'||direction==='right'?'horizontal':'vertical';
}
function syncReplayScene(g){
 const live=$('game'),shell=g.recordingShell;
 if(!shell)return;
 shell.dataset.direction=live.dataset.direction;shell.dataset.scrollAxis=live.dataset.scrollAxis;shell.dataset.hallway=g.appearance.hallway;shell.dataset.highwaySkin=live.dataset.highwaySkin;
 shell.toggleAttribute('data-hide-uploaded-gameplay-background',Boolean(g.mobileRender&&g.stage.mobileReduced&&g.backgroundArt?.uploaded));
 for(const axis of ['x','y'])shell.style.setProperty('--hallway-shift-'+axis,live.style.getPropertyValue('--hallway-shift-'+axis));
 const stage=shell.querySelector('#stage');
 for(const key of ['left','top','width','height'])stage.style[key]=$('stage').style[key];
 applyHudLayout(shell,hallwayHud(g.appearance.layout),hallwayHud(g.appearance.visibility));
 g.refreshReplayDock?.();
}
function syncReplayFrame(g){
 const shell=g.recordingShell;
 if(!shell)return;
 for(const id of ['score','accuracy','maxCombo','elapsed','countdown','combo','judgment','holdStatus',...JUDGES.map(j=>'judge'+j)]){
  const element=shell.querySelector('#'+id),source=$(id);
  if(element.textContent!==source.textContent)element.textContent=source.textContent;
 }
 const source=$('judgment'),target=shell.querySelector('#judgment');
 target.style.cssText=source.style.cssText;
 shell.querySelector('#bar').style.width=$('bar').style.width;
 shell.querySelector('#replayLiveComboValue').textContent=g.engine.combo;
 renderInputs(g,shell.querySelector('#inputOverlay'));
 if(g.online){
  const live=$('opponentStage'),mirror=shell.querySelector('#opponentStage');
  for(const field of ['score','combo','accuracy']){
   const selector='[data-opponent-'+field+']';
   const source=live.querySelector(selector),target=mirror.querySelector(selector);
   if(target.textContent!==source.textContent)target.textContent=source.textContent;
  }
 }
}
function makeReplayShell(g){
 const live=$('game');
 applyHudLayout(live,{},{});
 const shell=live.cloneNode(true);
 shell.querySelector('#mobilePerfReadout')?.remove();
 shell.classList.add('replay-capture-mirror');
 shell.setAttribute('data-replay','');
 shell.setAttribute('data-aligned-dock','');
 shell.removeAttribute('data-dock-stacked');
 for(const name of ['role','aria-label','tabindex','title'])shell.querySelector('.game-time')?.removeAttribute(name);
 applyReplayPreset(shell,g.replayPreset);
 shell.setAttribute('aria-hidden','true');
 shell.inert=true;
 shell.querySelector('#videoExportBanner').hidden=true;
 shell.querySelector('#backToSongs').hidden=true;
 shell.querySelector('#pause').hidden=true;
 shell.querySelector('#replayLiveCombo').hidden=false;
 shell.querySelector('#inputOverlay').hidden=false;
 placeReplayInputs(shell,true);
 if(g.online)shell.setAttribute('data-duel-replay','');
 shell.querySelector('#gameMode').textContent='WuffBeat · PulseFour · '+(g.online?'MULTIPLAYER REPLAY':'REPLAY');
 document.body.append(shell);
 g.recordingShell=shell;
 g.refreshReplayDock=mountLiveDock(shell,shell.querySelector('#stage'));
}
function syncGameHud(g,{layout=g.appearance.layout,visibility:visible=g.appearance.visibility,playfieldPosition:point=g.appearance.playfieldPosition}={}){
 applyGameDirection(g.appearance.direction);
 playfieldPosition.set(point);
 g.stage.setDirection?.(normalizeScrollDirection(g.appearance.direction));
 const visibility=g.replay?hallwayHud(visible):{...visible};
 $('replayLiveCombo').hidden=!g.replay;
 $('inputOverlay').hidden=!g.replay&&!(visibility.inputOverlay??store.settings.inputOverlay);
 applyHudLayout($('game'),g.replay?hallwayHud(layout):layout,visibility);
 placeReplayInputs($('game'),Boolean(g.replay));
 refreshLiveDock();
 syncReplayScene(g);
}
function applyGameSkin(skin,hallway){const el=$('game');el.classList.toggle('themed',!skin.native);el.dataset.hud=skin.id;el.dataset.hallway=hallway;for(const role of ['combo','score']){const target=role==='combo'?$('combo'):$('score');target.style.setProperty('--skin-label',skin.native?'none':`url("${skinSpriteURL(skin,skin.hud[role])}")`);}$('judgment').style.removeProperty('--badge');}
function processEvents(g,t){const events=g.engine.events.splice(0), holdHead=g.holdHeadCue;
 g.holdHeadCue=false;
 const heads=g.queue?.takeHoldHeads()??(holdHead?[holdHead]:[]);
 if(g.replayHitAudio&&(g.replay||g.video))g.replayHitAudio.trigger(events,heads);
 if((holdHead||events.length)&&!g.replay&&!g.editorPreview){
  for(const {event,endpoint} of gameplaySoundCues(events,holdHead))void soundFx.play(event,store.settings.soundFx,{endpoint});
 }
 if(events.length){g.stage.onJudgments?.(events,t);const e=events.at(-1);g.lastEvent=t;g.liveJudgment=e.judge;set('judgment',e.judge.toUpperCase());if(!g.hudSkin.native)$('judgment').style.setProperty('--badge',`url("${skinSpriteURL(g.hudSkin,g.hudSkin.judgments[e.judge])}")`);$('judgment').style.color=({Marvelous:'#70efc9',Perfect:'#e7f2ff',Great:'#a0c9ff',Good:'#f8d78c',Bad:'#f7a878',Miss:'#fc758a'})[e.judge];set('combo',g.engine.combo>=2?g.engine.combo:'');}if(t-g.lastEvent>.65&&(!g.mobileRender||g.liveJudgment)){g.liveJudgment='';set('judgment','');$('judgment').style.removeProperty('--badge');if(!g.engine.combo)set('combo','');}}
function physicalKeys(g){
 return g.queue?.physicalPressed??new Set(g.inputs.flatMap(inputs=>[...inputs].filter(isBindableKey)));
}
function renderInputs(g,overlay=$('inputOverlay')){
 if(overlay.hidden)return;
 const active=physicalKeys(g);
 for(let i=0;i<4;i++){
  const lane=overlay.children[i],head=lane.children[0],alt=lane.children[1];
  const alternateHeld=alt&&active.has(alt.dataset.key);
  head.classList.toggle('is-held',active.has(head.dataset.key)||(g.pressed[i]&&!alternateHeld));
  if(alt)alt.classList.toggle('is-held',alternateHeld);
 }
}
function paintPerformanceReadout(g,element){
 const fps=(g.frameBudget??g.fpsMeter)?.fps??null;
 const profile=g.mobileRender?`${g.stage.mobileReduced?'Mobile Lite':'Mobile'} · ${g.stage.kind.includes('WebGL2')?'GPU':'Canvas'} · `:'';
 textIfChanged(element,profile+(fps===null?'Measuring FPS…':fps+' FPS')+(g.video?' · Recording':''));
}
function syncPerformanceReadout(g){
 const element=$('mobilePerfReadout');
 const show=!g.replay&&!g.videoFormat&&!g.editorPreview&&(store.settings.showFPS||g.perfOverride);
 element.hidden=!show;
 if(g.frameBudget)g.fpsMeter=null;
 else if(!show)g.fpsMeter=null;
 else g.fpsMeter??=mobileFrameBudget(true);
 if(show)paintPerformanceReadout(g,element);
}
function frame(){const g=game;if(!g||g.paused||g.ended)return;g.gamepad?.poll({receive:!document.hidden&&document.hasFocus()});const now=g.clock.now(),t=now+g.prefs.offset/1000;
const replayIntro=Boolean(g.replay&&now<0);
if(g.queue){if(!replayIntro)g.queue.advance(g.engine,t);}
else{
 const events=g.engine.events.length;g.engine.advance(t);
 if(g.engine.events.length>events)g.recorder.record('advance',t);
}
processEvents(g,t);
renderInputs(g);
const keys=g.controllerLabels??g.prefs.keys.map(keyName), active=g.engine.holds;
const holdHint=active.map((n,l)=>n?(n.regrip==null?'HOLD ':'RE-GRIP ')+(g.mobileRender&&!g.controllerLabels?l+1:keys[l]):'').filter(Boolean).join(' · ');
if($('holdStatus').textContent!==holdHint)set('holdStatus',holdHint);
if((g.frameBudget||g.fpsMeter)&&now>=0&&!document.hidden){
 const meter=g.frameBudget??g.fpsMeter;
 if(meter.sample(performance.now())&&g.frameBudget){
  g.stage.mobileReduced=true;$('game').setAttribute('data-mobile-lite','');
 }
 const readout=$('mobilePerfReadout');
 if(!readout.hidden)paintPerformanceReadout(g,readout);
}
g.stage.draw(g.engine.notes,replayIntro?0:t,g.prefs.speed,g.pressed,keys,active);
const lead=(g.replay||g.video)?now:t;const count=lead<0?String(Math.min(g.replay?REPLAY_COUNTDOWN:Infinity,Math.ceil(-lead))):'';
textIfChanged($('countdown'),count);
const refreshHud=!g.mobileRender||g.video||g.hudPaintAt==null||now-g.hudPaintAt>=.065;
if(refreshHud){
 g.hudPaintAt=now;
 textIfChanged($('score'),String(g.engine.score).padStart(7,'0'));
 textIfChanged($('accuracy'),g.engine.accuracy.toFixed(2)+'%');textIfChanged($('maxCombo'),String(g.engine.maxCombo));
 if(g.replay)textIfChanged($('replayLiveComboValue'),String(g.engine.combo));
 for(const j of JUDGES)textIfChanged($('judge'+j),String(g.engine.counts[j]));
 textIfChanged($('elapsed'),fmt(now));
 if(!g.mobileRender||g.video||g.progressPaintAt==null||now-g.progressPaintAt>=.04){
  g.progressPaintAt=now;$('bar').style.width=`${Math.max(0,Math.min(100,now/g.clock.buffer.duration*100))}%`;
 }
}
const stamp=performance.now();
g.opponentReplayStage?.draw(stamp,now);
if(g.online){
 g.online.stage?.draw(stamp,now);
 if(!g.online.progressBlocked&&stamp-g.online.lastReport>=125){
  g.online.lastReport=stamp;
  try{g.online.progress(opponentSnapshot(g.engine,t,g.pressed,g.online.pulses,g.online.index,g.replaySkinIds??{notes:g.skin.id,hud:g.hudSkin.id}));}
  catch{g.online.progressBlocked=true;}
  g.online.pulses=0;
 }
}
if(g.video){
 try{
  if(g.video.error)throw g.video.error;
  const take=recordingFrame(stamp,g.lastVideoFrame,now<0);
  if(take){
   g.lastVideoFrame=take;
   const duration=g.clock.buffer.duration;
   g.video.draw({score:g.engine.score,accuracy:g.engine.accuracy,maxCombo:g.engine.maxCombo,liveCombo:g.engine.combo,counts:g.engine.counts,pressed:g.pressed,physical:physicalKeys(g),time:now,duration,
    intro:now<0?{remaining:-now,total:g.videoLead}:null,direction:g.appearance.direction,judgment:g.liveJudgment});
   const pct=Math.max(0,Math.min(100,Math.floor(now/duration*100)));
   const label=`Recording ${g.video.extension.toUpperCase()} · ${now<0?'Intro':pct+'%'}`;
   if($('videoProgress').textContent!==label)set('videoProgress',label);
  }
 }catch(e){
  if(g.videoFormat){videoFailure(e.message,g.replay,g.videoFormat);return;}
  stopAutoVideo(g,e.message);
 }
}
if(g.clock.now()>=g.clock.buffer.duration+.20){if(g.editorPreview){setHudEditorTransport(false);return;}finish();return;}g.raf=requestAnimationFrame(frame);}
function hit(l,source){
 const g=game;if(!g||g.ended||g.replay||g.liveMenuOpen)return;
 if(activeController&&(isBindableKey(source)||typeof source==='number'))setActiveController(null);
 const lane=g.inputs[l],first=!lane.size;
 if(lane.has(source))return;
 lane.add(source);g.pressed[l]=true;
 if(g.paused)return;
 const t=g.clock.now()+g.prefs.offset/1000;
 if(isBindableKey(source))g.recorder.record('input',t,{key:source,down:true});
 if(first){
  if(g.online)g.online.pulses|=1<<l;
  g.recorder.record('hit',t,l);
  if(t>=-.16){
   const held=g.engine.holds[l];
   g.engine.hit(l,t);
   if(g.engine.holds[l]&&g.engine.holds[l]!==held)g.holdHeadCue=g.engine.holds[l].head[0];
  }
 }
}
function release(l,source){
 const g=game;if(!g||g.replay||!g.inputs[l].delete(source))return;
 if(!g.inputs[l].size)g.pressed[l]=false;
 if(g.paused||g.ended)return;
 const t=g.clock.now()+g.prefs.offset/1000;
 if(isBindableKey(source))g.recorder.record('input',t,{key:source,down:false});
 if(!g.inputs[l].size){g.recorder.record('release',t,l);g.engine.release(l,t);}
}
function showOnlineGameMenu(g){
 if(game!==g||!g.online||!g.started||g.ended)return;
 g.liveMenuOpen=true;
 modalOpen('<span class="eyebrow">MULTIPLAYER</span><h2>Match menu</h2><p>The match keeps playing while this menu is open.</p><p id="pauseSkinNotice" role="status" hidden></p><div class="modal-actions"><button type="button" class="primary" id="backToOnlineMatch">Back to match <span aria-hidden="true">→</span></button><button type="button" class="secondary" id="onlineMenuOptions">Settings</button></div>',{backToOnlineMatch:()=>closeOnlineGameMenu(g),onlineMenuOptions:()=>openSettings()});
 if(g.liveSkinNotice){const notice=$('pauseSkinNotice');notice.hidden=false;notice.textContent=g.liveSkinNotice;}
}
function closeOnlineGameMenu(g){
 if(game!==g||!g.liveMenuOpen||g.ended)return;
 g.liveMenuOpen=false;closeModal();
}
function showPauseMenu(g){
 modalOpen(`<span class="eyebrow">${g.replay?'REPLAY PAUSED':'SESSION PAUSED'}</span><h2>Take a moment.</h2>
  <p>${g.replay?'Replay resumes after a three-second countdown.':'The song and chart stay frozen until the countdown ends. Hold any active long-note keys to get ready.'}</p>
  ${g.videoNotice?'<p id="pauseVideoNotice" role="status"></p>':''}<p id="pauseSkinNotice" role="status" hidden></p><div class="modal-actions"><button class="primary" id="resume">RESUME <span>→</span></button><button class="secondary" id="pauseOptions">Settings</button><button class="secondary" id="retry">Restart track</button><button class="secondary" id="quit">${g.studioReturn?'Back to Studio':'Exit to menu'}</button></div>`,{resume,pauseOptions:()=>openPauseSettings(g),retry:restart,quit:leavePlaySession});
 if(g.videoNotice)set('pauseVideoNotice',g.videoNotice);
 $('pauseSkinNotice').hidden=!g.liveSkinNotice;set('pauseSkinNotice',g.liveSkinNotice??'');
}
function clearResumeCountdown(g){
 if(g.resumeRaf)cancelAnimationFrame(g.resumeRaf);
 g.resumeRaf=0;g.resumeDeadline=null;
 $('countdown').classList.remove('resume-countdown');set('countdown','');
}
function pause(lostFocus=false,{showMenu=true}={}){
 if(game?.online){
  if(lostFocus===true)stopAutoVideo(game,'Recording stopped because the game tab lost focus. Your match will continue.');
  else if(game.liveMenuOpen)closeOnlineGameMenu(game);
  else showOnlineGameMenu(game);
  return;
 }
 const g=game;if(!g||g.ended)return;
 if(g.videoFormat){if(lostFocus===true)cancelVideo('Recording cancelled because the tab lost focus. Stay on this tab while exporting.');return;}
 if(lostFocus===true&&g.autoVideo&&!g.videoNotice)stopAutoVideo(g,'Recording stopped because the game tab lost focus. Your run can still be exported from History.');
 if(!g.started)return;
 if(lostFocus===true&&!g.replay){for(const inputs of g.inputs)inputs.clear();g.pressed.fill(false);}
 if(g.resumeDeadline!=null){
  clearResumeCountdown(g);showPauseMenu(g);return;
 }
 if(g.paused){if(lostFocus===true&&g.videoNotice&&!pauseSettingsGame)showPauseMenu(g);return;}
 g.paused=true;g.clock.pause();soundFx.stop('game');g.replayHitAudio?.pause();
 try{g.video?.pause();}catch(e){stopAutoVideo(g,e.message);}
 g.recorder?.record('pause',g.clock.position+g.prefs.offset/1000,{pressed:g.pressed,physical:[...physicalKeys(g)]});
 cancelAnimationFrame(g.raf);if(showMenu)showPauseMenu(g);
}
function resume(){
 const g=game;if(!g||!g.paused||g.ended||g.resumeDeadline!=null)return;
 closeModal();g.resumeDeadline=performance.now()+3000;
 $('countdown').classList.add('resume-countdown');
 const tick=now=>{
  if(game!==g||!g.paused||g.resumeDeadline==null)return;
  g.gamepad?.poll({receive:!document.hidden&&document.hasFocus()});
  const left=g.resumeDeadline-now;
  const t=g.clock.position+g.prefs.offset/1000,keys=g.controllerLabels??g.prefs.keys.map(keyName);
  if(left>0){
   const count=Math.ceil(left/1000);
   if($('countdown').textContent!==String(count))set('countdown',count);
   renderInputs(g);
   g.stage.draw(g.engine.notes,t,g.prefs.speed,g.pressed,keys,g.engine.holds);
   g.resumeRaf=requestAnimationFrame(tick);return;
  }
  clearResumeCountdown(g);
  g.paused=false;
  if(!g.replay){g.recorder.record('resume',t,{pressed:g.pressed,physical:[...physicalKeys(g)]});g.engine.resume(t,g.pressed);}
  try{g.video?.resume();}catch(e){stopAutoVideo(g,e.message);}
  g.clock.start(g.clock.position);frame();
 };
 tick(performance.now());
}
function restart(){if(!game||game.online)return;const g=game;exitGame();if(g.studioReturn){void start({track:g.track,difficulty:g.diff,studioReturn:g.studioReturn});return;}if(g.replay){watchReplay(g.replay);return;}selected=g.track;diff=g.diff;void start();}
function exitGame(){soundFx.stop('game');pauseSettingsGame=null;if(settingsModal.open)closeSettings();if(game){game.online?.stage?.close();game.opponentReplayStage?.close();clearTimeout(game.online?.replayTimeout);game.refreshReplayDock?.destroy();game.recordingShell?.remove();game.video?.cancel();game.replayHitAudio?.close();cancelAnimationFrame(game.raf);if(game.resumeDeadline!=null)clearResumeCountdown(game);game.clock.dispose();game.stage.dispose();game.backgroundArt?.revoke();game=null;}setGameplayBackground(null);closeModal();$('game').hidden=true;$('game').removeAttribute('data-replay');$('game').removeAttribute('data-mobile-render');$('game').removeAttribute('data-gamepad-active');$('game').removeAttribute('data-mobile-lite');$('game').removeAttribute('data-online');$('game').removeAttribute('data-duel-replay');placeReplayInputs($('game'),false);$('menu').hidden=false;$('videoExportBanner').hidden=true;$('pause').hidden=false;$('pause').disabled=false;document.querySelector('header').hidden=false;if(tab==='scores')renderScores();else renderMenu();}
async function saveCompletedDuel(g){
 const online=g.online;
 if(!g.ended||!online.result||!online.peerReplay||!online.getOpponent()||online.saving||online.run)return;
 clearTimeout(online.replayTimeout);
 const events=online.events,opponent=online.peerReplay;
 if(!events||!verifyOpponentReplay(online.opponentChart,opponent,online.getOpponent(),online.opponentModifier)){
  if(game===g)set('duelReplayStatus','A complete two-player recording was not available.');
  return;
 }
 online.saving=true;
 if(pendingPartyRun===g)pendingPartyRun=null;
 const fingerprint=chartFingerprint(g.chart),date=new Date().toISOString();
 const entry={audio:g.track.duelAudio,chart:g.chart,events,opponent:{...opponent,
  ...(online.opponentChart!==g.chart?{chart:online.opponentChart}:{}),difficulty:online.opponentDifficulty,modifier:online.opponentModifier}};
 let nextStage=null;
 if(online.kind==='coop'&&partyCoopCleared(online.result,online.getOpponent())){
  const match=g.track.partyCampaign,slot=activeCampaignSave(store);
  if(match&&slot?.id===match.saveId){
   commitCampaignRun(slot,match.id,g.diff,g.chart,online.campaignResult);
   recordCampaignScore(slot,match.id,g.diff,{...online.campaignResult,date,mode:'campaign'});
   updateCampaignRewards(store,tracks);save();
   nextStage=campaignNextStage(g);
   if(game===g)set('partyCampaignReport','Campaign progress saved for your profile.');
  }
 }
 const saved=saveRun({trackId:g.track.id,title:g.track.title,difficulty:g.diff,difficultyLabel:difficultyName(g.track,g.diff),mode:'multiplayer',date,
  nickname:g.nickname,...online.result,rawScore:online.result.score,score:modifierAdjustedScore(online.result.score,g.modifier),chartVersion:g.chart.version??'',fingerprint,settings:g.prefs,appearance:replaySkinSnapshot(g.appearance,g.replaySkinIds),useRecordedAdvance:true});
 online.run=saved.run;
 sessionDuel={id:saved.run.id,entry};
 let durable=false;
 try{await saveDuelReplay(saved.run.id,entry);durable=saved.stored;await refreshDuelReplays();}catch{}
 if(online.videoCapture){
  if(game===g)$('resultVideoStatus').dataset.runId=saved.run.id;
  void finishAutoVideo(g,saved.run,online.videoCapture);
  online.videoCapture=null;
 }
 if(game!==g)return;
 multiplayerRoom?.finishRound(online.roundId,{nextStage});
 set('duelReplayStatus',durable?'Two-player replay saved in History.':'Replay available for this session. Browser storage could not keep a copy.');
 $('watchDuelReplay').hidden=false;$('exportDuelReplay').hidden=false;
}
function finish(){const g=game;if(!g||g.ended)return;g.ended=true;g.clock.pause();g.queue?.advance(g.engine,Infinity);const r=g.engine.result(),cleared=r.accuracy>=75;
if(g.videoFormat&&g.video){void finishVideo(g);return;}
let completedReplay=null,completedRun=null;
if(g.online){
 g.liveMenuOpen=false;
 if(settingsModal.open&&pauseSettingsGame===g)closeSettings();
 g.online.result={score:r.score,accuracy:r.accuracy,maxCombo:r.maxCombo};
 g.online.campaignResult=r;pendingPartyRun=g;
 const coop=g.online.kind==='coop';
 g.online.events=g.recorder.snapshot();
 if(g.video){g.online.videoCapture=g.video.finish();g.video=null;}
 const proposeName=playerName(g.nickname).toLowerCase()===DEFAULT_PLAYER_NAME.toLowerCase();
 modalOpen(`<span class="eyebrow">${coop?'CAMPAIGN CO-OP':'MULTIPLAYER · 1V1'}</span><h2 id="onlineOpponentScore" role="status">Waiting for the other player to finish…</h2><table class="room-results"><caption class="sr-only">Match comparison</caption><thead><tr><th scope="col">Result</th><th scope="col">You</th><th scope="col">Opponent</th></tr></thead><tbody><tr><th scope="row">Difficulty</th><td id="onlineMineDifficulty"></td><td id="onlineOpponentDifficulty">—</td></tr><tr><th scope="row">Modifier</th><td id="onlineMineModifier"></td><td id="onlineOpponentModifier">—</td></tr><tr ${coop?'hidden':''}><th scope="row">Match points</th><td id="onlineMatchPointsMine"></td><td id="onlineMatchPointsOther">—</td></tr><tr><th scope="row">Raw score</th><td id="onlineScoreMine"></td><td id="onlineScoreOther">—</td></tr><tr><th scope="row">After modifier</th><td id="onlineAdjustedMine"></td><td id="onlineAdjustedOther">—</td></tr><tr><th scope="row">Accuracy</th><td id="onlineAccuracyMine"></td><td id="onlineAccuracyOther">—</td></tr><tr><th scope="row">Max combo</th><td id="onlineComboMine"></td><td id="onlineComboOther">—</td></tr></tbody></table><p id="partyCampaignReport" ${coop?'':'hidden'}></p><p id="duelReplayStatus" role="status">Saving both players’ runs…</p>${g.autoVideo?'<p id="resultVideoStatus" role="status"></p><button id="downloadRunVideo" class="secondary" type="button" hidden>Download video</button>':''}${proposeName?`<form id="resultNicknameForm" class="multiplayer-nickname"><label for="resultNickname">Pick a nickname for your next match</label><div><input id="resultNickname" name="nickname" type="text" maxlength="${MAX_NICKNAME_LENGTH}" placeholder="Your nickname" autocomplete="nickname"><button type="submit" class="secondary">Save nickname</button></div><small id="resultNicknameStatus" role="status"></small></form>`:''}<div class="modal-actions"><button id="back" class="primary">Back to room</button><button id="nextPartySong" type="button" class="primary" hidden>Next song</button><button id="watchDuelReplay" class="secondary" hidden>Watch replay</button><button id="exportDuelReplay" class="secondary" hidden>Export video</button></div><p id="nextPartySongStatus" role="status"></p>`,{
  back:leavePlaySession,nextPartySong:()=>multiplayerRoom?.nextSong(g.online.roundId),watchDuelReplay:()=>{exitGame();watchReplay(g.online.run);},
  exportDuelReplay:()=>{exitGame();offerVideoExport(g.online.run);}
 });
 if(g.autoVideo)set('resultVideoStatus',g.online.videoCapture?'Finishing your video…':g.videoNotice);
 if(proposeName)$('resultNicknameForm').onsubmit=event=>{
  event.preventDefault();
  if(savePartyNickname($('resultNickname').value,'resultNicknameStatus')){
   $('resultNickname').disabled=true;event.currentTarget.querySelector('button').disabled=true;
  }
 };
 set('onlineMineDifficulty',difficultyName(g.track,g.diff));set('onlineMatchPointsMine',versusPoints(r.score,g.diff,g.modifier).toLocaleString());
 set('onlineMineModifier',modifierLabel(g.modifier));set('onlineAdjustedMine',modifierAdjustedScore(r.score,g.modifier).toLocaleString());
 set('onlineScoreMine',r.score.toLocaleString());set('onlineAccuracyMine',r.accuracy.toFixed(2)+'%');set('onlineComboMine',r.maxCombo.toLocaleString());
 showOnlineOpponent(g.online.getOpponent());
 if(g.online.disconnected){
  if(!g.online.getOpponent())set('onlineOpponentScore','Opponent disconnected');
  set('duelReplayStatus','A two-player replay is unavailable because the opponent disconnected.');
 }else{
  g.online.replayTimeout=setTimeout(()=>{
   if(game===g&&!g.online.run&&!g.online.saving){
    set('duelReplayStatus','No two-player replay received yet. Both players need the latest version.');
    if(g.online.videoCapture)set('resultVideoStatus','Waiting for the other player’s run before saving your video.');
   }
  },18000);
  try{
   void Promise.resolve(g.online.report(g.online.result,{events:g.online.events,nickname:g.nickname,
    offset:g.prefs.offset,speed:g.prefs.speed,direction:g.appearance.direction,appearance:g.replaySkinIds??{notes:g.skin.id,hud:g.hudSkin.id}
   })).catch(()=>{});
  }catch{}
 }
 void saveCompletedDuel(g);return;
}
if(!g.replay&&!g.studioReturn){
 const date=new Date().toISOString();
 const entry={trackId:g.track.id,title:g.track.title,titleStyle:1,difficulty:g.diff,...(importedMaps(g.track)?{difficultyLabel:difficultyName(g.track,g.diff)}:{}),mode:g.mode,date,nickname:g.nickname,
  score:modifierAdjustedScore(r.score,g.modifier),rawScore:r.score,accuracy:r.accuracy,maxCombo:r.maxCombo,chartVersion:g.chart.version??'',fingerprint:chartFingerprint(g.chart),
  settings:g.prefs,appearance:replaySkinSnapshot(g.appearance,g.replaySkinIds),events:g.recorder.snapshot(),useRecordedAdvance:true};
 const saved=saveRun(entry);completedRun=saved.run;
 if(Array.isArray(entry.events))completedReplay={...entry,id:saved.run?.id};
 const score={...r,score:modifierAdjustedScore(r.score,g.modifier),rawScore:r.score,date,historyId:saved.run?.id,mode:g.mode};
 if(g.campaignSave)recordCampaignScore(g.campaignSave,g.track.id,g.diff,score);else record(g.track.id,g.diff,score);
}
let campaignMessage='';
if(g.campaignSave){
 const stages=chapterTracks(tracks,g.track.chapter??CLASSIC_CHAPTER);
 const availableBefore=new Set(stages.filter(track=>campaignUnlocked(track,g.campaignSave.cleared)).map(track=>track.id));
 const chapters=publishedChapters(tracks);
 const lockedChapters=chapters.filter(chapter=>!chapterUnlocked(chapter.id,chapters,g.campaignSave.cleared));
 const outcome=commitCampaignRun(g.campaignSave,g.track.id,g.diff,g.chart,r);
 const rewards=updateCampaignRewards(store,tracks).unlocked;save();
 const newChapters=lockedChapters.filter(chapter=>chapterUnlocked(chapter.id,chapters,g.campaignSave.cleared));
 const routes=stages.filter(track=>!availableBefore.has(track.id)&&campaignUnlocked(track,g.campaignSave.cleared));
 const labels=campaignGoals(g.chart).filter(goal=>outcome.newMedals.includes(goal.id)).map(g=>g.title);
 campaignMessage=[newChapters.length?`New chapters unlocked: ${newChapters.map(chapter=>chapter.title).join(', ')}`:'',routes.length?`New stages unlocked: ${routes.length}`:'',labels.length?`New medals: ${labels.join(', ')}`:'',rewards.length?`Skin rewards unlocked: ${rewards.map(reward=>reward.name).join(', ')}. Equip them in Options → Skins.`:''].filter(Boolean).join(' · ');
}const grade=r.accuracy>=98?'S':r.accuracy>=92?'A':r.accuracy>=85?'B':cleared?'C':'D';modalOpen(`<span class="eyebrow">${g.studioReturn?'STUDIO TEST FINISHED':g.replay?'REPLAY FINISHED':g.mode==='campaign'&&cleared?'TRACK CLEARED':'RUN COMPLETE'}</span><h2>${grade} RANK</h2><div class="resultbig">${modifierAdjustedScore(r.score,g.modifier).toLocaleString()}</div>${g.modifier!=='standard'?`<p>Raw score: ${r.score.toLocaleString()} · ${modifierLabel(g.modifier)}</p>`:''}<div class="resultsgrid"><div><small>Accuracy</small><b>${r.accuracy.toFixed(2)}%</b></div><div><small>Max combo</small><b>${r.maxCombo}</b></div><div><small>Misses</small><b>${r.counts.Miss}</b></div><div><small>Mean timing</small><b>${r.meanOffset.toFixed(1)} ms</b></div></div><p>${JUDGES.map(j=>`${j}: ${r.counts[j]}`).join(' · ')}</p><div class="modal-actions"><button id="back" class="primary">${g.studioReturn?'BACK TO STUDIO':'BACK TO MENU'} <span>→</span></button><button id="again" class="secondary">${g.replay?'Replay again':'Play again'}</button>${completedReplay?'<button id="watchRun" class="secondary">Watch replay</button><button id="exportRunVideo" class="secondary">Export video</button>':''}</div><p id="campaignResult"></p>${g.online?'<p id="onlineOpponentScore" role="status">Waiting for the other player to finish…</p>':''}${g.autoVideo?'<p id="resultVideoStatus" role="status"></p><button id="downloadRunVideo" class="secondary" type="button" hidden>Download video</button>':''}`,
{back:leavePlaySession,again:restart,...(completedReplay?{watchRun:()=>{exitGame();watchReplay(completedReplay);},exportRunVideo:()=>{exitGame();offerVideoExport(completedReplay);}}:{})});set('campaignResult',campaignMessage);
 if(g.autoVideo){
  const status=$('resultVideoStatus');
  status.dataset.runId=completedRun?.id??'';
  status.textContent=g.video?'Finishing your video…':g.videoNotice;
  if(g.video&&completedRun)void finishAutoVideo(g,completedRun);
 }
}
function stopAutoVideo(g,reason){
 if(!g.autoVideo||g.ended||g.videoNotice)return;
 g.refreshReplayDock?.destroy();g.refreshReplayDock=null;g.recordingShell?.remove();g.recordingShell=null;g.video?.cancel();g.video=null;g.replayHitAudio?.close();g.replayHitAudio=null;g.videoNotice=reason||'The video recording stopped.';
 $('videoExportBanner').hidden=true;
 toast(g.videoNotice);
}
function showResultVideo(run,message,ready=false){
 const status=$('resultVideoStatus');
 if(!status||status.dataset.runId!==run.id)return;
 status.textContent=message;
 if(ready){const download=$('downloadRunVideo');download.hidden=false;download.onclick=()=>void downloadRunVideo(run);}
}
async function finishAutoVideo(g,run,captured){
 const recorder=g.video;g.video=null;
 let video;
 try{
  const capture=await (captured??recorder.finish());
  const suffix=run.date.replace(/[:.]/g,'-');
  video=await indexVideo({...capture,filename:capture.filename.replace(/\.[^.]+$/, ` - ${suffix}.${capture.extension}`),title:run.title,date:run.date});
  video.finishedAt=new Date().toISOString();
 }catch(e){
  showResultVideo(run,e.message||'Could not finish the video. You can export the replay instead.');
  toast('Video not saved. You can export your replay instead.');
  return;
 }
 pendingRunVideos.set(run.id,video);
 setLastVideo(video,null,'auto');
 showResultVideo(run,'Video ready. Keeping a copy in this browser…',true);
 try{
  await saveRunVideo(run.id,video);
  savedRunVideos.add(run.id);
  updateLastVideoStorage(video,true);
  showResultVideo(run,'Video ready to download. You can also find it in History.',true);
 }catch{
  sessionRunVideo={id:run.id,video};
  updateLastVideoStorage(video,false);
  showResultVideo(run,'Browser storage is unavailable or full. Download the video before closing this page.',true);
  toast('Download this video before closing. Browser storage could not keep a copy.');
 }finally{
  pendingRunVideos.delete(run.id);
  if(tab==='scores'&&!game)renderScores();
  void refreshRunVideos();
 }
}
function cancelVideo(reason='Video recording cancelled.'){
 const g=game;if(!g?.videoFormat)return;
 busy=false;videoFailure(reason,g.replay,g.videoFormat);
}
$('videoMonitorMute').onclick=()=>{
 const g=game;if(!g?.videoFormat||g.ended)return;
 const button=$('videoMonitorMute'),muted=button.getAttribute('aria-pressed')!=='true';
 g.clock.setMonitorMuted(muted);button.setAttribute('aria-pressed',String(muted));
};
$('cancelReplayVideo').onclick=()=>game?.videoFormat?cancelVideo():game&&stopAutoVideo(game,'Recording stopped. Your run will continue.');
async function finishVideo(g){
 const recorder=g.video;
 $('videoMonitorMute').disabled=true;
 set('videoProgress','Finishing the local video…');
 try{
  const capture=await recorder.finish();
  if(game!==g)return;
  set('videoProgress','Preparing the video for seeking…');
  const video=await indexVideo({...capture,title:g.track.title,date:new Date().toISOString()});
  if(game!==g)return;
  g.video=null;videoIssue=null;
  video.finishedAt=new Date().toISOString();
  setLastVideo(video,null,'replay');
  toExportHistory();
  $('videoExports').scrollIntoView({block:'nearest'});
  $('videoDownload').focus({preventScroll:true});
  try{await saveLastVideo(video);updateLastVideoStorage(video,true);}
  catch{updateLastVideoStorage(video,false);}
  renderVideoExports();
 }catch(e){if(game===g)videoFailure(e.message||'Could not finish the video.',g.replay,g.videoFormat);}
}
function removableLocalSong(track){
 return Boolean(track&&!track.official&&custom.includes(track)&&(track.persisted||track.imported));
}
function confirmSongRemoval(songs,{studio=false}={}){
 if(busy||game||!Array.isArray(songs))return;
 const eligible=[...new Set(songs.filter(removableLocalSong))];
 if(!eligible.length)return;
 songPreview.pause();
 const count=eligible.length;
 let removedSongs=false;
 modalOpen(`<span class="eyebrow">LOCAL LIBRARY</span><h2 id="songRemovalTitle">Remove ${count===1?'this import':count+' imports'}?</h2>
   <p>The local copies and their charts will be removed. Your original files, settings and past results stay.</p>
   <ul id="importRemovalList"></ul><div class="modal-actions"><button class="primary" id="confirmRemove">Remove ${count===1?'1 song':count+' songs'}</button><button class="secondary" id="cancelRemove">Cancel</button></div>`,{
  confirmRemove:async()=>{
   if(busy||!eligible.every(removableLocalSong))return;
   busy=true;$('confirmRemove').disabled=$('cancelRemove').disabled=dismissButton.disabled=true;
   try{
    await removeSongs(eligible.filter(t=>t.persisted).map(t=>t.id));
    const removed=new Set(eligible.map(t=>t.id));eligible.forEach(dropArtwork);songPreview.remove(removed);
    custom=custom.filter(t=>!removed.has(t.id));
    if(decodedTrack&&removed.has(decodedTrack.id)){decodedTrack=null;decodedPromise=null;}
    if(selected&&removed.has(selected.id)){
     songPreview.release();selected=custom[0]??tracks[0];
    }
    removedSongs=true;
    closeModal();message(`${count} ${count===1?'song':'songs'} removed from your local library.`);
    if(studio)toast('Song removed from your local library.');
   }catch{
    toast('Could not remove the selected songs from local storage.');
    if($('confirmRemove'))$('confirmRemove').disabled=$('cancelRemove').disabled=dismissButton.disabled=false;
   }finally{
    busy=false;
    if(studio&&tab==='studio'){
     if(removedSongs){studioLibrary.render([...tracks,...custom]);renderSelection();studioLibrary.focusSearch();}
    }else renderMenu();
   }
  },cancelRemove:closeModal});
 if(studio&&count===1){set('songRemovalTitle',`Remove “${eligible[0].title}”?`);$('importRemovalList').hidden=true;}
 $('cancelRemove').focus({preventScroll:true});
 const list=$('importRemovalList');
 for(const t of eligible.slice(0,8)){const li=document.createElement('li');li.textContent=t.title;list.append(li);}
 if(count>8){const li=document.createElement('li');li.textContent=`And ${count-8} more`;list.append(li);}
}
$('removeSong').onclick=()=>confirmSongRemoval(selected?[selected]:[]);
$('changeCover').onclick=()=>{if(!busy)$('coverFile').click();};
$('coverFile').onchange=e=>{
 const file=e.target.files[0];e.target.value='';if(file)void changeLocalCover(file);
};
$('resetCover').onclick=()=>void changeLocalCover(null);
async function changeLocalCover(file){
 const track=selected;
 if(busy||game||!track||(!track.persisted&&!track.imported))return;
 busy=true;renderSelection();
 try{
  const artworkOverride=file?await normalizeTrackArtwork(file):null;
  if(track.persisted)await saveSongArtwork(track.id,{artworkOverride});
  track.artworkOverride=artworkOverride;
  message(file?'Cover saved locally. The audio file was not changed.':'Restored the original or default cover.');
 }catch(e){toast(e.message||'Could not save this cover.');}
 finally{busy=false;renderMenu();}
}
async function scanExistingCovers(items){
 let cursor=0;
 const scan=async()=>{
  while(cursor<items.length){
   const t=items[cursor++];if(t.artScanned)continue;
   try{
    const file=await readSong(t.id),embeddedArtwork=file?await extractTrackArtwork(file):null;
    if(!custom.includes(t))continue;
    await saveSongArtwork(t.id,{embeddedArtwork,artScanned:true});
    Object.assign(t,{embeddedArtwork,artScanned:true});
   }catch{}
  }
 };
 await Promise.all([scan(),scan()]);
 if(tab==='free'&&!game&&!busy)renderMenu();
}
function canExportMap(track){
 return Boolean(track&&!track.official&&(track.audio||track.imported||track.persisted)&&DIFF.some(level=>track.charts[level]?.notes?.length));
}
async function mapArchive(track,format){
 const audio=await studioSourceFile(track);
 if(format==='pfmap')return createNativeMapPack({title:track.title,artist:track.subtitle,audio,
  artwork:track.artworkOverride??track.sourceArtwork??track.embeddedArtwork,
  charts:track.charts,difficulties:track.chartNames??track.osuDifficulties});
 let bytes=new Uint8Array(await audio.arrayBuffer()),type=detectOsuAudioType(bytes);
 if(!type){bytes=await encodeVorbis(await decode(track));type='ogg';}
 return createOsuArchive({charts:track.charts,audio:bytes,type,title:track.title,artist:track.subtitle});
}
function openBulkMapExport(){
 if(busy||game||tab!=='free')return;
 const tracks=custom.filter(canExportMap),picks=[];
 if(!tracks.length){toast('There are no local maps to export.');return;}
 songPreview.pause();
 modalOpen('<section class="library-modal"><span class="eyebrow">FREE PLAY · LOCAL LIBRARY</span><h2>Export maps</h2><p>Select up to 20 songs. Their playable difficulties and audio will be saved in one ZIP. Share only content you may distribute.</p><label>Map format <select id="bulkMapType"><option value="pfmap">Shareable map (.pfmap)</option><option value="osz">osu!mania map (.osz)</option></select></label><div class="bulk-map-list" id="bulkMapChoices"></div><div class="bulk-map-controls"><button type="button" class="secondary" id="selectBulkMaps">Select first 20</button><button type="button" class="secondary" id="clearBulkMaps">Clear</button><span id="bulkMapSelected" role="status"></span></div><div class="modal-actions"><button type="button" class="primary" id="confirmBulkMaps">Download ZIP</button><button type="button" class="secondary" id="cancelBulkMaps">Cancel</button></div></section>',{
  selectBulkMaps:()=>{picks.forEach((input,i)=>{input.checked=i<20;});sync();},
  clearBulkMaps:()=>{picks.forEach(input=>{input.checked=false;});sync();},
  confirmBulkMaps:()=>runBulkMapExport(tracks.filter((_,i)=>picks[i].checked),$('bulkMapType').value),cancelBulkMaps:closeModal
 });
 for(const t of tracks){
  const row=document.createElement('label'),check=document.createElement('input'),name=document.createElement('span');
  check.type='checkbox';check.addEventListener('change',sync);name.textContent=t.title;row.append(check,name);picks.push(check);$('bulkMapChoices').append(row);
 }
 const first=tracks.indexOf(selected);if(first>=0)picks[first].checked=true;
 function sync(){
  const n=picks.filter(input=>input.checked).length;
  $('confirmBulkMaps').disabled=!n||n>20;
  set('bulkMapSelected',n>20?`${n} selected · limit 20`:`${n} selected`);
 }
 sync();
}
async function runBulkMapExport(tracks,format){
 if(busy||game||!tracks.length||tracks.length>20)return;
 busy=true;renderSelection();
 modalOpen('<section class="library-modal"><span class="eyebrow">FREE PLAY · EXPORT</span><h2>Preparing map packs</h2><p id="packExportStatus" role="status"></p><progress id="packExportProgress" aria-label="Packs prepared" value="0"></progress></section>',{});
 const bar=$('packExportProgress');bar.max=tracks.length;dismissButton.disabled=true;
 const packs=[],failures=[];
 let size=0;
 try{
  for(const [index,track] of tracks.entries()){
   set('packExportStatus',`${index+1} / ${tracks.length} · ${track.title}`);
   try{
    const pack=await mapArchive(track,format),bytes=pack.blob?.size??pack.bytes?.byteLength;
    if(size+bytes+4096+512*packs.length>MAX_BULK_MAP_BYTES)throw Error('ZIP size limit reached. Try a smaller batch.');
    size+=bytes;packs.push(pack);
   }catch(e){failures.push(`${track.title}: ${e.message||'Could not export this map.'}`);}
   bar.value=index+1;
  }
  if(packs.length){
   const archive=await exportBulkMaps(packs,{filename:format==='osz'?'PulseFour osu!mania maps.zip':'PulseFour shareable maps.zip'});
   downloadLocalFile(archive);
  }
  modalOpen('<section class="library-modal"><span class="eyebrow">FREE PLAY · EXPORT</span><h2>Map export complete</h2><p id="packExportResult" role="status"></p><ul id="packExportFailures" class="batch-import-errors"></ul><div class="modal-actions"><button class="primary" id="donePackExport" type="button">Done</button></div></section>',{donePackExport:closeModal});
  set('packExportResult',packs.length?`Downloaded ${packs.length} of ${tracks.length} selected packs in one ZIP.`:'No packs could be exported.');
  for(const error of failures){const li=document.createElement('li');li.textContent=error;$('packExportFailures').append(li);}
 }catch(e){closeModal();toast(e.message||'Could not build the ZIP.');}
 finally{busy=false;renderMenu();}
}
$('bulkExportMapsButton').onclick=openBulkMapExport;
$('exportNative').onclick=async()=>{
 const track=selected;
 if(!track||track.official||busy||game)return;
 songPreview.pause();busy=true;renderSelection();
 message('Preparing your shareable map pack…');
 try{
  const audio=await studioSourceFile(track);
  const pack=await createNativeMapPack({title:track.title,artist:track.subtitle,audio,
   artwork:track.artworkOverride??track.sourceArtwork??track.embeddedArtwork,
   charts:track.charts,difficulties:track.chartNames??track.osuDifficulties});
  downloadLocalFile(pack);
  message(`Exported ${pack.count} ${pack.count===1?'chart':'charts'} with audio. Import the .pfmap in Free Play.`);
  toast('Shareable map downloaded.');
 }catch(e){message('Could not export the map.');toast(e.message||'The map could not be packaged.');}
 finally{busy=false;renderSelection();}
};
$('exportOsu').onclick=async()=>{
 const track=selected;
 if(busy||game||!track||(track.official||(!track.persisted&&!track.imported)))return;
 busy=true;renderSelection();
 message('Preparing your local osu!mania beatmap pack…');
 try{
  const file=track.persisted?await readSong(track.id):track.sourceFile;
  if(!file&&!track.buffer)throw Error('Local audio is missing. Import it again.');
  let bytes=file?new Uint8Array(await file.arrayBuffer()):null;
  let type=bytes?detectOsuAudioType(bytes):null;
  if(!type){
   message('Converting audio locally to Ogg Vorbis…');
   bytes=await encodeVorbis(await decode(track));type='ogg';
  }
  const title=track.title;
  const pack=createOsuArchive({charts:track.charts,audio:bytes,type,title});
  const url=URL.createObjectURL(new Blob([pack.bytes],{type:'application/x-osu-beatmap-archive'}));
  const link=document.createElement('a');link.href=url;link.download=pack.filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  message(`Exported ${pack.count} 4K ${pack.count===1?'chart':'charts'} with audio. Open the .osz in osu!.`);
 }catch(e){message('osu!mania export failed.');toast(e.message||String(e));}
 finally{busy=false;renderSelection();}
};
for(const img of document.querySelectorAll('#nav img,.brand-wordmark')){
 const useImage=()=>{img.hidden=img.naturalWidth===0;};
 img.addEventListener('load',useImage);
 img.addEventListener('error',useImage);
 if(img.complete)useImage();
}
$('nav').onclick=e=>{const target=e.target.closest?.('button[data-tab]')?.dataset.tab;if(target==='campaign')requestCampaign();else if(target)tabTo(target,{restoreFree:target==='free'});};$('home').onclick=e=>{e.preventDefault();tabTo('home');};$('settings').onclick=()=>openSettings();$('play').onclick=playWithParty;$('generateCurrent').onclick=offerGeneratePreview;
$('import').onclick=()=>openSongImport();
$('landingNickname').maxLength=MAX_NICKNAME_LENGTH;
$('landingNickname').oninput=()=>set('landingNameStatus','');
$('landingNickname').onchange=()=>saveLandingProfile({feedback:true});
$('landingProfile').onsubmit=e=>{e.preventDefault();saveLandingProfile({feedback:true,force:true});};
$('landingCampaign').onclick=requestCampaign;
$('campaignSavesButton').onclick=openCampaignSaves;
for(const [id,mode] of Object.entries(GAME_MODES))$('libraryGameMode').add(new Option(mode.label,id));
$('libraryGameMode').value=activeGameMode;
$('libraryGameMode').onchange=e=>setGameMode(e.target.value);
$('landingFree').onclick=openPlayModes;
if(multiplayerDraft){
 document.body.dataset.multiplayerDraft='';
 $('landingMultiplayer').hidden=false;
 document.querySelector('#nav [data-tab="multiplayer"]').hidden=false;
 $('landingMultiplayer').onclick=()=>tabTo('multiplayer');
 $('landingFree').querySelector('small').textContent='Play solo and open your song library.';
}
$('landingHistory').onclick=()=>tabTo('scores');
$('replayPresetButton').onclick=openReplayPreset;
$('landingGenerate').onclick=()=>openSongImport();
mountBridgeDownloads();
mountMobileAppOffer($('mobileAppOffer'));
mountBridgeHome($('landingBridge'),{onMobileImport:()=>openSongImport()});
$('landingStudio').onclick=()=>tabTo('studio');
$('studioLaunchMapMenu').onclick=event=>{
 const action=event.target.closest('button[data-map-action]')?.dataset.mapAction;
 if(action)openSongImport(action==='import'?'import':'generate',action==='create'?'manual':'auto');
};
modal.addEventListener('close',()=>{if(tab==='studio'&&!modal.open&&!game)showStudioDrafts($('studioDrafts'));});
$('landingOptions').onclick=()=>openSettings();
$('landingCalibration').onclick=()=>{
 if(busy||game)return;
 openSettings({section:SETTINGS_SECTION.TIMING});
 const panel=settingsModal.querySelector('#timingCalibration'),scroll=settingsModal.querySelector('#settingsScroll');
 if(panel&&scroll){
  scroll.scrollTop+=panel.getBoundingClientRect().top-scroll.getBoundingClientRect().top-12;
  panel.querySelector('[data-cal="start"]')?.focus({preventScroll:true});
 }
};
$('landingHelper').onclick=()=>{
 if(!busy&&!game)modalOpen('<span class="eyebrow">OPTIONAL · LINK IMPORT</span><h2>Local Bridge</h2>'+helperInformationMarkup(),{});
};
$('roomToggleMapPicker').onclick=()=>setMapPicker(!mapPickerOpen,{focus:true});
$('roomMapPicker').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setMapPicker(false,{focus:true});}});
$('roomModeDuel').onclick=()=>setPartyLobbyMode('duel');
$('roomModeCoop').onclick=()=>setPartyLobbyMode('coop');
$('roomCoopProfile').onclick=()=>{if(partyInfo&&!partyInfo.busy)openCampaignSaves();};
$('roomCoopChoose').onclick=()=>{
 if(!partyInfo||partyInfo.role!=='host'||partyInfo.busy)return;
 const track=tracks.find(t=>t.id===coopStageId);
 const profile=activeCampaignSave(store);
 if(!campaignPartyAccess(track,profile))return;
 const level=track.charts.hard?.notes.length?'hard':roomDifficulties(track)[0];
 if(level)void multiplayerRoom?.offerCampaignTrack(track.id,level);
};
const partyNicknameForm=$('partyNicknameForm'),partyNicknameInput=$('partyNickname'),partyNicknameEdit=$('partyNicknameEdit');
function togglePartyNickname(editing,{keepStatus=false}={}){
 partyNicknameForm.hidden=!editing;
 partyNicknameEdit.setAttribute('aria-expanded',String(editing));
 partyNicknameInput.value=store.settings.nickname;
 if(!keepStatus)set('partyNicknameStatus','');
 if(editing){partyNicknameInput.focus();partyNicknameInput.select();}
 else partyNicknameEdit.focus({preventScroll:true});
}
partyNicknameEdit.onclick=()=>togglePartyNickname(partyNicknameForm.hidden);
$('partyNicknameCancel').onclick=()=>togglePartyNickname(false);
partyNicknameForm.onsubmit=event=>{
 event.preventDefault();
 if(savePartyNickname(partyNicknameInput.value,'partyNicknameStatus'))togglePartyNickname(false,{keepStatus:true});
 else partyNicknameInput.focus();
};
partyNicknameInput.maxLength=MAX_NICKNAME_LENGTH;
$('roomPlayerLocal').addEventListener('keydown',event=>{
 if(event.key!=='Escape'||event.isComposing||partyNicknameForm.hidden)return;
 event.preventDefault();event.stopPropagation();togglePartyNickname(false);
});
syncLandingProfile();
$('openChartStudio').onclick=()=>{if(selected&&tab==='free')void prepareStudio(selected);};
$('file').addEventListener('cancel',()=>{pendingLocalImport=null;});
$('file').onchange=()=>{
 const files=[...$('file').files],file=files[0],options=pendingLocalImport;
 pendingLocalImport=null;$('file').value='';
 if(!file)return;
 if(files.some(item=>/\.(osz|osu|pfmap)$/i.test(item.name))){
  if(options?.manual){toast('Choose an audio file for this map creation mode.');return;}
  if(files.length>1){void importBatch(files);return;}
  if(/\.(osz|pfmap)$/i.test(file.name)){void importOsu(file);return;}
  toast('Use Import a map to add a .osu chart with its original audio.');return;
 }
 showAudioImportOptions(files,options??undefined);
};
$('backToSongs').onclick=()=>{
 const g=game;
 if(!g||g.videoFormat||liveHudEditor||g.editorPreview||g.studioReturn)return;
 if(g.online){++loadToken;multiplayerRoom?.returnToLobby({abort:!g.ended});exitGame();tabTo('multiplayer');return;}
 const target=g.replay?.mode==='campaign'&&g.track.official?'campaign':g.replay?'free':tab;
 ++loadToken;
 exitGame();
 selected=g.track;diff=g.diff;
 if(target==='campaign'){
  const chapter=g.track.chapter??CLASSIC_CHAPTER;
  activeChapter=chapterUnlocked(chapter,publishedChapters(tracks),campaignProgress().cleared)?chapter:CLASSIC_CHAPTER;
 }
 tabTo(target);
};
$('pause').onclick=pause;
function pauseFromTimeline(){
 if(!game?.videoFormat&&game?.started&&$('game').hasAttribute('data-aligned-dock'))pause();
}
gameTimeline.addEventListener('click',pauseFromTimeline);
gameTimeline.addEventListener('keydown',event=>{
 if((event.key==='Enter'||event.key===' '&&game?.online)&&!event.repeat&&$('game').hasAttribute('data-aligned-dock')){event.preventDefault();pauseFromTimeline();}
});
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing)return;
 if(e.code==='Escape'){
  e.preventDefault();
  if(e.repeat)return;
  if(trackOptions.close(true))return;
  if(settingsModal.open){settingsBack();return;}
  if(liveHudEditor){backFromHudEditor();return;}
  if(game?.videoFormat){cancelVideo();return;}
  if(game){
   if(game.ended){dismissModal();return;}
   if(game.paused&&game.resumeDeadline==null)resume();else pause();
   return;
  }
  if(!modal.open&&tab===CAMPAIGN_PROFILES_TAB&&campaignProfilePage.escape())return;
  openSettings();return;
 }
 if(e.code==='Space'&&game&&!game.replay&&!liveHudEditor&&!modal.open&&!settingsModal.open&&!game.ended&&(!game.paused||game.resumeDeadline!=null)){
  e.preventDefault();
  return;
 }
 if(e.repeat||settingsModal.open)return;
 if(!game&&activeController&&isBindableKey(e.code)&&!e.target.closest?.('input,textarea,[contenteditable]'))setActiveController(null);
 if(game){
  if(liveHudEditor){
   const input=e.target.closest?.('input,button,select,textarea,[contenteditable]');
   if(input||!game.editorPreview)return;
   if(e.code==='Space'){e.preventDefault();setHudEditorTransport(game.paused);return;}
   const lane=findBoundLane(game.prefs,e.code);
   if(lane>=0&&!game.paused){e.preventDefault();hit(lane,e.code);}return;
  }
  if(game.liveMenuOpen)return;
  if(modal.open&&e.code==='Space'&&document.activeElement?.closest?.('button,input,select'))return;
  if(game.videoFormat)return;
  if(game.replay&&e.code==='Space'){e.preventDefault();if(!game.ended)game.resumeDeadline!=null?pause():game.paused?resume():pause();return;}
  const lane=findBoundLane(game.prefs,e.code);if(lane>=0){e.preventDefault();hit(lane,e.code);}
 }else if(e.code==='Space'&&!modal.open&&(tab==='free'||tab==='campaign')&&!['BUTTON','INPUT','SELECT'].includes(document.activeElement?.tagName)){e.preventDefault();playWithParty();}
});
window.addEventListener('keyup',e=>{const l=game?findBoundLane(game.prefs,e.code):-1;if(l>=0)release(l,e.code);});function handleGameFocusLost(){
 if(!game||game.ended)return;
 if(liveHudEditor){
  if(game.editorPreview)setHudEditorTransport(false);
  else if(game.autoVideo&&!game.videoNotice)stopAutoVideo(game,'Recording stopped because the game tab lost focus.');
  game.gamepad?.clear();return;
 }
 pause(true);game?.gamepad?.clear();
}
window.addEventListener('gamepadconnected',event=>{
 if(!game&&gamepadLaneLabels(store.settings.gamepadBindings,event.gamepad).some(Boolean))setActiveController(event.gamepad);
});
window.addEventListener('gamepaddisconnected',event=>{
 game?.gamepad?.disconnect(event.gamepad.index);
 if(activeController?.index===event.gamepad.index)setActiveController(null);
});
window.addEventListener('blur',()=>{soundFx.stop();handleGameFocusLost();});document.addEventListener('visibilitychange',()=>{if(document.hidden)handleGameFocusLost();else songPreview.refresh();});const pointers=new Map();$('stage').addEventListener('pointerdown',e=>{if(!game||game.replay||(game.paused&&game.resumeDeadline==null)||game.ended)return;e.preventDefault();const r=$('stage').getBoundingClientRect(),l=game.stage.laneAt(e.clientX-r.left,e.clientY-r.top,r.width,r.height);pointers.set(e.pointerId,l);$('stage').setPointerCapture(e.pointerId);hit(l,e.pointerId);});for(const name of ['pointerup','pointercancel','lostpointercapture'])$('stage').addEventListener(name,e=>{if(pointers.has(e.pointerId)){release(pointers.get(e.pointerId),e.pointerId);pointers.delete(e.pointerId);}});
enhanceSelectMenus(document);
mountGamepadMenu({
 canNavigate:()=>!game||settingsModal.open||(modal.open&&(game.paused||game.liveMenuOpen||game.ended)),
 onActive:setActiveController,
 onBack:scope=>{
  if(scope===settingsModal){settingsBack();return;}
  if(scope===modal){dismissModal();return;}
  if(scope.tagName==='DIALOG'){
   if(scope.dispatchEvent(new Event('cancel',{cancelable:true})))scope.close();
   return;
  }
  if(trackOptions.close(true))return;
  if(tab===CAMPAIGN_PROFILES_TAB&&campaignProfilePage.escape())return;
  if(tab!=='home')tabTo('home');
 }
});
initializePageBannerImages(document);
async function addAlbumChapter(){
 try{
  const album=await loadEmpireChapter();
  if(!album.length)return;
  tracks.push(...album);
  if(updateCampaignRewards(store,tracks).changed)save();
  if(game||busy)return;
  updateBannerPreview();
  if(tab==='campaign'||tab==='free')renderMenu();
  else if(tab==='studio')renderStudioLauncher();
  else if(tab==='scores')renderScores();
  else if(tab===CAMPAIGN_PROFILES_TAB)campaignProfilePage.refreshCounts();
 }catch(error){console.warn('Album chapter unavailable:',error.message);}
}
void loadThree();(async()=>{try{const r=await fetch('assets/tracks-season02-r2.json');if(!r.ok)throw Error('Track manifest missing');tracks=await Promise.all((await r.json()).map(async t=>{const r=await fetch(t.chart);if(!r.ok)throw Error('Chart missing: '+t.title);return {...t,official:true,charts:await r.json()};}));selected??=tracks[0];if(updateCampaignRewards(store,tracks).changed)save();$('landingGenerate').disabled=!selected;mountBannerPreview(tab);if(tab==='free'||tab==='campaign'||tab==='studio')tabTo(tab,{focus:false});
 void addAlbumChapter();
 try{
  const saved=await readLibrary();
  for(const entry of saved)if(!custom.some(t=>t.id===entry.id))custom.push(entry);
  void scanExistingCovers(saved);
  if(!busy&&!game&&tab==='free')renderMenu();
  else if(tab==='scores')renderScores();
  else if(tab==='studio')renderStudioLauncher();
 }catch{message('Local storage is unavailable. Imports will last for this session only.');}
}catch(e){message('Failed to load tracks: '+e.message);toast('Use the local HTTP launcher instead of opening index.html directly.');}})();
