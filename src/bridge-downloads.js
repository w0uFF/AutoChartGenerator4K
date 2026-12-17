const windows='downloads/WuffBridge-1.0.exe';
const linux='downloads/WuffBeat-Local-Bridge-x86_64.flatpak';
const arm64='downloads/WuffBeat-Local-Bridge-aarch64.flatpak';
const mac='downloads/WuffBeat-Local-Bridge-609-macos-universal.tar.gz';
export const linuxBridgeInstall='Open the .flatpak file with a Flatpak-enabled software center, choose Install, then launch WuffBridge from your Applications menu. The installer may download a runtime.';
export const steamDeckBridgeInstall='On Steam Deck, switch to Desktop Mode first. Open the x86-64 .flatpak from Downloads using Discover, choose Install, then launch WuffBridge. Installation has not been tested on Steam Deck hardware.';
export const steamFrameBridgeInstall='On Steam Frame (ARM64), switch to Desktop Mode. Open Dolphin → Downloads, open the .flatpak in Discover and choose Install. Launch WuffBridge from Applications, then return to WuffBeat and choose Check connection.';
const steamFrameFallback='If double-click opens another app or does nothing, right-click the file in Dolphin and choose Open With → Discover. If Discover is not offered for this file, open Konsole and run:';
export function steamFrameBridgeHelpMarkup(){
 return `<p>${steamFrameBridgeInstall}</p><details class="bridge-frame-fallback"><summary>If Discover does not open</summary><p>${steamFrameFallback}</p><code>flatpak install --user ~/Downloads/WuffBeat-Local-Bridge-aarch64.flatpak</code><p>No administrator access is needed. Verify the checksum before installing. The installer can download a runtime; installation has not been tested on Steam Frame hardware.</p></details>`;
}
export const bridgeDownloads=Object.freeze({
 windows:Object.freeze({name:'Windows',platform:'Windows 10 / 11 · x64 · 1.0',file:windows,version:'1.0',source:'downloads/WuffBeat-Local-Bridge-984-source.zip',
  instructions:'Close any older Bridge, then open the EXE from a local folder in your Windows user profile. WuffBridge checks for updates automatically. It asks before downloading, then shows progress and restarts when idle.'}),
 linux:Object.freeze({name:'Linux x86-64',platform:'Linux · x86-64 / amd64 · Steam Deck',file:linux,format:'Flatpak',archive:'downloads/WuffBeat-Local-Bridge-608-linux-x64.tar.gz',source:'downloads/WuffBeat-Local-Bridge-608-linux-source.zip',
  instructions:linuxBridgeInstall}),
 'linux-arm64':Object.freeze({name:'Linux ARM64',platform:'Linux · ARM64 / aarch64 · Steam Frame',file:arm64,format:'Flatpak',archive:'downloads/WuffBeat-Local-Bridge-6081-linux-arm64.tar.gz',source:'downloads/WuffBeat-Local-Bridge-6081-linux-source.zip',
  instructions:linuxBridgeInstall}),
 macos:Object.freeze({name:'macOS',platform:'Intel and Apple Silicon · Preview',file:mac,source:'downloads/WuffBeat-Local-Bridge-609-macos-source.zip',
  instructions:'Extract the archive and run ./WuffBeat-Local-Bridge from Terminal. This build is not notarized.'})
});

export function steamBridgeDevice(nav=globalThis.navigator){
 const identity=[nav?.userAgent,nav?.userAgentData?.platform,nav?.platform].filter(x=>typeof x==='string').join(' ');
 if(/\bSteam[ -]?Frame\b/i.test(identity))return 'frame';
 if(/\bSteam[ -]?Deck\b/i.test(identity))return 'deck';
 return null;
}
export const browserSteamBridgeDevice=()=>steamBridgeDevice();
export function mobilePlatform(nav=globalThis.navigator){
 const ua=nav?.userAgent??'',platform=nav?.userAgentData?.platform||nav?.platform||'';
 if(steamBridgeDevice(nav)==='frame')return null;
 if(/Android/i.test(ua+' '+platform))return 'android';
 if(/iPad|iPhone|iPod|iOS/i.test(ua+' '+platform)||(/Macintosh|MacIntel/i.test(ua+' '+platform)&&nav?.maxTouchPoints>1))return 'apple-mobile';
 return null;
}
export function recommendedBridge(nav=globalThis.navigator,clientHints){
 const ua=nav?.userAgent??'',platform=nav?.userAgentData?.platform||nav?.platform||'';
 if(steamBridgeDevice(nav)==='frame')return 'linux-arm64';
 if(mobilePlatform(nav)||nav?.userAgentData?.mobile||/CrOS/i.test(ua+' '+platform))return null;
 if(/Macintosh|MacIntel|MacPPC|macOS/i.test(ua+' '+platform))return 'macos';
 if(/\bWindows\b|^Win(?:32|64)$/i.test(platform)||/Windows NT/i.test(ua))return 'windows';
 if(/\bLinux\b/i.test(platform)||/Linux|Steam Deck|SteamOS/i.test(ua)){
  const tags=platform+' '+(nav?.platform??'')+' '+ua;
  if(clientHints?.bitness==='32')return null;
  if(/aarch64|arm64|armv8l/i.test(tags) || (clientHints?.architecture==='arm'&&clientHints?.bitness==='64'))return 'linux-arm64';
  if(/armv[67]|(?:^|\W)i[3-6]86(?:$|\W)/i.test(tags))return null;
  return 'linux';
 }
 return null;
}
let architectureHints;
export const browserBridge=()=>recommendedBridge(globalThis.navigator,architectureHints);
const downloadLabel=(item,device)=>`Download for ${item===bridgeDownloads['linux-arm64']&&device==='frame'?'Steam Frame (ARM64)':item.name}${item.format?' ('+item.format+')':''}${item.version?' · '+item.version:''}`;
export function bridgeLaunchAvailable(os=browserBridge()){
 return Boolean(os && Object.hasOwn(bridgeDownloads,os) && new URLSearchParams(globalThis.location?.search).get('preview')==='bridge-launch');
}
export function bridgeLaunchMarkup(os=browserBridge()){
 return bridgeLaunchAvailable(os)?'<a class="primary" data-bridge-launch href="wuffbeat-bridge://launch">Launch WuffBridge</a>':'';
}
export function bridgeLaunchHelp(os=browserBridge()){
 return bridgeLaunchAvailable(os)?'<p class="bridge-launch-help">Requires the WuffBridge launch test build for this platform. Open it once from a folder you will keep, then try this button. Your browser may ask permission. The regular download does not enable this preview.</p>':'';
}
export function bridgeDownloadMarkup(os=browserBridge(),device=browserSteamBridgeDevice()){
 const selection=Object.hasOwn(bridgeDownloads,os)?bridgeDownloads[os]:null;
 return selection?`<a class="${bridgeLaunchAvailable(os)?'secondary':'primary'}" data-bridge-download href="${selection.file}" download>${downloadLabel(selection,device)} <span aria-hidden="true">↓</span></a>`:
  '<button class="primary" type="button" data-bridge-download data-bridge-versions aria-haspopup="dialog">Choose a version</button>';
}
export function bridgeVersionsButton(){
 return '<button class="secondary" type="button" data-bridge-versions aria-haspopup="dialog">All versions</button>';
}
export function mountBridgeDownloads(doc=document){
 const applyHome=()=>{
  const home=doc.querySelector('#landingBridge [data-bridge-download]');
  if(!home)return;
  const {hidden}=home,focused=doc.activeElement===home;
  home.outerHTML=bridgeDownloadMarkup();
  const launch=doc.querySelector("#landingBridgeLaunch"),help=doc.querySelector("#landingBridgeLaunchHelp");
  if(launch)launch.innerHTML=bridgeLaunchMarkup();
  if(help)help.innerHTML=bridgeLaunchHelp();
  const updated=doc.querySelector('#landingBridge [data-bridge-download]');
  updated.hidden=hidden;
  if(focused)updated.focus({preventScroll:true});
 };
 applyHome();
 const dlg=doc.createElement('dialog');
 dlg.id='bridgeVersions';
 dlg.className='bridge-versions';
 dlg.setAttribute('aria-labelledby','bridgeVersionsTitle');
 const render=()=>{
 const choice=browserBridge(),device=browserSteamBridgeDevice();
 dlg.innerHTML=`<div class="bridge-versions-content"><header><div><span class="eyebrow">OPTIONAL · LINK IMPORT</span><h2 id="bridgeVersionsTitle">WuffBridge downloads</h2></div>
 <button class="wuff-close" type="button" data-bridge-close aria-label="Close versions" title="Close versions" autofocus><span aria-hidden="true">×</span></button></header>
 <div class="bridge-versions-scroll">
 <p>Pick the system you’ll run WuffBridge on. Local audio files and beatmaps don’t need it.</p>
 ${!choice?'<p class="bridge-versions-note">No build was detected for this device. You can still download a version for another computer.</p>':''}
 <div class="bridge-versions-list">${Object.entries(bridgeDownloads).map(([id,item])=>`
  <article><h3>${item.name} ${id===choice?'<small>For this device</small>':''}</h3>
  <p>${item.platform}</p>${id==='linux-arm64'&&device==='frame'?steamFrameBridgeHelpMarkup():`<p>${id==='linux'&&device==='deck'?steamDeckBridgeInstall:item.instructions}</p>`}
  <div class="bridge-version-actions"><a class="primary" href="${item.file}" download>${downloadLabel(item,device)}</a>
  <a href="${item.source}" download>${item.archive?'Bridge source':'Source'}</a><a href="${item.file}.sha256">SHA-256</a>
  ${item.archive?`<a href="${item.archive}" download>Manual archive (.tar.gz)</a> <a href="${item.archive}.sha256">Archive SHA-256</a>`: ''}</div></article>`).join('')}</div></div></div>`;
 dlg.querySelector('[data-bridge-close]').onclick=()=>dlg.close();
 };
 render();
 doc.body.appendChild(dlg);
 const uaData=doc.defaultView.navigator.userAgentData;
 if(typeof uaData?.getHighEntropyValues==='function'){
  void Promise.resolve().then(()=>uaData.getHighEntropyValues(['architecture','bitness'])).then(hints=>{
   const prior=browserBridge();architectureHints=hints;
   if(prior!==browserBridge()){
    applyHome();
    if(!dlg.open)render();
    else dlg.addEventListener('close',render,{once:true});
   }
  }).catch(()=>{});
 }
 let opener=null;
 doc.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-bridge-versions]');
  if(!button||dlg.open)return;
  event.preventDefault();
  opener=button;dlg.showModal();
 });
 dlg.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  event.preventDefault();event.stopPropagation();dlg.close();
 });
 dlg.addEventListener('close',()=>{if(opener?.isConnected&&!opener.hidden)opener.focus({preventScroll:true});opener=null;});
 return dlg;
}
