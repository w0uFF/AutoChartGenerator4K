import {guitarHitAudio} from "./hit-audio.mjs";
import {readModeSpeed} from "../runtime/mode-note-speed.mjs?v=1";
import {createGuitarSession} from './engine.mjs?v=countdown-feedback';
import {generateGuitarChart} from './chart.mjs?v=990';
import {highwaySettings,paintHighway} from './highway.mjs?v=shared-flat';
import {prepareHighwayTheme,themeId} from './highway-themes.mjs?v=shared-flat';
import {readControls,sharedKeyboard,sharedPad} from './bindings.mjs?v=990';
import {active,axisAmount,createGuitarInput,padSnapshot,sameControl} from './controller.mjs?v=990';
import {stageDogs} from './catalog.mjs?v=989';

export const strumFrets=value=>Number(value)===5?5:4;
export const guitarGameChart=(track,difficulty,frets)=>generateGuitarChart(track.charts,{difficulty,frets:strumFrets(frets)});
const formatTime=t=>Math.floor(Math.max(0,t)/60)+':'+String(Math.floor(Math.max(0,t)%60)).padStart(2,'0');
const formatScore=n=>n.toLocaleString('en-US');
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const PAUSE=7, BOOST=8, WHAMMY=9;
const getPads=()=>{
  try{return Array.from(navigator.getGamepads?.()??[]).filter(pad=>pad?.connected!==false&&pad);}
  catch{return [];}
};

export function mountGuitarFreePlay({track,chart,clock,playEnd,countdown=3,onReturn,onRetry,visitBeats,companionName,onFinish,onTick,onCampaignFinish,hitWindow,roomDeadline,onRoomTick,roomSpectator=false,showRoomDog=true,hitVolume}){
  const $=id=>document.getElementById(id);
  const root=$('game'), host=$('renderHost'), canvas=document.createElement('canvas'), context=canvas.getContext('2d');
  if(!context)throw Error('Canvas is unavailable.');
  const noteSpeed=readModeSpeed("hero");
  const saved=readControls(), keys=sharedKeyboard(saved), frets=chart.frets;
  const view=highwaySettings(saved.highway),theme=themeId(saved['highway-theme:'+frets]);
  const end=Math.min(clock.buffer.duration,playEnd??Infinity);
  const controller=new AbortController(), {signal}=controller, held=new Set();
  const room=Number.isFinite(roomDeadline);
  const label=`WuffHero · Strum ${frets}K`, startDelay=Math.max(0,Number(countdown)||0);
  let frame=0,ended=false,dead=false,paused=false,judgmentUntil=-Infinity, motion;
  let padId=null,bindings=[],guitarInput=null,padMask=0,pauseDown=false,boostDown=false;
  const text=(id,value)=>{const el=$(id);if(el.textContent!==value)el.textContent=value;};
  const mediaDialog=$('wuffheroResults'), pauseDialog=$('wuffheroPause');
  const dog=$('wuffheroPerformer'),requestedDog=companionName??saved.dog,dogName=Object.hasOwn(stageDogs,requestedDog)?requestedDog:'Brahtan';
  dog.src=new URL('art/'+stageDogs[dogName]+'.webp',import.meta.url);
  dog.alt=dogName+' playing guitar';
  let completedHolds=0;
  const hitCue=guitarHitAudio(roomSpectator?null:clock.ctx,hitVolume);
  const session=createGuitarSession(chart,{window:hitWindow,onEvent:e=>{
    if(e.type==="sustain-complete")completedHolds++;
    if(!['hit','miss','overstrum'].includes(e.type))return;
    if(e.type==='hit'){hitCue.play();text('judgment','');}
    else text('judgment',e.type==='miss'?'Miss':'Extra strum');
    $('judgment').dataset.guitarJudgment=e.type;
    judgmentUntil=clock.now()+.34;
    if(e.type==='hit'&&!reducedMotion?.matches){
      motion?.cancel();
      motion=dog.animate([{transform:'translateY(-3px) rotate(-1.6deg)'},{transform:'none'}],{duration:145,easing:'ease-out'});
    }
  }});
  canvas.className='wuffhero-native-canvas';
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label',label+' highway');
  host.append(canvas);
  root.dataset.wuffhero=String(frets);
  text('gameTitle',track.title);
  text('gameDifficulty',label+' · '+chart.difficulty[0].toUpperCase()+chart.difficulty.slice(1));
  text('total',formatTime(end));
  $('wuffheroGameBoost').hidden=false;
  $('wuffheroGuitarHelp').hidden=false;
  $('wuffheroPerformer').hidden=!showRoomDog;
  $('wuffheroGameBoostButton').onclick=()=>{if(!paused&&!ended&&!roomSpectator){session.boost(clock.now());$('wuffheroGameBoostButton').blur();}};
  const keyboardMask=()=>keys.slice(0,frets).reduce((mask,key,i)=>mask|(held.has(key.code)?1<<i:0),0);
  const live=now=>now>=0&&now<end;
  const pauseButton=$('pause'),oldPause=pauseButton.onclick,oldBack=$('backToSongs').onclick;
  function paint(){
    if(dead)return;
    const rect=host.getBoundingClientRect(), ratio=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(rect.width*ratio),h=Math.round(rect.height*ratio);
    if(w>0&&h>0&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;}
    const now=clock.now(),state=session.state();
    const counted=onCampaignFinish?(ended?chart.notes.length:state.hits+state.misses)+state.overstrums:state.hits+state.misses;
    if(!roomSpectator)paintHighway(context,{width:canvas.width,height:canvas.height,frets,view,theme,now,state,expanded:true,visitBeats,noteSpeed,notes:chart.notes,hitOpacity:session.hitOpacity,openHitOpacity:session.openHitOpacity});
    text('score',formatScore(state.score));
    text('liveScoreCompact',formatScore(state.score)+' ×'+state.multiplier);
    text('accuracy',counted?(state.hits/counted*100).toFixed(1)+'%':'—');
    text('maxCombo',String(state.bestCombo));
    text('combo',state.combo>0?state.combo+' combo':'');
    if(now>=judgmentUntil)text('judgment','');
    text('elapsed',formatTime(Math.min(end,now)));
    $('bar').style.width=(Math.max(0,Math.min(1,now/end))*100)+'%';
    $('wuffheroBoostMeter').value=state.charge;
    text('wuffheroBoostLabel','×'+state.multiplier+' · '+(state.boostActive?'Boost active':state.boostReady?'Boost ready':'Boost charging'));
    $('wuffheroGameBoostButton').disabled=paused||ended||!state.boostReady;
    text('countdown',paused?'Paused':now<0?String(Math.min(3,Math.ceil(-now))):'');
    text('wuffheroGuitarHelp',`Frets: ${keys.slice(0,frets).map(k=>k.label).join(' / ')} · Strum: ${keys[5].label} / ${keys[6].label} · Pause: ${keys[7].label}`);
  }
  function togglePause(){
    if(dead||ended||room)return;
    paused=!paused;
    if(paused){
      clock.pause();hitCue.stop();held.clear();padMask=0;guitarInput?.(null);session.previewFrets(0);
      if(live(clock.now())){session.whammy(0,clock.now());session.setFrets(0,clock.now());}
      pauseDialog.showModal();
    }else {pauseDialog.close();clock.start(clock.now());}
    pauseButton.textContent=paused?'▶':'Ⅱ';
    pauseButton.setAttribute('aria-label',paused?'Resume track':'Pause track');
    paint();
  }
  function pollPad(now){
    const bound=getPads().map(p=>[p,sharedPad(saved,p.id,sameControl)]).filter(([,map])=>map.some(Boolean));
    const [pad,map]=bound.find(([p])=>p.index+':'+p.id===padId)??bound[0]??[];
    const next=pad?pad.index+':'+pad.id:null;
    const snap=pad?padSnapshot(pad):null;
    if(next!==padId){
      padId=next;bindings=map??[];
      guitarInput=createGuitarInput({frets:bindings.slice(0,frets),strum:bindings.slice(5,7)});
      pauseDown=active(bindings[PAUSE],snap);boostDown=active(bindings[BOOST],snap);padMask=0;
    }
    const p=active(bindings[PAUSE],snap),b=active(bindings[BOOST],snap);
    const pauseEdge=p&&!pauseDown,boostEdge=b&&!boostDown;pauseDown=p;boostDown=b;
    if(pauseEdge){togglePause();return;}
    if(paused||now>=end)return;
    const sample=guitarInput?.(snap)??{mask:0,strum:false};
    padMask=sample.mask;
    if(now<0){session.previewFrets(keyboardMask()|padMask);return;}
    session.setFrets(keyboardMask()|padMask,now);
    if(sample.strum)session.strum(now);
    if(boostEdge)session.boost(now);
    session.whammy(Math.max(Number(held.has(keys[WHAMMY].code)),axisAmount(bindings[WHAMMY],snap)),now);
  }
  function keyboard(event,down){
    if(dead||ended||roomSpectator||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;
    const i=keys.findIndex(key=>key.code===event.code);
    if(i<0||i===4&&frets===4)return;
    if(down&&i!==PAUSE&&event.target.closest?.('button,a,input,select,textarea'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.repeat)return;
    if(i===PAUSE){if(down)togglePause();return;}
    const now=clock.now();
    if(paused||now>=end)return;
    if(down){if(held.has(event.code))return;held.add(event.code);}
    else if(!held.delete(event.code))return;
    if(now<0){session.previewFrets(keyboardMask()|padMask);return;}
    session.setFrets(keyboardMask()|padMask,now);
    if(down&&(i===5||i===6))session.strum(now);
    if(down&&i===BOOST)session.boost(now);
    if(i===WHAMMY)session.whammy(Number(down),now);
  }
  function finish(now){
    ended=true;clock.pause();
    session.advance(now+(hitWindow??.10)+.0001);
    const s=session.state();
    if(onCampaignFinish){pauseButton.disabled=true;paint();onCampaignFinish({...s,completedHolds});return;}
    text('wuffheroResultsScore',formatScore(s.score));
    text('wuffheroResultsMastery',onFinish?.(s)??'');
    text('wuffheroResultsStats',`${s.hits} hits · ${s.misses} misses · ${s.overstrums} extra strums · ${s.bestCombo} best combo`);
    text('wuffheroResultsMode',label);
    pauseButton.disabled=true;paint();
    mediaDialog.showModal();
  }
  function tick(){
    if(dead)return;
    const now=clock.now();
    if(!paused&&now>=end){finish(end);return;}
    if(!paused&&now>=0&&!roomSpectator)session.advance(now);
    if(!roomSpectator)pollPad(now);
    onRoomTick?.(now,session.state());
    onTick?.(now);
    paint();
    frame=requestAnimationFrame(tick);
  }
  window.addEventListener('keydown',e=>keyboard(e,true),{capture:true,signal});
  window.addEventListener('keyup',e=>keyboard(e,false),{capture:true,signal});
  window.addEventListener('blur',()=>{if(!paused&&!ended)togglePause();},{signal});
  pauseButton.onclick=()=>{pauseButton.blur();togglePause();};
  if(room)pauseButton.disabled=true;
  if(roomSpectator){canvas.hidden=true;dog.hidden=true;$('wuffheroGameBoost').hidden=$('wuffheroGuitarHelp').hidden=true;}
  $('backToSongs').onclick=onReturn;
  $('wuffheroPauseBack').addEventListener('click',onReturn,{signal});
  const restart=$('wuffheroPauseRestart');
  restart.hidden=!onRetry;
  if(onRetry)restart.addEventListener('click',onRetry,{signal});
  $('wuffheroPauseResume').addEventListener('click',togglePause,{signal});
  pauseDialog.addEventListener('cancel',e=>{e.preventDefault();togglePause();},{signal});
  $('wuffheroResultsBack').addEventListener('click',onReturn,{signal});
  $('wuffheroRetry').addEventListener('click',onRetry,{signal});
  mediaDialog.addEventListener('cancel',e=>{e.preventDefault();onReturn();},{signal});
  void prepareHighwayTheme(theme,frets,document).then(paint).catch(()=>{});
  clock.start(room?(performance.now()-roomDeadline)/1000:-startDelay);
  tick();
  return {dispose(){
    if(dead)return;
    dead=true;controller.abort();cancelAnimationFrame(frame);motion?.cancel();hitCue.dispose();clock.dispose();
    if(mediaDialog.open)mediaDialog.close();
    if(pauseDialog.open)pauseDialog.close();
    canvas.remove();delete root.dataset.wuffhero;
    $('wuffheroGameBoost').hidden=$('wuffheroGuitarHelp').hidden=dog.hidden=true;
    $('wuffheroGameBoostButton').onclick=null;
    delete $('judgment').dataset.guitarJudgment;
    for(const id of ['combo','judgment','countdown','liveScoreCompact'])text(id,'');
    $('bar').style.width='';
    restart.hidden=false;
    pauseButton.onclick=oldPause;pauseButton.disabled=false;pauseButton.textContent='Ⅱ';
    pauseButton.setAttribute('aria-label','Pause or match menu');
    $('backToSongs').onclick=oldBack;
  }};
}
