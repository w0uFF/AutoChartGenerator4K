import {createDiscordPresence, playingPresence} from "../runtime/discord-presence.mjs?v=status-only";
import {fetchYouTubeSetup, helperWasPaired} from "../src/youtube-import.js?v=discord-presence";
import {LIBRARY_PAGE_SIZE,LIBRARY_PAGE_SIZE_KEY,normalizeLibraryPageSize,fillLibraryPageSizeOptions} from "../runtime/free-library-pages.mjs?v=track-sizes";
import {savedVrTracks,savedVrTrack,saveVrTrack,VR_LIBRARY_CHANNEL} from "./local-library.mjs?v=native-editor";
import {noteApproach} from './note-spacing.mjs';
import {parseRoomFragment} from './room-invite.mjs';
import {assetURL,loadCatalog,difficulties,sourceDifficulty} from './catalog.mjs?v=display-title';
import {sliceChart,noteDepth,validCut,timingWindow} from './chart.mjs?v=12';

import {handReach,hitDepth,chooseHandPose} from './paw-fit.mjs';
import {autoCalibration,calibrationKey,calibrationFields,fitNotes,normalizeCalibration} from './calibration.mjs?v=2';
import {parkDetails,pawModel,kibbleModel,foamHurdleModel} from './park-art.mjs?v=hand-bracelets';
import {planAgilityGates,planGateSwipes,gateDepth,gateTouchesHead,gateTouchesPaw,hurdleBounds} from './agility.mjs?v=5';
import {rumble,contactPulse} from './haptics.mjs?v=2';
import {createSessionMenu} from './session-menu.mjs?v=vr-name';
import {createFitPanel} from './fit-panel.mjs?v=3';
import {dogs,pickDog} from './dogs.mjs?v=soft-paws';
import {readVrAppearance,writeVrAppearance,isVrAppearanceKey} from "./appearance.mjs";
import {vrModifiers,previewNotes,normalizeNoteSpeed} from './modifiers.mjs?v=2';

const $=id=>document.getElementById(id);
const say=text=>$('status').textContent=text;
const entryParams=new URLSearchParams(location.search);
const embeddedFreePlay=window.parent!==window&&entryParams.get('embed')==='freeplay';
const embeddedCampaign=window.parent!==window&&entryParams.get('embed')==='campaign';
function collectionStage(){
 if(!embeddedCampaign)return null;
 try{
  const id=entryParams.get('stage'), token=entryParams.get('token'), difficulty=entryParams.get('difficulty');
  if(!/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(id??'')||!/^[a-f0-9-]{36}$/i.test(token??'')||!difficulties.includes(difficulty))return null;
  return {id,token,difficulty,dog:entryParams.get('dog'),title:(entryParams.get('name')??id).slice(0,200),
   chart:assetURL(entryParams.get('chart'),'charts','json'),audio:assetURL(entryParams.get('audio'),'audio','mp3|wav|ogg|m4a|flac')};
 }catch{return null;}
}
const campaignStage=collectionStage();
if(embeddedCampaign){
 for(const id of ['song','difficulty','tempo','arrows','gates','audio'])$(id).closest('label').hidden=true;
 $('dog').closest('label').hidden=true;
 if(campaignStage)$('difficulty').value=campaignStage.difficulty;
}
function masteryMessage(body){if(embeddedFreePlay)window.parent.postMessage(body,location.origin);}
window.addEventListener('message',event=>{
 if(embeddedFreePlay&&event.source===parent&&event.origin===location.origin&&event.data?.type==='wuffbeat-vr-mastery-status'&&typeof event.data.message==='string')
  $('vr-mastery-status').textContent=event.data.message.slice(0,200);
});
const colors=[0xc58a27,0x3e9fd6];
const audio=new AudioContext(), master=audio.createGain(), previewGain=audio.createGain();
master.gain.value=.65;master.connect(audio.destination);
previewGain.gain.value=.35;previewGain.connect(audio.destination);
const world=$('world');
if(!window.AFRAME){say('The VR renderer did not load. Reload to try again.');throw Error('Missing A-Frame.');}
const T=AFRAME.THREE;
if(!world.hasLoaded)await new Promise(resolve=>world.addEventListener('loaded',resolve,{once:true}));
const renderer=world.renderer;
renderer.domElement.addEventListener('webglcontextlost',()=>{
 endMessage='The VR renderer lost its graphics context. Restart the browser tab.';
 if(session)void session.end().catch(()=>{});else halt(endMessage);
});
const stage=new T.Group();
const cameraRig=$('camera-rig');
function cameraForXR(on){cameraRig.object3D.position.set(0,on?0:.27,on?0:1.42);}
world.object3D.add(stage);
world.object3D.fog=new T.Fog(0x162c38,6,20);
const mat=color=>new T.MeshBasicMaterial({color});
const shaded=color=>new T.MeshLambertMaterial({color});
const fill=new T.HemisphereLight(0xc5d7e7,0x4d4647,.66);world.object3D.add(fill);
const rim=new T.DirectionalLight(0xf0c89d,.65);rim.position.set(-5,5,-2);world.object3D.add(rim);
const rect=new T.BoxGeometry(1,1,1);
function box(color,x,y,z,w,h,d){
 const mesh=new T.Mesh(rect,mat(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);stage.add(mesh);return mesh;
}
const strikeLine=box(0xb8a993,0,-.959,hitDepth,1.30,.004,.021);
const fitPanel=createFitPanel(T,stage);
let fitVibration='',fitVibrationAttempt=0;
const sessionPanel=createSessionMenu(T,stage);
function groundTexture(base,colors,repeatX,repeatY){
 const surface=document.createElement('canvas');surface.width=surface.height=128;
 const ink=surface.getContext('2d');ink.fillStyle=base;ink.fillRect(0,0,128,128);
 let seed=29809;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 for(let i=0;i<1200;i++){
  ink.globalAlpha=.12+random()*.2;ink.fillStyle=colors[i%colors.length];
  const size=1+random()*3;ink.fillRect(random()*128,random()*128,size,size);
 }
 const texture=new T.CanvasTexture(surface);texture.encoding=T.sRGBEncoding;
 texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.repeat.set(repeatX,repeatY);
 return texture;
}
function terrain(width,length,z,y,texture){
 const land=new T.Mesh(new T.PlaneGeometry(width,length),new T.MeshBasicMaterial({map:texture}));
 land.rotation.x=-Math.PI/2;land.position.set(0,y,z);stage.add(land);
}
terrain(22,38,-8,-.98,groundTexture('#233833',['#29483d','#3a5443','#172922'],16,30));
parkDetails(T,stage);
const sky=new T.Mesh(new T.SphereGeometry(28,32,20),new T.MeshBasicMaterial({side:T.BackSide,fog:false}));
sky.rotation.y=-Math.PI*.78;sky.visible=false;stage.add(sky);
const skyLoader=new T.TextureLoader();
function loadParkSky(filename,fallback){
 skyLoader.load(new URL('./art/'+filename,import.meta.url).href,texture=>{
  texture.encoding=T.sRGBEncoding;
  texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  sky.material.map=texture;sky.material.needsUpdate=true;sky.visible=true;
 },undefined,fallback);
}
const loadOriginalSky=()=>loadParkSky('moonlit-park.webp',()=>{});
const loadHD=()=>renderer.capabilities.maxTextureSize>=2048
 ?loadParkSky('moonlit-park-hd.webp',loadOriginalSky):loadOriginalSky();
if(renderer.capabilities.maxTextureSize>=4096)loadParkSky('moonlit-park-detail.webp',loadHD);
else loadHD();
const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144;
const context=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
const sign=new T.Mesh(new T.PlaneGeometry(.72,.135),new T.MeshBasicMaterial({map:texture,transparent:true}));
sign.position.set(-.91,.37,-1.96);stage.add(sign);
let signText='';
function show(text,sub=''){
 const key=text+'|'+sub;if(signText===key)return;signText=key;
 context.clearRect(0,0,768,144);context.fillStyle='rgba(12,21,24,0.54)';context.fillRect(0,0,768,144);
 context.textAlign='center';context.fillStyle='#c1e0cf';context.font='700 36px system-ui';context.fillText(text,384,62);
 context.fillStyle='#ebcc8d';context.font='24px system-ui';context.fillText(sub,384,108);texture.needsUpdate=true;
}
show('WuffbeatVR','LEFT / GOLD    ·    RIGHT / BLUE');
const pool=[[],[]], biscuitTarget=kibbleModel(T,colors);
function makeTarget(hand){
 const target=biscuitTarget(hand);stage.add(target.root);return target;
}
const pawMaterials=[];
const blades=colors.map(color=>{
 const paw=pawModel(T,color);
 pawMaterials.push(paw);
 paw.limb.visible=false;stage.add(paw.limb);return paw.limb;
});
for(const [id,dog] of Object.entries(dogs))$('dog').append(new Option(dog.name,id));
$('dog').value=campaignStage&&[...$('dog').options].some(o=>o.value===campaignStage.dog)?campaignStage.dog:readVrAppearance().dog;
function applyDog(id){
 const dog=pickDog(id);
 for(const paw of pawMaterials)paw.setColors(dog.coat,dog.toe,dog);
 return Object.keys(dogs).find(key=>dogs[key]===dog);
}
function parkPaws(){
 for(const [i,paw] of blades.entries()){
  paw.position.set(i===0?-.31:.31,-.18,.87);
  paw.rotation.set(-1.12,i===0?.16:-.16,i===0?-.20:.20);paw.visible=true;
 }
}
parkPaws();
if($('dog').value!=='random')applyDog($('dog').value);
$('dog').onchange=()=>{
 const id=$('dog').value;
 if(!campaignStage)writeVrAppearance({dog:id});
 applyDog(id);
};
const kibbleFlight=[];
const looseKibble=new T.IcosahedronGeometry(.043,1);
const snacks=colors.map(mat);
function collect(note){
 const mesh=new T.Mesh(looseKibble,snacks[note.hand]);stage.add(mesh);
 const from=new T.Vector3(note.x,note.y,note.depth??hitDepth);
 const to=new T.Vector3(note.hand===0?-1.31:1.31,-.63,-1.87);
 mesh.position.copy(from);
 kibbleFlight.push({mesh,from,to,start:audio.currentTime});
}
function animateFlights(){
 for(let i=kibbleFlight.length-1;i>=0;i--){
  const {mesh,from,to,start}=kibbleFlight[i],p=(audio.currentTime-start)/.42;
  if(p>=1){stage.remove(mesh);kibbleFlight.splice(i,1);continue;}
  mesh.position.copy(from).lerp(to,p);
  mesh.position.y+=Math.sin(Math.PI*p)*.30;
 }
}
const gatePool=[],viewGates=[];
const makeHurdle=foamHurdleModel(T,hurdleBounds);
function gateView(side){
 const mesh=gatePool.pop()??makeHurdle();
 if(!mesh.parent)stage.add(mesh);
 mesh.visible=true;mesh.position.x=side*(hurdleBounds.inner+hurdleBounds.outer)/2;
 return mesh;
}
function releaseGate(view){view.mesh.visible=false;gatePool.push(view.mesh);}
function drawGates(run,now,frame,poses,dt){
 while(run.gateCursor<run.gates.length&&run.gates[run.gateCursor].t<=now+2.35){
  const gate=run.gates[run.gateCursor++];viewGates.push({gate,mesh:gateView(gate.side),hit:false});
 }
 const space=frame&&renderer.xr.getReferenceSpace();
 const view=space&&frame.getViewerPose(space)?.transform.position;
 const head=view&&stage.worldToLocal(fitScratch.set(view.x,view.y,view.z));
 for(let i=viewGates.length-1;i>=0;i--){
  const item=viewGates[i],{gate,mesh}=item;
  mesh.position.z=gateDepth(gate,now);
  if(!item.hit&&((head&&gateTouchesHead(gate,now,head.x,head.z,head.y))||
     poses?.some((paw,index)=>gateTouchesPaw(gate,now,paw,previousBlade[index],dt)))){
   item.hit=true;run.gateMisses++;
  }
  if(mesh.position.z>1.3){releaseGate(item);viewGates.splice(i,1);}
 }
}
const active=[], tmp=new T.Vector3(), tip=new T.Vector3();
const euler=new T.Euler(0,0,0,'YXZ'), rot=new T.Quaternion(), previousBlade=[null,null];
const trackOptions = new Map();
const localOptions = new Map();
const fitInputs = new Map();
let calibration;
try{calibration=normalizeCalibration(JSON.parse(localStorage.getItem(calibrationKey)));}
catch{calibration=normalizeCalibration(null);}
function saveFit(next){
 calibration=normalizeCalibration(next);
 strikeLine.position.z=-calibration.reach/100;
 for(const [key,{input,output}] of fitInputs){
  input.value=calibration[key];
  output.textContent=calibration[key]+' '+calibrationFields[key].unit;
 }
 try{localStorage.setItem(calibrationKey,JSON.stringify(calibration));}catch{}
}
for(const [key,{label,min,max,step}] of Object.entries(calibrationFields)){
 const row=document.createElement('label'),input=document.createElement('input'),output=document.createElement('output');
 const caption=document.createElement('span');caption.textContent=label;
 input.type='range';input.min=min;input.max=max;input.step=step;input.id='fit-'+key;output.htmlFor=input.id;
 input.oninput=()=>saveFit({...calibration,[key]:Number(input.value)});
 row.append(caption,input,output);$('fit-fields').append(row);fitInputs.set(key,{input,output});
}
$('reset-fit').onclick=()=>saveFit(null);
saveFit(calibration);
let calibrating=false,autoStart=null,fitSamples=[],fitText='Choose a setting, or run Auto Calibrate.';
const wristSamples=[null,null],handInputs=[null,null];
function syncVrAppearance(){
 const appearance=readVrAppearance();
 $('gates').checked=appearance.gates;
 $('haptics').checked=appearance.haptics;
 if(!campaignStage&&$('dog').value!==appearance.dog){
  $('dog').value=appearance.dog;
  if(appearance.dog!=="random")applyDog(appearance.dog);
 }
}
syncVrAppearance();
$('gates').onchange=()=>writeVrAppearance({gates:$('gates').checked});
$('haptics').onchange=()=>writeVrAppearance({haptics:$('haptics').checked});
window.addEventListener("storage",event=>{if(isVrAppearanceKey(event.key))syncVrAppearance();});
const noteSpeedKey='wuffbeat-vr-note-speed-v1';
function updateNoteSpeed(value,persist=true){
 const percent=normalizeNoteSpeed(value);
 $('note-speed').value=percent;$('note-speed-value').value=percent+'%';
 if(persist)try{localStorage.setItem(noteSpeedKey,String(percent));}catch{}
 return percent;
}
try{updateNoteSpeed(localStorage.getItem(noteSpeedKey),false);}catch{}
$('note-speed').oninput=event=>updateNoteSpeed(event.target.value);
window.addEventListener('storage',event=>{if(event.key===noteSpeedKey)updateNoteSpeed(event.newValue,false);});
let menu=null,menuBusy=false,pawContact=null;
const triggerHeld=new WeakMap(),fallbackPress=new WeakMap(),nativePress=new WeakMap();
const buttonHeld=new WeakMap();

const params=new URLSearchParams(location.search);
const groupRole=['host','guest'].includes(params.get('groupLobby'))&&window.parent!==window?params.get('groupLobby'):null;
const roomRequested=Boolean(groupRole)||params.get('embed')==='multiplayer'||params.get('mode')==='multiplayer'||
 Boolean(parseRoomFragment(location.hash));
const useSongLibrary=!embeddedCampaign;
const useLocalLibrary=useSongLibrary&&!roomRequested;
if(roomRequested){
 document.querySelectorAll('[data-vr-scope]').forEach(button=>button.hidden=true);
 $('vr-library-room-note').hidden=false;
}
$('vr-library').hidden=!useSongLibrary;
$('vr-legacy-picker').hidden=useSongLibrary;
let room,roomPresent=false;
let selected, running, session, starting=false, importing=false, xr=false, xrHint='';
let sessionStartTime=0,endMessage='';
let discordPlaying=null;
const standalonePresence=parent===window?createDiscordPresence({
 setup:fetchYouTubeSetup,paired:helperWasPaired,
 getState:()=>discordPlaying??(room?.connected?{context:"lobby",mode:"WuffBeatVR",multiplayer:"Versus"}:{context:"menu"}),
}):null;
function refresh(){
 const locked=Boolean(session||(running&&running.mode!=='preview'));
 $('xr').disabled=!xr||!selected||importing||starting||locked||(roomRequested&&!room?.connected);
 $('xr-fit').disabled=!xr||importing||starting||locked;
 $('preview').disabled=!selected||importing||starting||locked;
 $('audio').disabled=importing||starting||Boolean(running||session);
 $('regenerate-vr').hidden=!embeddedFreePlay;
 $('regenerate-vr').disabled=!selected||importing||starting||locked;
 $('difficulty').disabled=importing||starting||locked||Boolean(selected?.manualDifficulty);
 $('song').disabled=!trackOptions.size||$('audio').disabled;
 $('dog').disabled=importing||starting||locked;
 $('tempo').disabled=$('arrows').disabled=$('note-speed').disabled=$('audio').disabled;
 $('stop').disabled=!running&&!session;
 for(const {input} of fitInputs.values())input.disabled=$('audio').disabled;
 $('reset-fit').disabled=$('audio').disabled;$('gates').disabled=$('audio').disabled||Boolean(selected?.manualDifficulty);
}
function release(view){view.item.root.visible=false;pool[view.note.hand].push(view.item);}
function wipe(){
 while(active.length)release(active.pop());
 while(viewGates.length)releaseGate(viewGates.pop());
 previousBlade.fill(null);
 for(const {mesh} of kibbleFlight)stage.remove(mesh);kibbleFlight.length=0;
 parkPaws();
}
function makeRun(mode){
 const difficulty=campaignStage?.difficulty??$('difficulty').value;
 const modifiers=campaignStage?vrModifiers('standard','visible'):vrModifiers($('tempo').value,$('arrows').value);
 const chart=selected.charts[sourceDifficulty[difficulty]];
 const notes=previewNotes(fitNotes(selected.vrCharts?.[difficulty]??sliceChart(chart,{difficulty}),calibration),modifiers);
 const enabled=!selected.manualDifficulty&&(Boolean(campaignStage)||$('gates').checked);
 const duration=selected.buffer.duration/modifiers.rate;
 const sustains=chart.notes.filter(n=>Number.isFinite(n?.end)&&Number.isFinite(n?.t)&&n.end-n.t>=.8)
  .map(n=>({t:n.t/modifiers.rate,end:n.end/modifiers.rate}));
 const baseGates=planAgilityGates(notes,{duration,bpm:chart.bpm,rate:modifiers.rate,enabled,difficulty,sustains});
 const sequence=selected.manualDifficulty?{notes,gates:[]}:planGateSwipes(notes,baseGates,{difficulty,enabled,duration,sustains});
 if(!notes.length)throw Error('No playable notes in this difficulty.');
 const dog=applyDog($('dog').value);
 const mastery=embeddedFreePlay&&mode==='xr'&&!roomRequested&&!selected.local&&enabled&&
  modifiers.rate===1&&modifiers.arrows==='visible'?{token:crypto.randomUUID(),trackId:selected.id,dog}:null;
 const approach=noteApproach(difficulty,normalizeNoteSpeed($('note-speed').value)/100);
 return {mode,notes:sequence.notes,modifiers,mastery,collectionAttempt:null,noteSpeed:approach.speed,noteHorizon:approach.horizon,gates:sequence.gates,gateCursor:0,gateMisses:0,cursor:0,combo:0,hits:0,misses:0,source:null,start:0,last:0,centered:false};
}
function play(run,target,lead=3){
 const source=audio.createBufferSource();source.buffer=selected.buffer;source.playbackRate.value=run.modifiers.rate;source.connect(run.mode==='preview'?previewGain:master);
 const delay=Number.isFinite(target)?(target-performance.now())/1000:lead;
 run.start=audio.currentTime+delay;
 source.start(Math.max(audio.currentTime,run.start),Math.max(0,-delay)*run.modifiers.rate);
 run.source=source;
 if(campaignStage&&run.mode==='xr'&&selected.id===campaignStage.id){
  run.collectionAttempt=crypto.randomUUID();
  parent.postMessage({type:'wuffbeat-vr-collection-start',token:campaignStage.token,stage:campaignStage.id,
   difficulty:campaignStage.difficulty,attempt:run.collectionAttempt},location.origin);
 }
 $('vr-mastery-status').textContent='';
 if(run.mastery)masteryMessage({type:'wuffbeat-vr-mastery-start',...run.mastery});
 say(run.mode==='xr'?'VR session active.':`Previewing ${selected.title} · ${$('difficulty').selectedOptions[0].textContent}. Enter VR to play.`);refresh();
}
let menuAudioRequest=0;
function notifyMenuAudio(active,request){
 if(!embeddedFreePlay&&!embeddedCampaign)return;
 parent.postMessage({type:'wuffbeat-vr-audio-activity',active,request},location.origin);
}
function awaitMenuMusicPause(){
 if(!embeddedFreePlay&&!embeddedCampaign)return Promise.resolve();
 const request=++menuAudioRequest;
 return new Promise((resolve,reject)=>{
  const finish=error=>{window.removeEventListener('message',onReply);clearTimeout(timer);if(error)reject(error);else resolve();};
  const timer=setTimeout(()=>finish(Error('Could not pause the music player. Reload this page and try again.')),1600);
  function onReply(event){
   if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='wuffbeat-vr-audio-paused'||event.data.request!==request)return;
   if(Number.isFinite(event.data.volume))previewGain.gain.value=Math.min(1,Math.max(0,event.data.volume));
   finish();
  }
  window.addEventListener('message',onReply);
  notifyMenuAudio(true,request);
 });
}
function notifyDiscordPlayback(active) {
 const difficulty=$('difficulty').selectedOptions[0]?.textContent??'';
 if(parent===window){
  discordPlaying=active?playingPresence("WuffBeatVR",selected?.title,difficulty,room?.connected?"Versus":undefined):null;
  standalonePresence?.changed();return;
 }
 parent.postMessage({type:'wuffbeat-vr-discord-presence',active,...(active?{track:selected?.title,difficulty}: {})},location.origin);
}
function halt(message){
 if(running?.discordStarted)notifyDiscordPlayback(false);
 calibrating=false;autoStart=null;fitVibration='';fitVibrationAttempt++;fitPanel.hide();menu=null;sessionPanel.hide();pawContact=null;
 if(audio.state==='suspended')void audio.resume().catch(()=>{});
 if(running?.source){try{running.source.stop();}catch{}running.source.disconnect();}
 running=null;notifyMenuAudio(false);wipe();stage.position.set(0,0,0);stage.rotation.set(0,0,0);
 say(message??xrHint);refresh();show('WuffbeatVR','LEFT / GOLD    ·    RIGHT / BLUE');
}
$('stop').onclick=()=>{if(session)void session.end().catch(()=>{});else halt();};
function stopPreview(){
 if(running?.mode!=='preview')return;
 if(running.source){try{running.source.stop();}catch{}running.source.disconnect();}
 running=null;wipe();
}
async function startPreview({id,lead=0}={}){
 if(starting||importing||session||(running&&running.mode!=='preview'))return;
 stopPreview();
 const ready=Promise.all([audio.resume(),awaitMenuMusicPause()]);
 void ready.catch(()=>{});
 try{
  if(id&&!await loadTrack(id)){notifyMenuAudio(false);return;}
  if(!selected){notifyMenuAudio(false);return;}
  starting=true;refresh();
  await ready;
  running=makeRun('preview');play(running,undefined,lead);
 }catch(error){halt(error.message);}
 finally{starting=false;refresh();renderVrLibrary();}
}
$('preview').onclick=()=>void startPreview();
$('difficulty').onchange=()=>{
 if(useSongLibrary&&!session&&selected)void startPreview();
};
async function openXR(fitOnly){
 if(!xr||importing||starting||session||(running&&running.mode!=='preview')||(!fitOnly&&(!selected||(roomRequested&&!room?.connected))))return;
 stopPreview();
 starting=true;refresh();
 try{
  notifyMenuAudio(true);
  endMessage='';cameraForXR(true);
  const open=world.enterVR(false);
  if(!fitOnly)void audio.resume().catch(()=>{});
  let timer;
  try{
   await Promise.race([open,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('VR session did not start.')),9000);})]);
  }finally{clearTimeout(timer);}
  session=world.xrSession;
  if(!session)throw Error('The headset did not open an immersive session.');
  const opened=session;
  room?.markSession?.(true);
  opened.addEventListener('end',()=>{if(session===opened){roomPresent=false;room?.setVR(false);room?.markSession?.(false);session=null;cameraForXR(false);halt(endMessage||'VR session ended.');}},{once:true});
  if(fitOnly){
   calibrating=true;autoStart=null;fitSamples=[];
   fitText='Choose a setting, or run Auto Calibrate.';
   running={mode:'fit',centered:false};
   opened.addEventListener('select',handleFitSelect);
   opened.addEventListener('end',()=>opened.removeEventListener('select',handleFitSelect),{once:true});
   say('VR calibration active.');
   return;
  }
  opened.addEventListener('select',handleSessionSelect);
  opened.addEventListener('end',()=>opened.removeEventListener('select',handleSessionSelect),{once:true});
  running=makeRun('xr');sessionStartTime=performance.now();
  menu=room?.role?roomMenu():readyMenu();
  sessionPanel.hide();
  say(room?.role?'Waiting for headset and both controllers…':'In your headset, point at Go to start.');

 }catch(error){
  if(session)await session.end().catch(()=>{});session=null;cameraForXR(false);
  $('webxr-help').open=true;
  halt('Could not start VR: '+error.message);
 }finally{starting=false;refresh();}
}
$('xr').onclick=()=>openXR(false);
$('xr-fit').onclick=()=>openXR(true);
async function detectXR(){
 const help=$('webxr-help');
 if(!window.isSecureContext){
  xrHint='Immersive VR needs a secure connection. Open WuffBeat over HTTPS.';
 }else if(!navigator.xr?.isSessionSupported){
  xrHint='This browser does not offer WebXR. Open WuffBeat in a compatible headset browser.';
 }else{
  try{
   xr=await navigator.xr.isSessionSupported('immersive-vr');
   xrHint=xr?'Headset detected. Ready to enter VR.':'No immersive VR session is available. Connect a headset or open this page in its browser.';
  }catch{xrHint='Could not check WebXR support. Reload, or try the standalone VR page in your headset’s browser.';}
 }
 help.open=!xr;
}
function syncSong() {
 const picker=$('song'), local=picker.querySelector('option[data-local]');
 local?.remove();
 if(selected?.local){
  const option=new Option(selected.title,selected.id);option.dataset.local='';picker.append(option);
 }
 picker.value=selected?.id??'';
}
async function loadTrack(id,{fromSession=null}={}) {
 const track=trackOptions.get(id)??localOptions.get(id);
 if(!track||importing||starting||(!fromSession&&(session||running)))return false;
 if(selected?.id===id)return true;
 importing=true;refresh();renderVrLibrary();say('Loading '+track.title+'…');
 try {
  if(track.local){
   const record=await savedVrTrack(id);
   if(!record)throw Error('This saved VR song is no longer available.');
   const buffer=await audio.decodeAudioData(await record.file.arrayBuffer());
   if(fromSession&&session!==fromSession)return false;
   selected={...track,charts:record.charts,vrCharts:record.vrCharts,manualDifficulty:record.manualDifficulty,buffer};
   if(record.manualDifficulty)$('difficulty').value=record.manualDifficulty;
   say(xrHint);return true;
  }
  const [chartResponse,audioResponse]=await Promise.all([fetch(track.chart),fetch(track.audio)]);
  if(!chartResponse.ok||!audioResponse.ok)throw Error('This track could not load. Try again or pick another track.');
  const charts=await chartResponse.json();
  if(!difficulties.every(d=>sliceChart(charts[sourceDifficulty[d]],{difficulty:d}).length))throw Error('This track has no playable VR chart.');
  const buffer=await audio.decodeAudioData(await audioResponse.arrayBuffer());
  if(fromSession&&session!==fromSession)return false;
  selected={...track,charts,buffer};
  say(xrHint);return true;
 }catch(error){say(error.message);return false;}
 finally{importing=false;syncSong();refresh();renderVrLibrary();}
}
let vrScope='all',vrPage=0,vrPageSize=LIBRARY_PAGE_SIZE;
try{vrPageSize=normalizeLibraryPageSize(localStorage.getItem(LIBRARY_PAGE_SIZE_KEY));}catch{}
const vrSizeChoice=$('vr-library-page-size');
fillLibraryPageSizeOptions(document,vrSizeChoice);
vrSizeChoice.value=String(vrPageSize);
function changeVrLibrarySize(value,persist){
 const size=normalizeLibraryPageSize(value);
 if(size===vrPageSize)return;
 vrPage=Math.floor(vrPage*vrPageSize/size);
 vrPageSize=size;
 vrSizeChoice.value=String(size);
 if(persist)try{localStorage.setItem(LIBRARY_PAGE_SIZE_KEY,String(size));}catch{}
 renderVrLibrary();
}
vrSizeChoice.onchange=()=>changeVrLibrarySize(vrSizeChoice.value,true);
window.addEventListener('storage',event=>{if(event.key===LIBRARY_PAGE_SIZE_KEY)changeVrLibrarySize(event.newValue,false);});
const coverUrls=new Map();
async function syncLocalTracks(){
 if(!useLocalLibrary)return;
 for(const {id,title,addedAt,cover} of await savedVrTracks()){
  if(cover instanceof Blob&&!coverUrls.has(id))coverUrls.set(id,URL.createObjectURL(cover));
  localOptions.set(id,{id,title,addedAt,local:true,cover:coverUrls.get(id)});
 }
 renderVrLibrary();
}
let localUpdates;
try{localUpdates=new BroadcastChannel(VR_LIBRARY_CHANNEL);}catch{}
if(localUpdates&&useLocalLibrary){
 localUpdates.onmessage=()=>void syncLocalTracks().catch(()=>{});
 window.addEventListener('pagehide',e=>{if(!e.persisted){localUpdates.close();for(const url of coverUrls.values())URL.revokeObjectURL(url);}});
}
function renderVrLibrary(){
 if(!useSongLibrary)return;
 const q=$('vr-library-search').value.trim().toLocaleLowerCase();
 const pool=[...(vrScope!=='local'?trackOptions.values():[]),...(vrScope!=='built-in'?localOptions.values():[])].filter(track=>track.title.toLocaleLowerCase().includes(q));
 const size=vrPageSize;
 vrPage=Math.max(0,Math.min(vrPage,Math.ceil(pool.length/size)-1));
 const list=$('vr-library-list'), focus=list.querySelector('button:focus')?.dataset.track;
 list.replaceChildren(...pool.slice(vrPage*size,(vrPage+1)*size).map(track=>{
  const li=document.createElement('li'),button=document.createElement('button'),icon=document.createElement('span'),copy=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small');
  button.type='button';button.className='vr-library-row';button.dataset.track=track.id;button.disabled=importing||starting||Boolean(session);button.setAttribute('aria-pressed',String(selected?.id===track.id));
  icon.className='vr-library-art';icon.setAttribute('aria-hidden','true');icon.textContent=track.local?'♪':'♫';
  if(track.cover){const photo=document.createElement('img');photo.src=track.cover;photo.alt='';photo.loading='lazy';photo.onerror=()=>photo.remove();icon.append(photo);}
  title.textContent=track.title;meta.textContent=track.local?'My songs · VR chart':track.collection||'Default Songs';copy.append(title,meta);button.append(icon,copy);li.append(button);
  button.onclick=()=>void startPreview({id:track.id});
  return li;
 }));
 if(focus)list.querySelector('[data-track="'+CSS.escape(focus)+'"]')?.focus({preventScroll:true});
 $('vr-library-prev').disabled=vrPage===0;$('vr-library-next').disabled=(vrPage+1)*size>=pool.length;
 $('vr-library-count').textContent=pool.length?`${vrPage*size+1}–${Math.min((vrPage+1)*size,pool.length)} of ${pool.length}`:'No songs found';
}
$('vr-library-search').oninput=()=>{vrPage=0;renderVrLibrary();};
$('vr-library-prev').onclick=()=>{vrPage--;renderVrLibrary();};
$('vr-library-next').onclick=()=>{vrPage++;renderVrLibrary();};
for(const button of document.querySelectorAll('[data-vr-scope]'))button.onclick=()=>{
 vrScope=button.dataset.vrScope;vrPage=0;
 for(const other of document.querySelectorAll('[data-vr-scope]'))other.setAttribute('aria-pressed',String(other===button));
 renderVrLibrary();
};
$('song').onchange=()=>void loadTrack($('song').value);
void (async()=>{
 await detectXR();
 if(!importing)say('Loading the WuffBeat track library…');
 try {
  if(embeddedCampaign){
   if(!campaignStage)throw Error('This Collection stage could not load. Return to Collections and try again.');
   trackOptions.set(campaignStage.id,campaignStage);
   $('song').replaceChildren(new Option(campaignStage.title,campaignStage.id));
   await loadTrack(campaignStage.id);
   return;
  }
  const {groups,partial}=await loadCatalog();
  const picker=$('song');
  const placeholder=new Option('Choose a track…','');placeholder.disabled=true;
  picker.replaceChildren(placeholder);
  for(const {label,tracks} of groups){
   const group=document.createElement('optgroup');group.label=label;
   for(const track of tracks){trackOptions.set(track.id,{...track,collection:label});group.append(new Option(track.title,track.id));}
   picker.append(group);
  }
  if(partial){
   $('catalog-note').hidden=false;
   $('catalog-note').textContent='Part of the library did not load. Reload to see all tracks.';
  }
  if(useSongLibrary){
   try{await syncLocalTracks();}
   catch{say('Saved VR songs are not accessible in this browser session.');}
   renderVrLibrary();
  }
  syncSong();refresh();
  if(!selected&&!importing)await loadTrack(trackOptions.has('dog-force')?'dog-force':trackOptions.keys().next().value);
 }catch(error){if(!selected&&!importing)say(error.message);}
 masteryMessage({type:'wuffbeat-vr-import-ready'});
 refresh();
})();
function generate(pcm){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('../runtime/chart-layered-855.js',import.meta.url),{type:'module'});
  const timer=setTimeout(()=>done(Error('Map generation timed out. Try a shorter track.')),180000);
  function done(error,result){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result);}
  worker.onmessage=({data})=>done(data.error?Error(data.error):null,data.charts);
  worker.onerror=event=>done(Error(event.message||'Map generator could not start.'));
  worker.onmessageerror=()=>done(Error('The map generator returned an unreadable chart.'));
  try{worker.postMessage({pcm:pcm.buffer,rate:22050,engine:'layered'},[pcm.buffer]);}catch(error){done(error);}
 });
}
async function generateLocalAudio(file,title=file?.name){
 if(!file||importing||starting||session||running||!useSongLibrary)return false;
 if(/\.(?:osu|osz|pfmap)$/i.test(file.name)){say('Existing osu!mania and .pfmap charts can only be imported into WuffMania. Choose audio to generate VR charts.');return false;}
 importing=true;refresh();say('Decoding local audio…');
 try{
  if(file.size>180*1024*1024)throw Error('Choose an audio file smaller than 180 MB for this preview.');
  const buffer=await audio.decodeAudioData(await file.arrayBuffer());
  if(buffer.duration<2||buffer.duration>900)throw Error('Choose a track between two seconds and fifteen minutes.');
  const rate=22050,context=new OfflineAudioContext(1,Math.ceil(buffer.duration*rate),rate),source=context.createBufferSource();
  source.buffer=buffer;source.connect(context.destination);source.start();
  say('Generating WuffBeat maps and adapting the notes for VR…');
  const charts=await generate((await context.startRendering()).getChannelData(0));
  const vrCharts=Object.fromEntries(difficulties.map(d=>[d,sliceChart(charts?.[sourceDifficulty[d]],{difficulty:d})]));
  if(!Object.values(vrCharts).every(notes=>notes.length))throw Error('Not enough musical notes detected.');
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
  const id='vr-local-'+[...bytes].map(value=>value.toString(16).padStart(2,'0')).join('');
  const storedTitle=String(title||file.name).replace(/\.[a-z0-9]{2,5}$/i,'').trim().slice(0,120)||'Imported song';
  selected={id,title:storedTitle,charts,vrCharts,buffer,local:true};syncSong();
  try{
   const addedAt=Date.now();
   await saveVrTrack({id,title:storedTitle,charts,vrCharts,file,addedAt});
   localOptions.set(id,{id,title:storedTitle,addedAt,local:true});
   const yours=document.querySelector('[data-vr-scope=local]');yours.click();
   $('vr-library-search').value='';renderVrLibrary();
   say('Saved in your WuffbeatVR library. '+xrHint);
  }catch{say('Local VR chart is ready for this session, but could not be saved.');}
  return true;
 }catch(error){say(error.message);return false;}finally{importing=false;$('audio').value='';refresh();}
}
$('regenerate-vr').onclick=()=>{
 if(!embeddedFreePlay||$('regenerate-vr').disabled||!selected)return;
 if(running?.mode==='preview'){stopPreview();notifyMenuAudio(false);}
 masteryMessage({type:'wuffbeat-vr-regenerate',track:{id:selected.id,title:selected.title}});
};
$('audio').onchange=()=>{
 const file=$('audio').files?.[0];
 if(embeddedFreePlay&&file){
  $('audio').value='';
  if(/\.(?:osu|osz|pfmap)$/i.test(file.name)){say('Existing map files can only be imported into WuffMania. Choose audio to generate new charts.');return;}
  masteryMessage({type:'wuffbeat-vr-audio-picked',file});
 }else void generateLocalAudio(file);
};
if(embeddedFreePlay){
 window.addEventListener('message',async event=>{
  if(event.source!==window.parent||event.origin!==location.origin||event.data?.type!=='wuffbeat-vr-open-track'||!(/^[a-z0-9-]{1,80}$/).test(event.data.track))return;
  try{
   const id=event.data.track, local=/^vr-local-[a-f0-9]{64}$/.test(id);
   if(local)await syncLocalTracks();
   const track=(local?localOptions:trackOptions).get(id);
   if(!track)throw Error('This VR song is no longer available.');
   if(running?.mode==='preview'){stopPreview();notifyMenuAudio(false);}
   if(!await loadTrack(id))return;
   $('vr-library-search').value=track.title;
   document.querySelector(local?'[data-vr-scope=local]':'[data-vr-scope=built-in]').click();
  }catch(error){say(error.message);}
 });
}

function center(frame,space){
 const view=frame.getViewerPose(space)?.transform;if(!view)return false;
 const {x,y,z}=view.position,{orientation:q}=view;
 rot.set(q.x,q.y,q.z,q.w);euler.setFromQuaternion(rot,'YXZ');
 stage.position.set(x,y,z);stage.rotation.y=euler.y;stage.updateMatrixWorld(true);return true;
}
const fitScratch=new T.Vector3(),pitchQ=new T.Quaternion(),xAxis=new T.Vector3(1,0,0);
const stageToLocalQ=new T.Quaternion();
// The paw mesh points along +Y; controller forward is -Z.
const pawModelQ=new T.Quaternion().setFromAxisAngle(xAxis,-Math.PI/2);
function readBlades(frame,space){
 const poses=[null,null];wristSamples.fill(null);handInputs.fill(null);
 stage.getWorldQuaternion(stageToLocalQ).invert();
 for(const input of frame.session.inputSources){
  const hand=input.handedness==='left'?0:input.handedness==='right'?1:-1;
  if(hand<0||input.targetRayMode!=='tracked-pointer')continue;
  const pose=chooseHandPose(frame,input,space);
  if(!pose)continue;
  handInputs[hand]=input;
  const {position:p,orientation:q}=pose.transform;
  tmp.set(p.x,p.y,p.z);rot.set(q.x,q.y,q.z,q.w);
  const prefix=hand===0?'left':'right';
  wristSamples[hand]=stage.worldToLocal(fitScratch.copy(tmp)).toArray();
  fitScratch.set(calibration[prefix+'X']/100,calibration[prefix+'Y']/100,-calibration[prefix+'Z']/100).applyQuaternion(rot);
  tmp.add(fitScratch);
  rot.multiply(pitchQ.setFromAxisAngle(xAxis,calibration[prefix+'Pitch']*Math.PI/180));
  tip.set(0,0,-handReach).applyQuaternion(rot).add(tmp);
  stage.worldToLocal(tmp);stage.worldToLocal(tip);
  poses[hand]=[tmp.toArray(),tip.toArray()];
  const paw=blades[hand];
  paw.position.copy(tmp).lerp(tip,.5);
  paw.quaternion.copy(stageToLocalQ).multiply(rot).multiply(pawModelQ);
  
 }
 blades.forEach((blade,i)=>blade.visible=Boolean(poses[i]));
 return poses;
}
function handleFitSelect(event){
 if(!calibrating||!running?.centered)return;
 handlePanelSelect(event,fitPanel,runFitAction);
}
function runFitAction(selected,source){
 if(!calibrating||!running?.centered)return;
 if(selected.type==='rumble'){
  const opened=session,attempt=++fitVibrationAttempt;
  const label=source?.handedness==='left'?'Left':source?.handedness==='right'?'Right':'Controller';
  fitVibration=label+': trigger registered. Testing vibration…';
  let timer;
  const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve('timeout'),1200);});
  void Promise.race([rumble(source,.68,150),deadline]).then(result=>{
   if(session!==opened||!calibrating||attempt!==fitVibrationAttempt)return;
   const description={
    sent:'Pulse sent. Did you feel it?',
    unavailable:'No vibration motor exposed by the browser.',
    rejected:'Browser rejected the pulse.',
    timeout:'No response from the browser.'
   };
   fitVibration=label+': '+description[result];
  }).finally(()=>clearTimeout(timer));
  return;
 }
 if(selected.type==='done'){endMessage='VR calibration saved.';void session.end().catch(()=>{});}
 else if(selected.type==='center'){
  running.centered=false;autoStart=null;fitText='Recentered. Set your fit or run Auto Calibrate.';
 }else if(selected.type==='auto'){
  autoStart=performance.now();fitSamples=[];
  fitText='Hold both paws comfortably in front of you…';
 }else{
  autoStart=null;
  saveFit({...calibration,[selected.name]:calibration[selected.name]+selected.delta});
  fitText='Adjustments saved on this browser.';
 }
}
function drawFit(run,stamp,frame){
 const space=frame&&renderer.xr.getReferenceSpace();
 if(!space)return;
 if(!run.centered)run.centered=center(frame,space);
 if(!run.centered)return;
 readBlades(frame,space);
 fitPanel.mesh.visible=true;
 if(autoStart!==null){
  if(wristSamples.every(Boolean)){
   const hands=wristSamples.map(([x,y,z])=>[x,y,z-.065]);
   fitSamples.push({time:stamp,hands});
   const first=fitSamples[0].time;
   if(stamp-first>=800){
    const next=autoCalibration(fitSamples,calibration);
    if(next){
     saveFit(next);fitText='Auto fit saved. Adjust it here or press Save & Exit.';
    }else fitText='Keep both controllers steady and uncrossed, then retry.';
    autoStart=null;fitSamples=[];
   }
  }else fitSamples=[];
  if(autoStart!==null&&stamp-autoStart>5000){
   autoStart=null;fitText='Both tracked controllers are needed. Try again.';
  }
 }
 fitPanel.draw(calibration,fitText,fitVibration);
 fitPanel.update(frame,space);
 updateTriggers(frame,space,fitPanel,runFitAction);
}
function roomMenu(hint='Point both controllers forward.'){
 return {view:'room',page:0,title:'WuffbeatVR · Private Room',hint};
}
if(roomRequested){
 $('vr-room').hidden=Boolean(groupRole);
 $('audio').closest('.upload').hidden=true;
 $('vr-room-host').disabled=true;$('vr-room-join-pasted').disabled=true;
 const mountOptions=groupRole
  ?import('../beta/quick/lobby-vr.mjs?v=vr-player-panel').then(m=>options=>m.mountGroupVRFrame({...options,role:groupRole}))
  :import('./room-ui.mjs?v=vr-name').then(m=>m.mountVRRoom);
 void mountOptions.then(async mount=>{
  room=await mount({
   async prepare(settings){
    const opened=session;
    if(!opened||running?.mode!=='xr')return false;
    if(selected?.id!==settings.track&&!await loadTrack(settings.track,{fromSession:opened}))return false;
    if(session!==opened)return false;
    $('difficulty').value=settings.difficulty;$('tempo').value=settings.tempo;
    $('arrows').value=settings.arrows;$('gates').checked=settings.gates;
    const centered=running.centered;
    const hint=menu?.hint;
    if(running.discordStarted)notifyDiscordPlayback(false);
    if(running.source){try{running.source.stop();}catch{}running.source.disconnect();}
    wipe();running=makeRun('xr');running.centered=centered;menu=roomMenu(hint);
    await audio.resume();
    return session===opened;
   },
   launch(target){
    if(!session||running?.mode!=='xr')return;
    menu=null;sessionPanel.hide();play(running,target);
   },
   onState(text){if(menu?.view==='room')menu.hint=text;if(groupRole&&!session)say(text);refresh();},
   onLeave(){if(session&&running?.mode==='xr'){endMessage='Returned to track setup.';void session.end().catch(()=>{});}refresh();}
  });
  $('vr-room-host').disabled=false;$('vr-room-join-pasted').disabled=false;refresh();
 }).catch(()=>{
  $('vr-room-status').textContent='The VR room service could not load. Reload to try again, or switch to Free Play.';
 });
}
const pageSize=4;
function readyMenu(title=selected?.title??'Ready to play',hint='Point at Go and press the trigger.'){
 return {view:'ready',page:0,title,hint};
}
function renderMenu(frame,space){
 if(!menu)return;
 sessionPanel.mesh.visible=true;
 let rows=[];
 if(menu.view==='room'){
  if(room?.role==='host'&&roomPresent)rows.push({label:'Start Room Track',primary:true,action:{type:'roomStart'}});
  rows.push({label:'Back to room setup',action:{type:'exit'}});
 }else if(menu.view==='songs'){
  const tracks=[...trackOptions.values(),...localOptions.values()];
  rows=tracks.slice(menu.page*pageSize,(menu.page+1)*pageSize).map(track=>({
   label:track.title,action:{type:'song',id:track.id}
  }));
  if(menu.page>0)rows.push({label:'‹ Previous page',action:{type:'page',delta:-1}});
  if((menu.page+1)*pageSize<tracks.length)rows.push({label:'Next page ›',action:{type:'page',delta:1}});
  rows.push({label:'Back',action:{type:'back'}});
 }else if(menu.view==='options'){
  const option=(id,label)=>({label,action:{type:'option',id}});
  const shown=id=>$(id).selectedOptions[0]?.textContent??'';
  const percent=$('note-speed').value;
  rows=[
   option('slower',`−  Note Speed · ${percent}%`),option('faster',`+  Note Speed · ${percent}%`),
   option('difficulty','Difficulty · '+shown('difficulty')),option('tempo','Song Speed · '+shown('tempo')),
   option('arrows','Arrows · '+shown('arrows')),option('gates','Agility Gates · '+($('gates').checked?'On':'Off')),
   option('haptics','Controller Vibration · '+($('haptics').checked?'On':'Off')),
   {label:'Back',action:{type:'back'}}
  ];
 }else{
  rows=[
   {label:menu.view==='paused'?'Resume':'Go',primary:true,action:{type:'go'}},
   {label:'Restart track',action:{type:'restart'}},
   {label:'Change song',action:{type:'songs'}},
   {label:'Options',action:{type:'options'}},
   {label:'Back to track setup',action:{type:'exit'}}
  ];
  if(menu.view==='ready')rows.splice(1,1);
  if(embeddedCampaign)rows=rows.filter(row=>row.action.type!=='songs');
 }
 if(embeddedCampaign&&menu.view==='options')rows=rows.filter(row=>!['difficulty','tempo','arrows','gates'].includes(row.action.id));
 const title=menu.view==='songs'?'Choose a song':menu.view==='options'?'Options':menu.title;
 const hint=menu.view==='options'?'Speed and chart options apply when you start or restart a track.':menu.hint;
 sessionPanel.draw(title,hint,menuBusy?[]:rows);
 if(frame)sessionPanel.update(frame,space);
}
function reopenSong(){
 const previous=running;
 const oldSource=previous?.source;
 if(oldSource){try{oldSource.stop();}catch{}oldSource.disconnect();}
 wipe();
 running=makeRun('xr');
 running.centered=previous?.centered;
 sessionStartTime=performance.now();menu=null;sessionPanel.hide();
}
async function togglePause(){
 if(room?.role||!running||running.mode!=='xr'||!running.source||menuBusy)return;
 if(menu&&menu.view!=='paused')return;
 menuBusy=true;
 try{
  if(menu?.view==='paused'){
   await audio.resume();
   if(running)running.last=0;
   menu=null;sessionPanel.hide();say('VR session active.');
  }else{
   await audio.suspend();
   if(session&&running){previousBlade.fill(null);menu={view:'paused',page:0,title:'Paused',hint:'Point at a button and press the trigger.'};say('Paused in VR.');}
  }
 }finally{menuBusy=false;}
}
function handleSessionSelect(event){
 if(!menu||menuBusy)return;
 renderMenu();
 handlePanelSelect(event,sessionPanel,runMenuAction);
}
function handlePanelSelect(event,panel,activate){
 const source=event.inputSource;
 if(!source||fallbackPress.get(source)?.pending||performance.now()-(fallbackPress.get(source)?.released??-Infinity)<100)return;
 const frame=event.frame??world.frame;
 const space=renderer.xr.getReferenceSpace();
 const action=panel.select(frame,source,space);
 if(!action)return;
 nativePress.set(source,performance.now());
 void activate(action,source);
}
function updateTriggers(frame,space,panel=menu&&!menuBusy?sessionPanel:null,activate=runMenuAction){
 for(const source of frame.session.inputSources){
  const down=source.gamepad?.mapping==='xr-standard'&&source.gamepad.buttons[0]?.pressed===true;
  const edge=down&&!triggerHeld.get(source);triggerHeld.set(source,down);
  if(!down&&fallbackPress.get(source)?.pending)fallbackPress.set(source,{released:performance.now()});
  if(!edge||!panel||performance.now()-(nativePress.get(source)??-Infinity)<100)continue;
  const action=panel.select(frame,source,space);
  if(!action)continue;
  fallbackPress.set(source,{pending:true});void activate(action,source);
 }
}
async function runMenuAction(selectedAction){
 if(!menu||menuBusy)return;
 const {type,id}=selectedAction;
 if(type==='roomStart'){
  if(!roomPresent||!room?.connected||room.role!=='host'||!trackOptions.has(selected?.id))return;
  await room.start({track:selected.id,difficulty:$('difficulty').value,tempo:$('tempo').value,
   arrows:$('arrows').value,gates:$('gates').checked});return;
 }
 if(type==='exit'){endMessage='Returned to track setup.';try{await session?.end();}catch{}return;}
 if(type==='page'){menu.page+=selectedAction.delta;return;}
 if(type==='back'){menu.view=menu.returnView;return;}
 if(type==='songs'||type==='options'){menu.returnView=menu.view;menu.view=type;menu.page=0;return;}
 if(type==='option'){
  if(id==='slower'||id==='faster')updateNoteSpeed(Number($('note-speed').value)+(id==='slower'?-5:5));
  else if(id==='gates'||id==='haptics'){
   $(id).checked=!$(id).checked;$(id).dispatchEvent(new Event('change'));
  }else if(id==='difficulty'||id==='tempo'||id==='arrows'){
   const control=$(id);control.selectedIndex=(control.selectedIndex+1)%control.options.length;
   control.dispatchEvent(new Event('change'));
  }
  return;
 }
 if(type==='go'&&menu.view==='paused'){await togglePause();return;}
 menuBusy=true;
 try{
  if(type==='song'){
   const activeSession=session;
   menu.hint='Loading song…';
   const ok=await loadTrack(selectedAction.id,{fromSession:activeSession});
   if(!ok||session!==activeSession){if(menu)menu.hint='Could not load that song. Pick another.';return;}
   menu={...readyMenu(),returnView:'ready'};
   return;
  }
  if(type!=='go'&&type!=='restart')return;
  await Promise.all([audio.resume(),awaitMenuMusicPause()]);
  if(session)reopenSong();
 }catch(error){
  if(menu)menu.hint='Could not start the track. Try again.';
 }finally{menuBusy=false;}
}
function pausePressed(frame){
 for(const input of frame.session.inputSources){
  const gamepad=input.gamepad;
  if(!gamepad||gamepad.mapping!=='xr-standard')continue;
  const down=gamepad.buttons[3]?.pressed===true;
  const edge=down&&!buttonHeld.get(input);buttonHeld.set(input,down);
  if(edge)void togglePause().catch(()=>{});
 }
}
function pawFeedback(poses){
 const distance=poses?.every(Boolean)?Math.hypot(...poses[0][0].map((x,i)=>x-poses[1][0][i])):Infinity;
 pawContact=contactPulse(pawContact,distance);
 if(pawContact.pulse&&$('haptics').checked){
  rumble(handInputs[0],.29,35);rumble(handInputs[1],.29,35);
 }
}
function step(stamp,frame){
 animateFlights();
 const run=running;
 if(run?.mode==='fit'){drawFit(run,stamp,frame);return;}
 if(run){
  let poses=null;
  if(run.mode==='xr'&&frame){
   const space=renderer.xr.getReferenceSpace();
   if(space&&!run.centered)run.centered=center(frame,space);
   if(run.centered)poses=readBlades(frame,space);
   pausePressed(frame);
   pawFeedback(poses);
   if(room?.role&&!roomPresent&&poses?.every(Boolean)){
    roomPresent=true;room.setVR(true);
    if(room.role==='host'&&menu?.view==='room')menu.hint='Press Start Room Track. We’ll wait for your guest.';
   }
   if(menu){if(run.centered)renderMenu(frame,space);updateTriggers(frame,space);return;}
   updateTriggers(frame,space);
   if(!run.source){
    if(poses?.every(Boolean))play(run);
    else if(stamp-sessionStartTime>30000){endMessage='Both motion controllers are required.';void session?.end().catch(()=>{});}
    else show('Ready when you are','Point both controllers forward');
   }
  }
  if(run.source){
   if(menuBusy)return;
   const now=audio.currentTime-run.start,dt=(stamp-run.last)/1000;run.last=stamp;
   if(run.mode==='xr'&&now>=0&&!run.discordStarted){run.discordStarted=true;notifyDiscordPlayback(true);}
   drawGates(run,now,frame,poses,dt);
   while(run.cursor<run.notes.length&&run.notes[run.cursor].t<=now+run.noteHorizon){
    const note=run.notes[run.cursor++];
    if(note.t<now-timingWindow){run.combo=0;run.misses++;continue;}
    const item=pool[note.hand].pop()??makeTarget(note.hand);item.root.visible=true;
    item.icon.rotation.z=Math.atan2(-note.dx,note.dy);
    item.icon.visible=run.modifiers.arrows!=='free';
    active.push({note,item});
   }
   for(let i=active.length-1;i>=0;i--){
    const entry=active[i],{note,item}=entry;
    if(run.modifiers.arrows==='fade')item.icon.visible=note.t-now>.38;
    item.root.position.set(note.x,note.y,noteDepth(note.t,now,note.depth,run.noteSpeed));
    const hit=now>=0&&poses&&validCut(note,note.hand,now,previousBlade[note.hand],poses[note.hand],dt,run.noteSpeed);
    if(hit||now>note.t+timingWindow){release(entry);active.splice(i,1);
     if(hit){run.hits++;run.combo++;collect(note);if($('haptics').checked)rumble(handInputs[note.hand],.43,42);}else{run.misses++;run.combo=0;}}
   }
   for(let i=0;i<2;i++)previousBlade[i]=poses?.[i]??null;
   if(now<0)show(String(Math.ceil(-now)),'LEFT / GOLD    ·    RIGHT / BLUE');
   else if(now>=selected.buffer.duration/run.modifiers.rate+.25){
    const summary=run.mode==='preview'?'Preview complete.':`Track complete. ${run.hits}/${run.notes.length} kibble hits.${run.gates.length?' Gates avoided: '+(run.gates.length-run.gateMisses)+'/'+run.gates.length+'.':''}`;
    if(session){
     if(campaignStage&&run.collectionAttempt&&selected.id===campaignStage.id){
      const won=run.hits/run.notes.length>=.75;
      parent.postMessage({type:'wuffbeat-vr-collection-result',token:campaignStage.token,stage:campaignStage.id,
       difficulty:campaignStage.difficulty,attempt:run.collectionAttempt,hit:run.hits,notes:run.notes.length},location.origin);
      say(won?'Stage cleared. Leave VR and return to Collections for the next stage.':'Stage not cleared. Reach 75% to unlock the next stage.');
     }
     if(run.mastery)masteryMessage({type:'wuffbeat-vr-mastery-finish',token:run.mastery.token,hits:run.hits,notes:run.notes.length});
     if(run.discordStarted){notifyDiscordPlayback(false);run.discordStarted=false;}
     const old=running.source;old.disconnect();running.source=null;wipe();
     const collectionWon=Boolean(run.collectionAttempt)&&run.hits/run.notes.length>=.75;
     const collectionTitle=run.collectionAttempt?(collectionWon?'Collection stage cleared':'Collection stage not cleared'):'Track complete';
     const collectionHint=run.collectionAttempt?summary+(collectionWon?' Return to Collections for the next stage.':' Reach 75% to unlock the next stage.'):summary;
     menu=room?.role?roomMenu(summary):readyMenu(collectionTitle,collectionHint);
    }else halt(summary);
   }else if(run.mode==='preview')show('TRACK PREVIEW','LEFT / GOLD    ·    RIGHT / BLUE');
   else show(`${run.combo} COMBO`,`${run.hits} HIT   ·   ${run.misses} MISSED`);
  }
 }
}
AFRAME.registerComponent('wuffbeat-kibble-loop',{tick(){step(performance.now(),world.frame);}});
world.setAttribute('wuffbeat-kibble-loop','');
refresh();
