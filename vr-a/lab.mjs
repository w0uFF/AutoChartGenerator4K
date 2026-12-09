import {loadCatalog,difficulties,sourceDifficulty} from './catalog.mjs?v=2';
import {sliceChart,noteDepth,validCut,timingWindow} from './chart.mjs?v=2';

import {dogs,pickDog} from './dogs.mjs';
import {vrModifiers,previewNotes} from './modifiers.mjs';

const $=id=>document.getElementById(id);
const say=text=>$('status').textContent=text;
const colors=[0x71c8ff,0xffcb76];
const audio=new AudioContext(), master=audio.createGain();
master.gain.value=.65;master.connect(audio.destination);
const world=$('world');
if(!window.AFRAME){say('The VR renderer did not load. Reload to try again.');throw Error('Missing A-Frame.');}
const T=AFRAME.THREE;
if(!world.hasLoaded)await new Promise(resolve=>world.addEventListener('loaded',resolve,{once:true}));
const renderer=world.renderer;
const stage=new T.Group();
const cameraRig=$('camera-rig');
function cameraForXR(on){cameraRig.object3D.position.set(0,on?0:.27,on?0:1.42);}
world.object3D.add(stage);
world.object3D.fog=new T.Fog(0x162c38,6,20);
const mat=color=>new T.MeshBasicMaterial({color});
const shaded=color=>new T.MeshLambertMaterial({color});
const fill=new T.HemisphereLight(0xb7d4e4,0x645045,1.18);world.object3D.add(fill);
const rim=new T.DirectionalLight(0xf0c89d,1.2);rim.position.set(-5,5,-2);world.object3D.add(rim);
const rect=new T.BoxGeometry(1,1,1);
function box(color,x,y,z,w,h,d){
 const mesh=new T.Mesh(rect,mat(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);stage.add(mesh);return mesh;
}
for(const x of [-.72,-.36,0,.36,.72])box(x===0?0x3e625e:0x274946,x,-.92,-4,.018,.02,8);
for(let z=-.8;z>-8;z-=.75)box(0x203a40,0,-.925,z,1.44,.012,.016);
box(0x94bea8,0,-.91,-.9,1.45,.013,.055);
box(0x584535,0,-.98,-6,2.1,.10,12);
box(0x233d30,0,-1.05,-9,30,.14,28);
const moon=new T.Mesh(new T.SphereGeometry(.48,16,10),mat(0xffdfaa));
moon.position.set(1.9,2.2,-10);stage.add(moon);
for(let i=0;i<14;i++){
 const side=i%2?-1:1;
 const x=side*(1.9+(i%3)*.65),z=-2.6-i*.86;
 const trunk=new T.Mesh(new T.CylinderGeometry(.075,.12,1,6),shaded(0x4e3a32));
 trunk.position.set(x,-.48,z);stage.add(trunk);
 const canopy=new T.Mesh(new T.ConeGeometry(.52,1.55,7),shaded(i%3?0x2d594d:0x355f50));
 canopy.position.set(x,.49,z);stage.add(canopy);
}
const starPositions=[];
for(let i=0;i<60;i++)starPositions.push(Math.sin(i*3.13)*18,1.95+(i*19%41)*.20,-17);
const stars=new T.BufferGeometry();
stars.setAttribute('position',new T.Float32BufferAttribute(starPositions,3));
stage.add(new T.Points(stars,new T.PointsMaterial({color:0xc2d6d7,size:.033,fog:false})));
for(const side of [-1,1]){
 for(const depth of [-4,-7.3]){
  box(0x544237,side*1.35,-.10,depth,.065,1.6,.065);
  box(0xffcf88,side*1.35,.67,depth,.16,.17,.16);
  box(0x342b2a,side*1.35,.781,depth,.25,.045,.25);
 }
 const bowlProfile=[[0,0],[.23,0],[.28,.13],[.28,.16],[.24,.16],[.20,.04],[0,.04]];
 const bowl=new T.Mesh(new T.LatheGeometry(bowlProfile.map(([x,y])=>new T.Vector2(x,y)),16),shaded(0xa6a09a));
 bowl.position.set(side*1.12,-.91,-2.25);stage.add(bowl);
}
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
show('KIBBLE RUN','LEFT / BLUE    ·    RIGHT / GOLD');
const arrow=new T.Shape();
arrow.moveTo(-.055,-.035);arrow.lineTo(-.021,-.035);arrow.lineTo(-.021,-.084);arrow.lineTo(.021,-.084);
arrow.lineTo(.021,-.035);arrow.lineTo(.055,-.035);arrow.lineTo(0,.058);arrow.closePath();
const arrowGeometry=new T.ShapeGeometry(arrow);
const pool=[[],[]], noteMaterials=colors.map(mat), face=mat(0xfff6df);
const nugget=new T.IcosahedronGeometry(.14,1);
function makeTarget(hand){
 const root=new T.Group(), block=new T.Mesh(nugget,noteMaterials[hand]);block.scale.set(1,.86,.64);root.add(block);
 const icon=new T.Mesh(arrowGeometry,face);icon.position.z=.101;root.add(icon);
 stage.add(root);return {root,icon};
}
const pawMaterials=[];
const blades=colors.map(color=>{
 const blade=new T.Group(), pawGeo=new T.SphereGeometry(1,12,8);
 const coat=shaded(0x302725),toeMaterial=shaded(0xb67844);
 pawMaterials.push({coat,toeMaterial});
 const pad=new T.Mesh(pawGeo,coat);pad.scale.set(.064,.091,.053);blade.add(pad);
 for(let i=0;i<4;i++){const toe=new T.Mesh(pawGeo,toeMaterial);toe.scale.set(.019,.032,.031);toe.position.set((i-1.5)*.032,.065,0);blade.add(toe);}
 const marker=new T.Mesh(pawGeo,mat(color));marker.scale.set(.06,.018,.052);marker.position.y=-.062;blade.add(marker);
 blade.visible=false;stage.add(blade);return blade;
});
for(const [id,dog] of Object.entries(dogs))$('dog').append(new Option(dog.name,id));
$('dog').value='brahtan';
function applyDog(id){
 const dog=pickDog(id);
 for(const {coat,toeMaterial} of pawMaterials){coat.color.setHex(dog.coat);toeMaterial.color.setHex(dog.toe);}
}
function parkPaws(){
 for(const [i,paw] of blades.entries()){
  paw.position.set(i===0?-.41:.41,-.49,-.50);
  paw.quaternion.identity();paw.visible=true;
 }
}
parkPaws();
$('dog').onchange=()=>{if($('dog').value!=='random')applyDog($('dog').value);};
const kibbleFlight=[];
const looseKibble=new T.IcosahedronGeometry(.043,1);
const snacks=colors.map(mat);
function collect(note){
 const mesh=new T.Mesh(looseKibble,snacks[note.hand]);stage.add(mesh);
 const from=new T.Vector3(note.x,note.y,-.92);
 const to=new T.Vector3(note.hand===0?-1.12:1.12,-.78,-2.25);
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
 $('dog').disabled=$('tempo').disabled=$('arrows').disabled=$('audio').disabled;
 $('stop').disabled=!running&&!session;
}
function release(view){view.item.root.visible=false;pool[view.note.hand].push(view.item);}
function wipe(){
 while(active.length)release(active.pop());
 previousBlade.fill(null);
 for(const {mesh} of kibbleFlight)stage.remove(mesh);kibbleFlight.length=0;
 parkPaws();
}
function makeRun(mode){
 const difficulty=$('difficulty').value;
 const modifiers=vrModifiers($('tempo').value,$('arrows').value);
 const notes=previewNotes(sliceChart(selected.charts[sourceDifficulty[difficulty]],{difficulty}),modifiers);
 if(!notes.length)throw Error('No playable notes in this difficulty.');
 applyDog($('dog').value);
 return {mode,notes,modifiers,cursor:0,combo:0,hits:0,misses:0,source:null,start:0,last:0,centered:false};
}
function play(run){
 const source=audio.createBufferSource();source.buffer=selected.buffer;source.playbackRate.value=run.modifiers.rate;source.connect(master);
 run.start=audio.currentTime+3;source.start(run.start);run.source=source;
 say(run.mode==='xr'?'VR session active.':'Preview only. Enter VR to play.');refresh();
}
function halt(message){
 if(running?.source){try{running.source.stop();}catch{}running.source.disconnect();}
 running=null;wipe();stage.position.set(0,0,0);stage.rotation.set(0,0,0);
 say(message??xrHint);refresh();show('KIBBLE RUN','LEFT / BLUE    ·    RIGHT / GOLD');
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
  endMessage='';cameraForXR(true);
  const open=world.enterVR(false);
  void audio.resume().catch(()=>{});
  let timer;
  try{
   await Promise.race([open,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('VR session did not start.')),9000);})]);
  }finally{clearTimeout(timer);}
  session=world.xrSession;
  if(!session)throw Error('The headset did not open an immersive session.');
  const opened=session;
  opened.addEventListener('end',()=>{if(session===opened){session=null;cameraForXR(false);halt(endMessage||'VR session ended.');}},{once:true});
  await audio.resume();
  running=makeRun('xr');sessionStartTime=performance.now();
  say('Waiting for headset and both controllers…');
 }catch(error){
  if(session)await session.end().catch(()=>{});session=null;cameraForXR(false);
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
  blades[hand].position.copy(tip);blades[hand].quaternion.setFromUnitVectors(yAxis,direction.normalize());
  
 }
 blades.forEach((blade,i)=>blade.visible=Boolean(poses[i]));
 return poses;
}
function step(stamp,frame){
 animateFlights();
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
    item.icon.rotation.z=Math.atan2(-note.dx,note.dy);
    item.icon.visible=run.modifiers.arrows!=='free';
    active.push({note,item});
   }
   for(let i=active.length-1;i>=0;i--){
    const entry=active[i],{note,item}=entry;
    if(run.modifiers.arrows==='fade')item.icon.visible=note.t-now>.38;
    item.root.position.set(note.x,note.y,noteDepth(note.t,now));
    const hit=now>=0&&poses&&validCut(note,note.hand,now,previousBlade[note.hand],poses[note.hand],dt);
    if(hit||now>note.t+timingWindow){release(entry);active.splice(i,1);
     if(hit){run.hits++;run.combo++;collect(note);}else{run.misses++;run.combo=0;}}
   }
   for(let i=0;i<2;i++)previousBlade[i]=poses?.[i]??null;
   if(now<0)show(String(Math.ceil(-now)),'LEFT / BLUE    ·    RIGHT / GOLD');
   else if(now>=selected.buffer.duration/run.modifiers.rate+.25){
    const summary=run.mode==='preview'?'Preview complete.':`Track complete. ${run.hits}/${run.notes.length} kibble hits.`;
    running=null;wipe();
    if(session){endMessage=summary;void session.end().catch(()=>halt(summary));}
    else halt(summary);
   }else if(run.mode==='preview')show('TRACK PREVIEW','LEFT / BLUE    ·    RIGHT / GOLD');
   else show(`${run.combo} COMBO`,`${run.hits} HIT   ·   ${run.misses} MISSED`);
  }
 }
}
AFRAME.registerComponent('wuffbeat-kibble-loop',{tick(){step(performance.now(),world.frame);}});
world.setAttribute('wuffbeat-kibble-loop','');
refresh();
