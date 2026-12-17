import {browserSteamBridgeDevice,browserBridge} from './bridge-downloads.js';
import {fetchYouTubeSetup,helperWasPaired,rememberPairedHelper} from './youtube-import.js';

const sourceNames=Object.freeze({
 youtube:'YouTube',soundcloud:'SoundCloud',bandcamp:'Bandcamp',vimeo:'Vimeo',dailymotion:'Dailymotion'
});
const disconnected='Import music from YouTube or SoundCloud links with this optional desktop tool. Local files and beatmap packs do not need it.';

export function connectedBridgeDetails(platforms){
 const set=new Set(Array.isArray(platforms)?platforms:[]);
 const stable=['youtube','soundcloud'].filter(id=>set.has(id)).map(id=>sourceNames[id]);
 const experimental=Object.entries(sourceNames).filter(([id])=>!['youtube','soundcloud'].includes(id)&&set.has(id)).map(([,name])=>name);
 const sources=stable.length?'Import audio from permitted '+stable.join(' and ')+' links, with cover preview when available.':experimental.length?'Import audio from supported public links.':'No link import sources reported.';
 return sources+(experimental.length?' Experimental: '+experimental.join(', ')+'. Some links may not work.':'')+' Audio stays on this device.';
}

export function mountBridgeHome(root,{setup=fetchYouTubeSetup,paired=helperWasPaired,remember=rememberPairedHelper,
 onMobileImport=()=>{},onBridgeReady=()=>{},queryPermission=()=>globalThis.navigator?.permissions?.query({name:'loopback-network'}),timeout=2300,heartbeat=15000}={}){
 if(!root)return;
 const win=root.ownerDocument.defaultView,doc=root.ownerDocument;
 const get=name=>root.querySelector('[data-bridge-'+name+']');
 const heading=get('heading'),status=get('status'),description=get('description'),button=get('check');
 if(!heading||!status||!description||!button)return;
 if(!browserBridge()){
  heading.textContent='Import audio files';
  description.textContent='No compatible WuffBridge build was detected for this device. Local audio and beatmap packs still work. Use All versions to download WuffBridge for another computer.';
  status.textContent='';
  button.hidden=true;
  const download=get('download');
  if(download){
   download.removeAttribute('data-bridge-versions');
   download.removeAttribute('aria-haspopup');
   download.textContent='Import audio';
   download.addEventListener('click',()=>onMobileImport());
  }
  return;
 }
 const connected=get('connected');
 let state='idle',busy=false,disposed=false,explicitSuccess=false,interval=null,controller=null;
 const write=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
 const render=(next,message,details)=>{
  state=next;
  root.dataset.state=next;
  write(heading,state==='connected'?'WuffBridge connected':'Import from YouTube or SoundCloud: Download WuffBridge');
  write(status,message);
  const device=browserSteamBridgeDevice();
  const install=state==='connected'?'':device==='frame'?' Steam Frame (ARM64): use Desktop Mode to open the Flatpak from Dolphin → Downloads with Discover.':device==='deck'?' On Steam Deck, open the Flatpak in Discover from Desktop Mode.':'';
  write(description,details+install);
  const download=get('download');
  if(download)download.hidden=state==='connected';
  if(connected)connected.hidden=state!=='connected';
  write(button,state==='connected'?'Check status':'Check connection');
 };
 const idle=()=>render('idle','',disconnected);
 function stopHeartbeat(){if(interval!==null){win.clearInterval(interval);interval=null;}}
 async function check({interactive=false}={}){
  if(busy||disposed||doc.hidden)return;
  controller=new AbortController();
  busy=true;
  const previous=state;
  let timer=null;
  try{
   if(!interactive){
    const permission=await Promise.resolve().then(queryPermission).catch(()=>null);
    if(!(permission?.state==='granted'||(!permission&&explicitSuccess)))return;
    if(disposed||doc.hidden)return;
   }else{
    button.disabled=true;
    if(previous!=='connected')render('checking','Checking this device…',disconnected);
   }
   timer=win.setTimeout(()=>controller.abort(),timeout);
   const answer=await setup({signal:controller.signal});
   if(disposed||controller.signal.aborted)return;
   if(answer.status==='ready'){
    if(interactive)explicitSuccess=true;
    remember();
    if(answer.discordPresence===true)onBridgeReady();
    render('connected','Running on this device',connectedBridgeDetails(answer.mediaPlatforms));
    if(interval===null)interval=win.setInterval(()=>void check(),heartbeat);
   }else if(answer.status==='installing'){
    render('installing','WuffBridge is getting ready.',disconnected);
    if(interactive)explicitSuccess=true;
    if(interval===null)interval=win.setInterval(()=>void check(),heartbeat);
   }else{
    stopHeartbeat();
    render('error','Open WuffBridge to finish setup, then check again.',disconnected);
   }
  }catch{
   if(disposed)return;
   stopHeartbeat();
   if(interactive||previous==='connected'||previous==='installing'){
    const hint=paired()?'Open your existing WuffBridge, then check again. No reinstall is needed.':'If you already downloaded WuffBridge, open it and check again. Allow local network access if your browser asks.';
    render('offline',hint,disconnected);
   }else idle();
  }finally{
   if(timer!==null)win.clearTimeout(timer);
   controller=null;
   busy=false;
   button.disabled=false;
  }
 }
 const onCheck=()=>void check({interactive:true});
 const onFocus=()=>void check();
 button.addEventListener('click',onCheck);
 win.addEventListener('focus',onFocus);
 doc.addEventListener('visibilitychange',onFocus);
 idle();
 void check();
 return {check,destroy(){
  disposed=true;controller?.abort();stopHeartbeat();
  button.removeEventListener('click',onCheck);
  win.removeEventListener('focus',onFocus);
  doc.removeEventListener('visibilitychange',onFocus);
 }};
}
