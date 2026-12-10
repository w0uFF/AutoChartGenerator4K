import {guitarHitAudio} from "./hit-audio.mjs";
import {readModeSpeed} from "../runtime/mode-note-speed.mjs?v=1";
import {highwaySettings,paintHighway} from './highway.mjs?v=shared-flat';
import {highwayThemes,prepareHighwayTheme,themeId} from './highway-themes.mjs?v=shared-flat';
import {loadCatalog,stageDogs} from './catalog.mjs?v=989';
import {analyzeGuitarAudio} from './local-audio.mjs';
import {generateGuitarChart} from './chart.mjs?v=990';
import {createGuitarSession} from './engine.mjs?v=countdown-feedback';
import {actions,assignBinding,keyLabel,keyboardDefaults,readControls,sharedKeyboard,sharedPad,writeControls} from './bindings.mjs?v=990';
import {active,axisAmount,createGuitarInput,findControl,padSnapshot,sameControl} from './controller.mjs?v=990';
const $=id=>document.getElementById(id);
let noteSpeed=readModeSpeed("hero");
window.addEventListener("storage",()=>{noteSpeed=readModeSpeed("hero");});
const audio=$('audio'), canvas=$('board'), ctx=canvas.getContext('2d');
const controls=['track','frets','difficulty','dog'].map($);
function toggleControls(open) {
  $('guitar-setup').hidden=!open;
  $('toggleControls').setAttribute('aria-expanded',String(open));
  if(!open&&(capture||keyCaptureActive()))finishCapture('Binding cancelled.');
}
$('toggleControls').onclick=()=>toggleControls($('guitar-setup').hidden);
const colors=['#73dc80','#f3716e','#f8d466','#7bbffe','#ffa15e'];

const performer=$('performer');
let guitarMotion=null, judgmentAt=-Infinity, cueContext=null, hitCue=null;
const fretJudgment=$('fretJudgment');
let tracks=new Map(), imported=null, importTask=null, chart=null, session=null, animation=0, generation=0, preparing=false;
const cache=new Map();
const held=new Set();
const saved=readControls();
let activeDevice=null, deviceCache='', bindings=[], guitarInput=null, capture=null, keyCapture=-1;
let padMask=0, padPause=false, padBoost=false;
function pads(){
  try{return Array.from(navigator.getGamepads?.()??[]).filter(pad=>pad&&pad.connected!==false);}
  catch{return [];}
}
const ACTION_FRETS=5, PAUSE=7, BOOST=8, WHAMMY=9;
const labels=actions(ACTION_FRETS);
saved.keys=sharedKeyboard(saved);
const keyboard=()=>saved.keys;
const keyboardMask=()=>keyboard().slice(0,fretCount()).reduce((mask,key,i)=>mask|(held.has(key.code)?1<<i:0),0);
const padKey=()=>activeDevice?'pad:'+activeDevice.id:'';
const labelForPad=input=>!input?'Not set':input.kind==='button'?'Button '+(input.index+1):
  'Axis '+(input.index+1)+' · '+Number(input.value.toFixed(2));
function persist(message){
  $('bindStatus').textContent=message+(writeControls(saved)?'':' Browser storage is unavailable; this change lasts until you close the page.');
}
function renderBindings(){
  if(keyCapture>=0||capture)return;
  $('bind').disabled=!activeDevice;
  const keys=keyboard();
  $('bindingRows').replaceChildren(...labels.map((label,i)=>{
    const row=document.createElement('button'), title=document.createElement('span');
    const key=document.createElement('span'), pad=document.createElement('span');
    row.type='button';row.className='bind-action';
    title.textContent=label;
    if(i<ACTION_FRETS){title.className='colored-fret';title.style.setProperty('--fret',colors[i]);}
    key.textContent=keys[i].label;pad.textContent=labelForPad(bindings[i]);
    row.setAttribute('aria-label','Rebind '+label+' (Keyboard: '+keys[i].label+'; Guitar: '+pad.textContent+')');
    row.onclick=()=>beginEither(i,row);
    row.append(title,key,pad);return row;
  }));
  paintKeys();
}
function resetPad(){
  bindings=activeDevice?sharedPad(saved,activeDevice.id,sameControl).slice():Array(labels.length).fill(null);
  guitarInput=createGuitarInput({frets:bindings.slice(0,fretCount()),strum:bindings.slice(ACTION_FRETS,ACTION_FRETS+2)});
  padMask=0;
  const snap=activeDevice?padSnapshot(activeDevice):null;
  padPause=active(bindings[PAUSE],snap);padBoost=active(bindings[BOOST],snap);
}
function syncDevices(){
  const list=pads();
  const next=list.find(p=>p.index===activeDevice?.index&&p.id===activeDevice.id)??list[0]??null;
  const signature=JSON.stringify(list.map(p=>[p.index,p.id]));
  if(signature!==deviceCache){
    deviceCache=signature;
    $('device').replaceChildren(...(list.length?list.map(p=>new Option(p.id||'Controller '+(p.index+1),p.index)):
      [new Option('Press a button on your controller','')]));
  }
  if(activeDevice?.id===next?.id&&activeDevice?.index===next?.index){activeDevice=next;return;}
  if(capture)finishCapture('Controller changed. Choose an input again.');
  activeDevice=next;$('device').value=next?.index??'';
  resetPad();
  if(keyCaptureActive()&&next) capture={index:keyCapture,neutral:padSnapshot(next),entries:[],release:null};
  renderBindings();
  if(!keyCaptureActive())$('bindStatus').textContent=next?(bindings.some(Boolean)?'Saved guitar bindings loaded.':'Map your guitar or change one action below.'):'No controller detected.';
}
function keyCaptureActive(){return keyCapture>=0;}
function stopForBinding(){
  if(session&&!audio.paused)pause();
  held.clear();
}
function beginEither(index,row){
  if(capture&&capture.index===null){finishCapture('Mapping cancelled.');return;}
  stopForBinding();keyCapture=index;
  capture=activeDevice?{index,neutral:padSnapshot(activeDevice),entries:[],release:null}:null;
  $('bindStatus').textContent='Change '+labels[index]+': press a key or use your guitar.';
  for(const button of $('bindingRows').children)button.toggleAttribute('data-awaiting-input',button===row);
  $('cancelBinding').hidden=false;
}
function finishCapture(message){
  const focused=keyCaptureActive()&&$('bindingRows').contains(document.activeElement)?keyCapture:-1;
  capture=null;keyCapture=-1;$('bind').textContent='Map guitar';$('cancelBinding').hidden=true;
  $('bindStatus').textContent=message;renderBindings();
  if(focused>=0)$('bindingRows').children[focused]?.focus({preventScroll:true});
}
function beginPad(index=null){
  if(capture?.index===null){finishCapture('Mapping cancelled.');return;}
  if(capture||keyCaptureActive())finishCapture('Mapping cancelled.');
  syncDevices();
  if(!activeDevice){$('bindStatus').textContent='No controller detected. Press a button, then try again.';return;}
  stopForBinding();keyCapture=-1;
  capture={index,neutral:padSnapshot(activeDevice),entries:[],release:null};
  $('bind').textContent='Cancel mapping';
  $('cancelBinding').hidden=false;
  $('bindStatus').textContent='Guitar: use '+labels[index??0]+' on your controller.';
}
function captureTick(){
  if(!capture||!activeDevice)return;
  const sample=padSnapshot(activeDevice);
  if(capture.release){
    if(active(capture.release,sample)||findControl(capture.neutral,sample))return;
    if(capture.index!==null){
      const {next,duplicate}=assignBinding(bindings,capture.index,capture.release,sameControl);
      const message=duplicate<0?'Guitar binding saved.':next[duplicate]?'Guitar bindings swapped.':
        labels[duplicate]+' is now unassigned. Set it before playing.';
      saved[padKey()]=next;resetPad();finishCapture(message);persist(message);return;
    }
    capture.release=null;
    if(capture.entries.length===PAUSE+1){
      const extras=bindings.slice(BOOST).map(v=>v&&!capture.entries.some(x=>sameControl(v,x))?v:null);
      saved[padKey()]=[...capture.entries,...extras];

      resetPad();const message='Guitar mapped for Strum 4K and 5K.';
      finishCapture(message);persist(message);return;
    }
    $('bindStatus').textContent='Guitar: use '+labels[capture.entries.length]+' on your controller.';
    return;
  }
  const control=findControl(capture.neutral,sample);
  if(!control)return;
  capture.release=control;
  if(capture.index===null){
    if(capture.entries.some(b=>sameControl(b,control))){
      $('bindStatus').textContent='That input is already used. Release and try again.';return;
    }
    capture.entries.push(control);
  }
  $('bindStatus').textContent='Release that input.';
}
$('device').onchange=()=>{
  const next=pads().find(p=>String(p.index)===$('device').value);
  finishCapture('Controller selected.');activeDevice=next??null;resetPad();renderBindings();
};
$('bind').onclick=()=>beginPad();
$('cancelBinding').onclick=()=>finishCapture('Binding cancelled.');
$('resetKeys').onclick=()=>{
  stopForBinding();saved.keys=keyboardDefaults(ACTION_FRETS);
  finishCapture('Keyboard defaults restored.');persist('Keyboard defaults restored.');
};
function pauseEdge(snapshot){
  const down=active(bindings[PAUSE],snapshot), edge=down&&!padPause;padPause=down;return edge;
}
function animateControls(){
  syncDevices();captureTick();
  if(session&&audio.paused&&!capture&&!keyCaptureActive()&&pauseEdge(activeDevice?padSnapshot(activeDevice):null))pause();
  requestAnimationFrame(animateControls);
}
function pollGuitar(){
  const snapshot=activeDevice?padSnapshot(activeDevice):null;
  if(!guitarInput||capture)return;
  if(pauseEdge(snapshot)){pause();return;}
  const boost=active(bindings[BOOST],snapshot);
  if(boost&&!padBoost)session.boost(audio.currentTime);
  padBoost=boost;
  session.whammy(Math.max(axisAmount(bindings[WHAMMY],snapshot),Number(held.has(keyboard()[WHAMMY].code))),audio.currentTime);
  const input=guitarInput(snapshot);padMask=input.mask;
  session.setFrets(keyboardMask()|padMask,audio.currentTime);
  if(input.strum)session.strum(audio.currentTime);
}

for(const dog of Object.keys(stageDogs)) $('dog').add(new Option(dog));
if(Object.hasOwn(stageDogs,saved.dog)) $('dog').value=saved.dog;
$('cancelImport').addEventListener('click',()=>importTask?.abort());
$('localSong').addEventListener('change',async()=>{
  const [file]=$('localSong').files;
  $('localSong').value='';
  if(!file||importTask)return;
  generation++;preparing=false;audio.pause();session=null;chart=null;freeze();
  $('play').disabled=true;$('pause').disabled=true;
  $('localSong').disabled=true;
  controls.forEach(el=>{el.disabled=true;});
  $('cancelImport').hidden=false;
  const task=importTask=new AbortController();
  try {
    const source=await analyzeGuitarAudio(file,{signal:task.signal,progress:title=>{$('status').textContent=title;}});
    if(imported){
      URL.revokeObjectURL(tracks.get(imported).audio);
      tracks.delete(imported);cache.delete(imported);
      Array.from($('track').options).find(o=>o.value===imported)?.remove();
    }
    imported='local-audio';
    const title=file.name.replace(/\.[^.]+$/,'')||'Local track';
    tracks.set(imported,{title,audio:URL.createObjectURL(file)});
    cache.set(imported,source);
    $('track').append(new Option(title,imported));$('track').value=imported;
    $('status').textContent='Local track ready.';
  }catch(error){
    $('status').textContent=task.signal.aborted?'Import cancelled.':error.message;
  }finally{
    importTask=null;
    $('cancelImport').hidden=true;$('localSong').disabled=false;
    controls.forEach(el=>{el.disabled=false;});
    $('play').disabled=!tracks.size;
  }
});
function setDog() {
  guitarMotion?.cancel();
  $('portrait').src=new URL('art/'+stageDogs[$('dog').value]+'.webp',import.meta.url);
  $('portrait').alt=$('dog').selectedOptions[0].textContent+' playing guitar';
}
$('dog').addEventListener('change',()=>{saved.dog=$('dog').value;writeControls(saved);setDog();});
setDog();
function fretCount(){return Number($('frets').value);}
function paintKeys(){
  $('keys').replaceChildren(...keyboard().slice(0,fretCount()).map((key,i)=>{
    const cap=document.createElement('kbd'); cap.textContent=key.label; cap.style.borderColor=colors[i];return cap;
  }));
  const keys=keyboard().slice(ACTION_FRETS);
  $('playHint').textContent='Strum: '+keys[0].label+' / '+keys[1].label+' · Pause: '+keys[2].label+' · Boost: '+keys[3].label+' · Whammy: '+keys[4].label;
}
function paint(){
  const now=audio.currentTime;
  fretJudgment.hidden=!session||!fretJudgment.textContent||now-judgmentAt>=.38;
  paintHighway(ctx,{width:canvas.width,height:canvas.height,frets:fretCount(),view:$('highway').value,theme:$('highwayTheme').value,
    now,noteSpeed,state:session?.state(),notes:chart?.notes,hitOpacity:session?.hitOpacity,openHitOpacity:session?.openHitOpacity});
}
const highwayTheme=$('highwayTheme');
for(const {id,label} of highwayThemes)highwayTheme.add(new Option(label,id));
const themeKey=()=> 'highway-theme:'+fretCount();
function loadTheme(){
  const id=themeId(highwayTheme.value),count=fretCount();
  void prepareHighwayTheme(id,count,document).then(()=>{
    if(themeId(highwayTheme.value)===id&&fretCount()===count)paint();
  }).catch(()=>{});
}
function syncHighwayLayout(){
  const view=$('highway').value;
  document.querySelector('.stage').dataset.view=view;
  $('highwayThemeControl').hidden=view==='2d';
}
$('highway').value=highwaySettings(saved.highway);syncHighwayLayout();
highwayTheme.value=themeId(saved[themeKey()]);loadTheme();
highwayTheme.onchange=()=>{
  saved[themeKey()]=themeId(highwayTheme.value);writeControls(saved);loadTheme();paint();
};
$('frets').addEventListener('change',()=>{
  highwayTheme.value=themeId(saved[themeKey()]);loadTheme();
});
$('highway').onchange=()=>{
  saved.highway=highwaySettings($('highway').value);writeControls(saved);syncHighwayLayout();paint();
};

function updateScore(){
  if(!session)return;
  const {hits,combo,misses,overstrums,score:points,multiplier,charge,boostReady,boostActive,whammyAmount,sustain}=session.state();
  const score=hits+' hits · '+combo+' combo';
  if($('score').textContent!==score)$('score').textContent=score;
  const label=points.toLocaleString('en-US')+' points · ×'+multiplier;
  if($('points').textContent!==label)$('points').textContent=label;
  $('boostMeter').value=charge;
  const stage=document.querySelector('.stage');
  stage.toggleAttribute('data-boost',boostActive);
  stage.toggleAttribute('data-whammy',Boolean(sustain&&whammyAmount>.04));
  $('activateBoost').disabled=audio.paused||!boostReady;
  const boostLabel=boostActive?'Boost active':boostReady?'Boost ready':'Boost charging';
  if($('boostStatus').textContent!==boostLabel)$('boostStatus').textContent=boostLabel;
  return {hits,misses,overstrums};
}
function tick(){
  if(audio.paused||!session)return;
  session.advance(audio.currentTime);pollGuitar();
  updateScore();paint();
  if(!audio.paused)animation=requestAnimationFrame(tick);
}
function freeze(){
  cancelAnimationFrame(animation);
  padMask=0;guitarInput?.(null);
  if(session&&!audio.ended){session.whammy(0,audio.currentTime);session.setFrets(0,audio.currentTime);}
  $('activateBoost').disabled=true;
  if(!session){
    judgmentAt=-Infinity;
    $('points').textContent='0 points · ×1';$('score').textContent='0 hits · 0 combo';
    $('boostStatus').textContent='Boost charging';$('boostMeter').value=0;
    document.querySelector('.stage').removeAttribute('data-boost');
    document.querySelector('.stage').removeAttribute('data-whammy');
  }
  held.clear();paint();
}
async function start(){
  const id=$('track').value, track=tracks.get(id), token=++generation;
  if(!track||preparing||capture||keyCaptureActive())return;
  try{
    cueContext??=new AudioContext();
    hitCue??=guitarHitAudio(cueContext);
    void cueContext.resume().catch(()=>{});
  }catch{}
  preparing=true; audio.pause();session=null; chart=null; freeze();
  $('play').disabled=true;$('pause').disabled=true;
  $('status').textContent='Loading chart and track…';
  try {
    let source=cache.get(id);
    if(!source){
      const response=await fetch(track.chart);
      if(!response.ok)throw Error('Chart unavailable');
      source=await response.json();cache.set(id,source);
    }
    if(token!==generation)return;
    chart=generateGuitarChart(source,{frets:fretCount(),difficulty:$('difficulty').value});
    if(!chart.notes.length)throw Error('No playable notes');
    audio.src=track.audio;audio.currentTime=0;
    session=createGuitarSession(chart,{onEvent:e=>{
      if(e.type==='hit'||e.type==='miss'||e.type==='overstrum'){
        judgmentAt=e.time??audio.currentTime;
        fretJudgment.dataset.judgment=e.type;
        fretJudgment.textContent=e.type==='hit'?'':e.type==='miss'?'Miss':'Extra strum';
        if(e.type==='hit')hitCue?.play();
      }
      if(e.type!=='hit'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      guitarMotion?.cancel();
      guitarMotion=performer.animate([
        {transform:e.input==='strum'?'translateY(-3px) rotate(-1.7deg)':'translateY(-1px) rotate(-.6deg)'},
        {transform:'none'}
      ],{duration:145,easing:'ease-out'});
    }});
    await audio.play();
    if(token!==generation)return;
    $('status').textContent=track.title+' · '+chart.notes.length+' notes';
    $('pause').disabled=false;$('pause').textContent='Pause';tick();
  } catch {
    if(token===generation){
      chart=null;session=null;$('status').textContent='Track could not start. Try again.';
    }
  } finally{
    if(token===generation){preparing=false;$('play').disabled=false;}
  }
}
function pause(){
  if(!session||audio.ended)return;
  if(audio.paused){audio.play().then(()=>{$('pause').textContent='Pause';tick();},()=>{
    $('status').textContent='Could not resume. Try again.';
  });}
  else {audio.pause();freeze();$('pause').textContent='Resume';}
}
function input(event,down){
  const {code}=event;
  if(keyCaptureActive()){
    if(capture?.release)return;
    if(!down||event.repeat||!code||event.isComposing)return;
    if(code==='Tab'||event.ctrlKey||event.metaKey||event.altKey||
       /^(Shift|Control|Alt|Meta|F[0-9]|PrintScreen)/.test(code))return;
    event.preventDefault();
    const entry={code,label:keyLabel(code,event.key)};
    const {next,duplicate}=assignBinding(keyboard(),keyCapture,entry,(a,b)=>a.code===b.code);
    saved.keys=next;
    const message=duplicate<0?'Keyboard binding saved.':'Keyboard bindings swapped.';
    finishCapture(message);persist(message);return;
  }
  if(!session||capture||event.ctrlKey||event.metaKey||event.altKey)return;
  const slot=keyboard().findIndex(key=>key.code===code), count=fretCount();
  if(slot<0)return;
  if(slot===4&&count===4)return;
  const strum=slot===ACTION_FRETS||slot===ACTION_FRETS+1;
  if(event.target instanceof HTMLElement&&/^(BUTTON|SELECT|INPUT|A|SUMMARY)$/.test(event.target.tagName)&&down)return;
  if(slot===PAUSE){
    event.preventDefault();if(down&&!event.repeat)pause();return;
  }
  if(audio.paused)return;
  event.preventDefault();
  if(down){
    if(event.repeat||held.has(code))return;
    held.add(code);
  }else if(!held.delete(code))return;
  if(slot===BOOST){if(down)session.boost(audio.currentTime);}
  else if(slot===WHAMMY)session.whammy(Number(down),audio.currentTime);
  else if(strum){if(down)session.strum(audio.currentTime);}
  else session.setFrets(keyboardMask()|padMask,audio.currentTime);
  updateScore();paint();
}
window.addEventListener('keydown',e=>input(e,true));
window.addEventListener('keyup',e=>input(e,false));
window.addEventListener('blur',()=>{if(session&&!audio.paused)pause();});
$('activateBoost').onclick=()=>{
  $('activateBoost').blur();
  if(session&&!audio.paused){session.boost(audio.currentTime);updateScore();paint();}
};
$('play').addEventListener('click',()=>{$('play').blur();start();});
$('pause').addEventListener('click',()=>{$('pause').blur();pause();});
audio.addEventListener('ended',()=>{
  cancelAnimationFrame(animation);
  session?.advance(audio.currentTime+.2);
  const score=updateScore(); if(!score)return;
  $('status').textContent='Track complete · '+score.hits+' hits · '+score.misses+' misses · '+score.overstrums+' extra strums';
  $('pause').disabled=true;paint();
});
$('frets').addEventListener('change',()=>{resetPad();finishCapture(bindings.some(Boolean)?'Same bindings in Strum 4K and 5K.':'No guitar mapped.');});
controls.slice(0,3).forEach(el=>el.addEventListener('change',()=>{
  generation++;preparing=false;audio.pause();session=null;chart=null;freeze();paintKeys();
  $('status').textContent='Ready to start.';$('play').disabled=false;$('pause').disabled=true;
}));
resetPad();renderBindings();paint();animateControls();
const requestedSettings=new URLSearchParams(location.search).get('settings');
if(requestedSettings==='controls'){
  toggleControls(true);$('toggleControls').focus({preventScroll:true});
  $('toggleControls').scrollIntoView({block:'center'});
} else if(requestedSettings==='highway') {
  $('highway').focus({preventScroll:true});$('highway').scrollIntoView({block:'center'});
}
try {
  const groups=await loadCatalog();
  for(const group of groups){
    const options=document.createElement('optgroup');options.label=group.label;
    for(const track of group.tracks){tracks.set(track.id,track);options.append(new Option(track.title,track.id));}
    $('track').append(options);
  }
  if(tracks.has('dog-force')) $('track').value='dog-force';
  $('track').disabled=false;$('play').disabled=false;$('localSong').disabled=false;$('status').textContent='Ready to start.';
} catch { $('localSong').disabled=false;$('status').textContent='Track library unavailable. You can still import your own audio.'; }
