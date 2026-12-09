import * as T from './vendor/three.module.js';
import {loadCatalog,difficulties,sourceDifficulty} from './catalog.mjs?v=2';
import {sliceChart,noteDepth,validCut,timingWindow} from './chart.mjs?v=2';

const $=id=>document.getElementById(id);
const say=text=>$('status').textContent=text;
const colors=[0x71c8ff,0xffcb76];
const audio=new AudioContext(), master=audio.createGain();
master.gain.value=.65;master.connect(audio.destination);
const scene=new T.Scene();
scene.background=new T.Color(0x0d1b20);
scene.fog=new T.Fog(0x0d1b20,5,16);
const stage=new T.Group();scene.add(stage);
const camera=new T.PerspectiveCamera(54,1,.03,30);
camera.position.set(0,.27,1.42);camera.lookAt(0,-.35,-3);
const compat=new URLSearchParams(location.search).has('c');
let renderer;
try{
 const Renderer=compat?T.WebGL1Renderer:T.WebGLRenderer;
 renderer=new Renderer({antialias:!compat,powerPreference:'high-performance'});
}
catch(error){say('WebGL is unavailable. Try another browser or enable hardware acceleration.');throw error;}
renderer.xr.enabled=true;
renderer.xr.setReferenceSpaceType('local');
renderer.xr.setFramebufferScaleFactor(compat?1:.85);
if(compat){
 renderer.xr.setFoveation(0);
 $('render-mode').hidden=false;
}
$('stage').append(renderer.domElement);
const size=()=>{if(renderer.xr.isPresenting)return;const {clientWidth:w,clientHeight:h}=$('stage');if(!w||!h)return;
renderer.setPixelRatio(Math.min(1.5,devicePixelRatio));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();};
new ResizeObserver(size).observe($('stage'));size();
const mat=color=>new T.MeshBasicMaterial({color});
const rect=new T.BoxGeometry(1,1,1);
function box(color,x,y,z,w,h,d){
 const mesh=new T.Mesh(rect,mat(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);stage.add(mesh);return mesh;
}
for(const x of [-.72,-.36,0,.36,.72])box(x===0?0x3e625e:0x274946,x,-.92,-4,.018,.02,8);
for(let z=-.8;z>-8;z-=.75)box(0x203a40,0,-.925,z,1.44,.012,.016);
box(0x94bea8,0,-.91,-.9,1.45,.013,.055);
const canvas=document.createElement('canvas');canvas.width=768;canvas.height=144;
const context=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
const sign=new T.Mesh(new T.PlaneGeometry(1.18,.221),new T.MeshBasicMaterial({map:texture,transparent:true}));
sign.position.set(0,.29,-2.16);stage.add(sign);
let signText='';
function show(text,sub=''){
 const key=text+'|'+sub;if(signText===key)return;signText=key;
 context.clearRect(0,0,768,144);context.fillStyle='#132323';context.fillRect(0,0,768,144);
 context.textAlign='center';context.fillStyle='#c1e0cf';context.font='700 36px system-ui';context.fillText(text,384,62);
 context.fillStyle='#ebcc8d';context.font='24px system-ui';context.fillText(sub,384,108);texture.needsUpdate=true;
}
show('VR SLICE LAB','LEFT / BLUE    ·    RIGHT / GOLD');
const arrow=new T.Shape();
arrow.moveTo(-.055,-.035);arrow.lineTo(-.021,-.035);arrow.lineTo(-.021,-.084);arrow.lineTo(.021,-.084);
arrow.lineTo(.021,-.035);arrow.lineTo(.055,-.035);arrow.lineTo(0,.058);arrow.closePath();
const arrowGeometry=new T.ShapeGeometry(arrow);
const pool=[[],[]], noteMaterials=colors.map(mat), face=mat(0x101c23);
function makeTarget(hand){
 const root=new T.Group(), block=new T.Mesh(rect,noteMaterials[hand]);block.scale.set(.222,.222,.158);root.add(block);
 const icon=new T.Mesh(arrowGeometry,face);icon.position.z=.081;root.add(icon);
 stage.add(root);return {root,icon};
}
const blades=colors.map(color=>{
 const blade=new T.Mesh(new T.CylinderGeometry(.012,.018,1,6),mat(color));blade.visible=false;stage.add(blade);return blade;
});
const active=[], tmp=new T.Vector3(), tip=new T.Vector3(), direction=new T.Vector3(), yAxis=new T.Vector3(0,1,0);
const euler=new T.Euler(0,0,0,'YXZ'), rot=new T.Quaternion(), previousBlade=[null,null];
const trackOptions = new Map();
let selected, running, session, starting=false, importing=false, xr=false, xrHint='';
let sessionStartTime=0,endMessage='';
function refresh(){
 $('xr').disabled=!xr||!selected||importing||starting||Boolean(running||session);
 $('preview').disabled=!selected||importing||starting||Boolean(running||session);
 $('audio').disabled=importing||starting||Boolean(running||session);$('difficulty').disabled=$('audio').disabled;
 $('song').disabled=!trackOptions.size||$('audio').disabled;
 $('stop').disabled=!running&&!session;
}
function release(view){view.item.root.visible=false;pool[view.note.hand].push(view.item);}
function wipe(){
 while(active.length)release(active.pop());
 previousBlade.fill(null);blades.forEach(x=>x.visible=false);
}
function makeRun(mode){
 const difficulty=$('difficulty').value;
 const notes=sliceChart(selected.charts[sourceDifficulty[difficulty]],{difficulty});
 if(!notes.length)throw Error('No playable notes in this difficulty.');
 return {mode,notes,cursor:0,combo:0,hits:0,misses:0,source:null,start:0,last:0,centered:false};
}
function play(run){
 const source=audio.createBufferSource();source.buffer=selected.buffer;source.connect(master);
 run.start=audio.currentTime+3;source.start(run.start);run.source=source;
 say(run.mode==='xr'?'VR session active.':'Preview only. Enter VR to play.');refresh();
}
function halt(message){
 if(running?.source){try{running.source.stop();}catch{}running.source.disconnect();}
 running=null;wipe();stage.position.set(0,0,0);stage.rotation.set(0,0,0);
 say(message??xrHint);refresh();show('VR SLICE LAB','LEFT / BLUE    ·    RIGHT / GOLD');
}
$('stop').onclick=()=>{if(session)void session.end().catch(()=>{});else halt();};
$('preview').onclick=async()=>{
 if(running||starting||!selected)return;
 starting=true;refresh();
 try{await audio.resume(); running=makeRun('preview');play(running);}
 catch(error){halt(error.message);}finally{starting=false;refresh();}
};
$('xr').onclick=async()=>{
 if(!xr||starting||running||!selected)return;
 starting=true;refresh();
 try{
  const open=navigator.xr.requestSession('immersive-vr');
  void audio.resume().catch(()=>{});
  endMessage='';session=await open;
  const opened=session;
  opened.addEventListener('end',()=>{if(session===opened){session=null;halt(endMessage||'VR session ended.');size();}},{once:true});
  await renderer.xr.setSession(opened);
  if(session!==opened)return;
  await audio.resume();
  running=makeRun('xr');sessionStartTime=performance.now();
  say('Waiting for headset and both controllers…');
 }catch(error){
  if(session)await session.end().catch(()=>{});session=null;
  halt('Could not start VR: '+error.message);
 }finally{starting=false;refresh();}
};
async function detectXR(){
 try{xr=Boolean(await navigator.xr?.isSessionSupported('immersive-vr'));}catch{}
 xrHint=xr?'Headset detected. Ready to enter VR.':'No immersive WebXR session available. You can still watch the track preview.';
}
function syncSong() {
 const picker=$('song'), local=picker.querySelector('option[data-local]');
 local?.remove();
 if(selected?.id==='local'){
  const option=new Option(selected.title,'local');option.dataset.local='';picker.append(option);
 }
 picker.value=selected?.id??'';
}
async function loadTrack(id) {
 const track=trackOptions.get(id);
 if(!track||importing||starting||session||running)return;
 if(selected?.id===id)return;
 importing=true;refresh();say('Loading '+track.title+'…');
 try {
  const [chartResponse,audioResponse]=await Promise.all([fetch(track.chart),fetch(track.audio)]);
  if(!chartResponse.ok||!audioResponse.ok)throw Error('This track could not load. Try again or pick another track.');
  const charts=await chartResponse.json();
  if(!difficulties.every(d=>sliceChart(charts[sourceDifficulty[d]],{difficulty:d}).length))throw Error('This track has no playable VR chart.');
  const buffer=await audio.decodeAudioData(await audioResponse.arrayBuffer());
  selected={...track,charts,buffer};
  say(xrHint);
 }catch(error){say(error.message);}
 finally{importing=false;syncSong();refresh();}
}
$('song').onchange=()=>void loadTrack($('song').value);
void (async()=>{
 await detectXR();
 if(!importing)say('Loading the WuffBeat track library…');
 try {
  const {groups,partial}=await loadCatalog();
  const picker=$('song');
  const placeholder=new Option('Choose a track…','');placeholder.disabled=true;
  picker.replaceChildren(placeholder);
  for(const {label,tracks} of groups){
   const group=document.createElement('optgroup');group.label=label;
   for(const track of tracks){trackOptions.set(track.id,track);group.append(new Option(track.title,track.id));}
   picker.append(group);
  }
  if(partial){
   $('catalog-note').hidden=false;
   $('catalog-note').textContent='Part of the library did not load. Reload to see all tracks.';
  }
  syncSong();refresh();
  if(!selected&&!importing)await loadTrack(trackOptions.has('dog-force')?'dog-force':trackOptions.keys().next().value);
 }catch(error){if(!selected&&!importing)say(error.message);}
 refresh();
})();
function generate(pcm){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('../runtime/chart-taps-851.js',import.meta.url),{type:'module'});
  const timer=setTimeout(()=>done(Error('Map generation timed out. Try a shorter track.')),180000);
  function done(error,result){clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(result);}
  worker.onmessage=({data})=>done(data.error?Error(data.error):null,data.charts);
  worker.onerror=event=>done(Error(event.message||'Map generator could not start.'));
  worker.onmessageerror=()=>done(Error('The map generator returned an unreadable chart.'));
  try{worker.postMessage({pcm:pcm.buffer,rate:22050,engine:'exp3'},[pcm.buffer]);}catch(error){done(error);}
 });
}
$('audio').onchange=async()=>{
 const file=$('audio').files?.[0];if(!file||importing||starting||session||running)return;
 importing=true;refresh();say('Decoding local audio…');
 try{
  if(file.size>180*1024*1024)throw Error('Choose an audio file smaller than 180 MB for this preview.');
  const buffer=await audio.decodeAudioData(await file.arrayBuffer());
  if(buffer.duration<2||buffer.duration>900)throw Error('Choose a track between two seconds and fifteen minutes.');
  const rate=22050,context=new OfflineAudioContext(1,Math.ceil(buffer.duration*rate),rate),source=context.createBufferSource();
  source.buffer=buffer;source.connect(context.destination);source.start();
  say('Generating WuffBeat maps and adapting the notes for VR…');
  const charts=await generate((await context.startRendering()).getChannelData(0));
  if(!difficulties.every(d=>charts?.[sourceDifficulty[d]]?.notes?.length))throw Error('Not enough musical notes detected.');
  selected={id:'local',title:file.name,charts,buffer};syncSong();
  say('Local chart is ready. '+xrHint);
 }catch(error){say(error.message);}finally{importing=false;$('audio').value='';refresh();}
};
function center(frame,space){
 const view=frame.getViewerPose(space)?.transform;if(!view)return false;
 const {x,y,z}=view.position,{orientation:q}=view;
 rot.set(q.x,q.y,q.z,q.w);euler.setFromQuaternion(rot,'YXZ');
 stage.position.set(x,y,z);stage.rotation.y=euler.y;stage.updateMatrixWorld(true);return true;
}
function readBlades(frame,space){
 const poses=[null,null];
 for(const input of frame.session.inputSources){
  const hand=input.handedness==='left'?0:input.handedness==='right'?1:-1;
  if(hand<0||input.targetRayMode!=='tracked-pointer')continue;
  const pose=frame.getPose(input.targetRaySpace,space);
  if(!pose||pose.emulatedPosition)continue;
  const {position:p,orientation:q}=pose.transform;
  tmp.set(p.x,p.y,p.z);rot.set(q.x,q.y,q.z,q.w);tip.set(0,0,-.62).applyQuaternion(rot).add(tmp);
  stage.worldToLocal(tmp);stage.worldToLocal(tip);
  poses[hand]=[tmp.toArray(),tip.toArray()];
  direction.copy(tip).sub(tmp);
  blades[hand].position.copy(tmp).lerp(tip,.5);blades[hand].quaternion.setFromUnitVectors(yAxis,direction.normalize());
  blades[hand].scale.y=.62;
 }
 blades.forEach((blade,i)=>blade.visible=Boolean(poses[i]));
 return poses;
}
renderer.setAnimationLoop((stamp,frame)=>{
 const run=running;
 if(run){
  let poses=null;
  if(run.mode==='xr'&&frame){
   const space=renderer.xr.getReferenceSpace();
   if(space&&!run.centered)run.centered=center(frame,space);
   if(run.centered)poses=readBlades(frame,space);
   if(!run.source){
    if(poses?.every(Boolean))play(run);
    else if(stamp-sessionStartTime>30000){endMessage='Both motion controllers are required.';void session?.end().catch(()=>{});}
    else show('Ready when you are','Point both controllers forward');
   }
  }
  if(run.source){
   const now=audio.currentTime-run.start,dt=(stamp-run.last)/1000;run.last=stamp;
   while(run.cursor<run.notes.length&&run.notes[run.cursor].t<=now+2.35){
    const note=run.notes[run.cursor++];
    if(note.t<now-timingWindow){run.combo=0;run.misses++;continue;}
    const item=pool[note.hand].pop()??makeTarget(note.hand);item.root.visible=true;
    item.icon.rotation.z=note.dy>0?0:Math.PI;
    active.push({note,item});
   }
   for(let i=active.length-1;i>=0;i--){
    const entry=active[i],{note,item}=entry;
    item.root.position.set(note.x,note.y,noteDepth(note.t,now));
    const hit=now>=0&&poses&&validCut(note,note.hand,now,previousBlade[note.hand],poses[note.hand],dt);
    if(hit||now>note.t+timingWindow){release(entry);active.splice(i,1);
     if(hit){run.hits++;run.combo++;}else{run.misses++;run.combo=0;}}
   }
   for(let i=0;i<2;i++)previousBlade[i]=poses?.[i]??null;
   if(now<0)show(String(Math.ceil(-now)),'LEFT / BLUE    ·    RIGHT / GOLD');
   else if(now>=selected.buffer.duration+.25){
    const summary=run.mode==='preview'?'Preview complete.':`Track complete. ${run.hits}/${run.notes.length} notes sliced.`;
    running=null;wipe();
    if(session){endMessage=summary;void session.end().catch(()=>halt(summary));}
    else halt(summary);
   }else if(run.mode==='preview')show('TRACK PREVIEW','LEFT / BLUE    ·    RIGHT / GOLD');
   else show(`${run.combo} COMBO`,`${run.hits} SLICED   ·   ${run.misses} MISSED`);
  }
 }
 renderer.render(scene,camera);
});
refresh();
