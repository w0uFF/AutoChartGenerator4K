import {loadCatalog,stageDogs} from './catalog.mjs';
import {analyzeGuitarAudio} from './local-audio.mjs';
import {generateGuitarChart} from './chart.mjs';
import {createGuitarSession} from './engine.mjs';
import {actions,assignBinding,keyLabel,keyboardDefaults,readControls,validKeyboard,validPad,writeControls} from './bindings.mjs';
import {active,createGuitarInput,findControl,padSnapshot,sameControl} from './controller.mjs';
const $=id=>document.getElementById(id);
const audio=$('audio'), canvas=$('board'), ctx=canvas.getContext('2d');
const controls=['track','frets','difficulty','dog'].map($);
const colors=['#73dc80','#f3716e','#f8d466','#7bbffe','#ffa15e'];

const guitar=document.querySelector('.guitar');
let tracks=new Map(), imported=null, importTask=null, chart=null, session=null, animation=0, generation=0, preparing=false;
const cache=new Map();
const held=new Set();
const saved=readControls();
let activeDevice=null, deviceCache='', bindings=[], guitarInput=null, capture=null, keyCapture=-1;
let padMask=0, padPause=false;
const pads=()=>Array.from(navigator.getGamepads?.()??[]).filter(Boolean);
const keyboard=()=>{
  const keys=saved['keys:'+fretCount()];
  return validKeyboard(keys,fretCount())?keys:keyboardDefaults(fretCount());
};
const keyboardMask=()=>keyboard().slice(0,fretCount()).reduce((mask,key,i)=>mask|(held.has(key.code)?1<<i:0),0);
const padKey=()=>activeDevice?'pad:'+fretCount()+':'+activeDevice.id:'';
const labelForPad=input=>!input?'Not set':input.kind==='button'?'Button '+(input.index+1):
  'Axis '+(input.index+1)+' · '+Number(input.value.toFixed(2));
function persist(message){
  $('bindStatus').textContent=message+(writeControls(saved)?'':' Browser storage is unavailable; this change lasts until you close the page.');
}
function renderBindings(){
  if(keyCapture>=0||capture)return;
  $('bind').disabled=!activeDevice;
  const keys=keyboard();
  $('bindingRows').replaceChildren(...actions(fretCount()).map((label,i)=>{
    const row=document.createElement('div'), title=document.createElement('span');
    const key=document.createElement('button'), pad=document.createElement('button');
    title.textContent=label;
    if(i<fretCount()){title.className='colored-fret';title.style.setProperty('--fret',colors[i]);}
    key.type=pad.type='button';
    key.textContent=keys[i].label;pad.textContent=labelForPad(bindings[i]);pad.disabled=!activeDevice;
    key.setAttribute('aria-label','Rebind keyboard: '+label+' ('+keys[i].label+')');
    pad.setAttribute('aria-label','Rebind guitar: '+label+' ('+pad.textContent+')');
    key.onclick=()=>beginKey(i);pad.onclick=()=>beginPad(i);
    row.append(title,key,pad);return row;
  }));
  paintKeys();
}
function resetPad(){
  const previous=saved[padKey()];
  bindings=validPad(previous,fretCount())?previous.slice():Array(actions(fretCount()).length).fill(null);
  guitarInput=createGuitarInput({frets:bindings.slice(0,fretCount()),strum:bindings.slice(fretCount(),fretCount()+2)});
  padMask=0;padPause=Boolean(active(bindings.at(-1),activeDevice ? padSnapshot(activeDevice) : null));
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
  resetPad();renderBindings();
  if(!keyCaptureActive())$('bindStatus').textContent=next?(bindings.some(Boolean)?'Saved guitar bindings loaded.':'Map your guitar or change one action below.'):'No controller detected.';
}
function keyCaptureActive(){return keyCapture>=0;}
function stopForBinding(){
  if(session&&!audio.paused)pause();
  held.clear();
}
function beginKey(index){
  if(capture)finishCapture('Mapping cancelled.');
  stopForBinding();keyCapture=index;
  $('cancelBinding').hidden=false;
  $('bindStatus').textContent='Press a key for '+actions(fretCount())[index]+'.';
}
function finishCapture(message){
  capture=null;keyCapture=-1;$('bind').textContent='Map guitar';$('cancelBinding').hidden=true;
  $('bindStatus').textContent=message;renderBindings();
}
function beginPad(index=null){
  if(capture){finishCapture('Mapping cancelled.');return;}
  syncDevices();
  if(!activeDevice){$('bindStatus').textContent='No controller detected. Press a button, then try again.';return;}
  stopForBinding();keyCapture=-1;
  capture={index,neutral:padSnapshot(activeDevice),entries:[],release:null};
  $('bind').textContent='Cancel mapping';
  $('cancelBinding').hidden=false;
  $('bindStatus').textContent='Press '+actions(fretCount())[index??0]+'.';
}
function captureTick(){
  if(!capture||!activeDevice)return;
  const sample=padSnapshot(activeDevice), labels=actions(fretCount());
  if(capture.release){
    if(active(capture.release,sample)||findControl(capture.neutral,sample))return;
    if(capture.index!==null){
      const {next,duplicate}=assignBinding(bindings,capture.index,capture.release,sameControl);
      const message=duplicate<0?'Guitar binding saved.':next[duplicate]?'Guitar bindings swapped.':
        labels[duplicate]+' is now unassigned. Set it before playing.';
      saved[padKey()]=next;resetPad();finishCapture(message);persist(message);return;
    }
    capture.release=null;
    if(capture.entries.length===labels.length){
      saved[padKey()]=capture.entries;
      resetPad();const message='Guitar mapped for Strum '+fretCount()+'K.';
      finishCapture(message);persist(message);return;
    }
    $('bindStatus').textContent='Press '+labels[capture.entries.length]+'.';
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
  stopForBinding();delete saved['keys:'+fretCount()];
  finishCapture('Keyboard defaults restored.');persist('Keyboard defaults restored.');
};
function pauseEdge(snapshot){
  const down=active(bindings.at(-1),snapshot), edge=down&&!padPause;padPause=down;return edge;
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
  const input=guitarInput(snapshot);padMask=input.mask;
  session.setFrets(keyboardMask()|padMask,audio.currentTime);
  if(input.strum)session.strum(audio.currentTime);
}

for(const dog of Object.keys(stageDogs)) $('dog').add(new Option(dog));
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
  $('portrait').src=new URL('../assets/side-stage/'+stageDogs[$('dog').value]+'.webp',import.meta.url);
  $('portrait').alt=$('dog').selectedOptions[0].textContent;
}
$('dog').addEventListener('change',setDog);
setDog();
function fretCount(){return Number($('frets').value);}
function paintKeys(){
  $('keys').replaceChildren(...keyboard().slice(0,fretCount()).map((key,i)=>{
    const cap=document.createElement('kbd'); cap.textContent=key.label; cap.style.borderColor=colors[i];return cap;
  }));
  const keys=keyboard().slice(fretCount());
  $('playHint').textContent='Strum: '+keys[0].label+' / '+keys[1].label+' · Pause: '+keys[2].label;
}
function paint(){
  const {width:w,height:h}=canvas, f=fretCount(), state=session?.state();
  ctx.clearRect(0,0,w,h);
  const x=(lane,scale)=>w/2+(lane-f/2+.5)*w/f*.90*scale;
  const line=h*.855;
  for(let i=0;i<f;i++){
    ctx.fillStyle=colors[i]+'19';
    ctx.beginPath();ctx.moveTo(x(i,.35)-w/f*.16,0);ctx.lineTo(x(i,.35)+w/f*.16,0);
    ctx.lineTo(x(i,1)+w/f*.42,line);ctx.lineTo(x(i,1)-w/f*.42,line);ctx.fill();
    ctx.fillStyle=state?.held & (1<<i)?colors[i]:colors[i]+'50';
    ctx.beginPath();ctx.ellipse(x(i,1),line,w/f*.34,14,0,0,Math.PI*2);ctx.fill();
  }
  ctx.strokeStyle='#b7a59e';ctx.beginPath();ctx.moveTo(0,line);ctx.lineTo(w,line);ctx.stroke();
  if(!state)return;
  const now=audio.currentTime, horizon=1.65;
  const glyph=(n,px,y,r,color)=>{
    ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineWidth=4;ctx.beginPath();
    if(n.kind==='tap'){ctx.moveTo(px,y-r*.60);ctx.lineTo(px+r,y);ctx.lineTo(px,y+r*.60);ctx.lineTo(px-r,y);ctx.closePath();}
    else ctx.ellipse(px,y,r,r*.44,0,0,2*Math.PI);
    if(n.kind==='hopo')ctx.stroke();else ctx.fill();
  };
  const topAt=t=>line-(t-now)*line/horizon;
  const scaleAt=y=>.35+.65*Math.max(0,Math.min(1,y/line));
  for (const n of [state.sustain,...chart.notes.slice(state.index,state.index+48)].filter(Boolean).reverse()){
    const y=topAt(n.t);
    if(y<0||y>line+50&&(!n.end||n!==state.sustain))continue;
    const scale=scaleAt(y), r=w/f*.29*scale;
    if(!n.frets.length){
      ctx.fillStyle='#be95ec';ctx.fillRect(w*.08,y-4,w*.84,8);continue;
    }
    for(const lane of n.frets){
      const px=x(lane,scale);
      if(n.end){
        const tail=Math.max(0,topAt(n.end));
        ctx.lineWidth=Math.max(3,r*.28);ctx.strokeStyle=colors[lane]+'b0';
        ctx.beginPath();ctx.moveTo(x(lane,scaleAt(tail)),tail); ctx.lineTo(px,Math.min(line,y));ctx.stroke();
      }
      if(n!==state.sustain)glyph(n,px,y,r,colors[lane]);
    }
  }
}
function updateScore(){
  if(!session)return;
  const {hits,combo,misses,overstrums}=session.state();
  $('score').textContent=hits+' hits · '+combo+' combo';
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
  if(session&&!audio.ended)session.setFrets(0,audio.currentTime);
  held.clear();paint();
}
async function start(){
  const id=$('track').value, track=tracks.get(id), token=++generation;
  if(!track||preparing||capture||keyCaptureActive())return;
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
      if(e.type==='hit'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)guitar.animate([{transform:'rotate(-23deg)'},{transform:'rotate(-18deg)'}],{duration:125});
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
    if(!down||event.repeat||!code||event.isComposing)return;
    if(code==='Tab'||event.ctrlKey||event.metaKey||event.altKey||
       /^(Shift|Control|Alt|Meta|F[0-9]|PrintScreen)/.test(code))return;
    event.preventDefault();
    const entry={code,label:keyLabel(code,event.key)};
    const {next,duplicate}=assignBinding(keyboard(),keyCapture,entry,(a,b)=>a.code===b.code);
    saved['keys:'+fretCount()]=next;
    const message=duplicate<0?'Keyboard binding saved.':'Keyboard bindings swapped.';
    finishCapture(message);persist(message);return;
  }
  if(!session||capture||event.ctrlKey||event.metaKey||event.altKey)return;
  const slot=keyboard().findIndex(key=>key.code===code), count=fretCount();
  if(slot<0)return;
  const strum=slot===count||slot===count+1;
  if(event.target instanceof HTMLElement&&/^(BUTTON|SELECT|INPUT|A|SUMMARY)$/.test(event.target.tagName)&&down)return;
  if(slot===count+2){
    event.preventDefault();if(down&&!event.repeat)pause();return;
  }
  if(audio.paused)return;
  event.preventDefault();
  if(down){
    if(event.repeat||held.has(code))return;
    held.add(code);
  }else if(!held.delete(code))return;
  if(strum){if(down)session.strum(audio.currentTime);}
  else session.setFrets(keyboardMask()|padMask,audio.currentTime);
  updateScore();paint();
}
window.addEventListener('keydown',e=>input(e,true));
window.addEventListener('keyup',e=>input(e,false));
window.addEventListener('blur',()=>{if(session&&!audio.paused)pause();});
$('play').addEventListener('click',()=>{$('play').blur();start();});
$('pause').addEventListener('click',()=>{$('pause').blur();pause();});
audio.addEventListener('ended',()=>{
  cancelAnimationFrame(animation);
  session?.advance(audio.currentTime+.2);
  const score=updateScore(); if(!score)return;
  $('status').textContent='Track complete · '+score.hits+' hits · '+score.misses+' misses · '+score.overstrums+' extra strums';
  $('pause').disabled=true;paint();
});
$('frets').addEventListener('change',()=>{resetPad();finishCapture(bindings.some(Boolean)?'Saved bindings loaded.':'No guitar mapped for this fret count.');});
controls.slice(0,3).forEach(el=>el.addEventListener('change',()=>{
  generation++;preparing=false;audio.pause();session=null;chart=null;freeze();paintKeys();
  $('status').textContent='Ready to start.';$('play').disabled=false;$('pause').disabled=true;
}));
resetPad();renderBindings();paint();animateControls();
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
