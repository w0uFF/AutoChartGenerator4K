import { SCROLL_DEFAULT_LEAD } from "../runtime/scroll-speed.mjs";
import {normalizeHighwaySkin} from './highway-skin.js';
import {initialSkinSettings} from './appearance-presets.js';
import {normalizeBackgroundSkin,normalizeBackgroundOverrides} from './gameplay-background.js';
import {GAMEPAD_BINDINGS_REVISION,migrateGamepadBindings} from './gamepad-controls.js';
import {DEFAULT_SOUND_FX,normalizeSoundFx} from './sound-effects.js';
import {CENTER_PLAYFIELD,normalizePlayfieldPosition,normalizeScrollDirection} from './playfield-preferences.js';
import {normalizeNickname} from './player-profile.js';
import {normalizeHudLayout,normalizeHudVisibility} from './hud-layout.js';
import {DEFAULT_KEYS,DEFAULT_ALT_KEYS,normalizeKeyBindings} from './bindings.js';
export {DEFAULT_KEYS,DEFAULT_ALT_KEYS};
export const DEFAULT_SETTINGS=Object.freeze({nickname:'',speed:SCROLL_DEFAULT_LEAD,offset:0,volume:.8,previewVolume:.6,previewMuted:false,previewAutoplay:true,...initialSkinSettings(),inputOverlay:false,showFPS:false,autoRecordRuns:false,hallway:'full',direction:'down',playfieldPosition:CENTER_PLAYFIELD,renderer:'auto',countdown:3,menuTheme:'calm',soundFx:DEFAULT_SOUND_FX});
const KEY='pulse-four-v1';let state={settings:{...DEFAULT_SETTINGS,keys:[...DEFAULT_KEYS]},scores:{},cleared:[], leaderboardExp58:{}, campaignExp58:{cleared:[],medals:{}}};try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved)state={...state,...saved,settings:{...state.settings,...saved.settings,...initialSkinSettings(saved.settings,true)}};}catch{}
const s=state.settings;
s.nickname=normalizeNickname(s.nickname);
for(const [key,min,max] of [['speed',.5,3],['offset',-250,250],['volume',0,1],['previewVolume',0,1]]){
 if(typeof s[key]!=='number'||!Number.isFinite(s[key]))s[key]=DEFAULT_SETTINGS[key];
 else s[key]=Math.max(min,Math.min(max,s[key]));
}
s.previewMuted=s.previewMuted===true;
if(typeof s.previewAutoplay!=='boolean')s.previewAutoplay=DEFAULT_SETTINGS.previewAutoplay;
if(typeof s.inputOverlay!=='boolean')s.inputOverlay=false;
s.autoRecordRuns=s.autoRecordRuns===true;
s.showFPS=s.showFPS===true;
s.highwaySkin=normalizeHighwaySkin(s.highwaySkin);
s.gameplayBackgroundSkin=normalizeBackgroundSkin(s.gameplayBackgroundSkin);
s.gameplayBackgroundOverrides=normalizeBackgroundOverrides(s.gameplayBackgroundOverrides);
s.menuTheme='calm';
s.soundFx=normalizeSoundFx(s.soundFx);
s.direction=normalizeScrollDirection(s.direction);s.playfieldPosition=normalizePlayfieldPosition(s.playfieldPosition);
for(const [key,allowed] of [['hallway',['full','dim','off']],['renderer',['auto','canvas']],['countdown',[1,3,5]]]){
 if(!allowed.includes(s[key]))s[key]=DEFAULT_SETTINGS[key];
}
Object.assign(state.settings,normalizeKeyBindings(s.keys,s.altKeys));
s.gamepadBindings=migrateGamepadBindings(s.gamepadBindings,s.gamepadBindingsRevision);
s.gamepadBindingsRevision=GAMEPAD_BINDINGS_REVISION;
state.settings.hudLayout=normalizeHudLayout(s.hudLayout);state.settings.hudVisibility=normalizeHudVisibility(s.hudVisibility);
export const store=state;export function saveSnapshot(snapshot){try{localStorage.setItem(KEY,JSON.stringify(snapshot));return true;}catch{return false;}}export const save=()=>saveSnapshot(state);export function scoreKey(id,diff){return `${id}/${diff}`;}export function getScores(id,diff){return state.scores[scoreKey(id,diff)]||[];}export function record(id,diff,result){const key=scoreKey(id,diff),list=[...getScores(id,diff),{...result,date:new Date().toISOString()}];list.sort((a,b)=>b.score-a.score||b.accuracy-a.accuracy);state.scores[key]=list.slice(0,10);save();}export function clearTrack(id){if(!state.cleared.includes(id)){state.cleared.push(id);save();}}

export function getSeasonScores(id,diff){return state.leaderboardExp58[scoreKey(id,diff)]||[];}
export function recordSeason(id,diff,result){
 const key=scoreKey(id,diff);
 state.leaderboardExp58[key]=[...getSeasonScores(id,diff),{...result,date:result.date??new Date().toISOString()}]
  .sort((a,b)=>b.score-a.score||b.accuracy-a.accuracy).slice(0,10);
 save();
}

export function readSavedCampaignState(){
 const persisted=JSON.parse(localStorage.getItem(KEY)??'{}');
 return {campaignRewards:persisted?.campaignRewards,campaignRewardEpoch:persisted?.campaignRewardEpoch};
}
