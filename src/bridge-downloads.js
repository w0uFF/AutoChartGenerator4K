const windows='downloads/WuffBeat-Local-Bridge-582.exe';
const linux='downloads/WuffBeat-Local-Bridge-608-linux-x64.tar.gz';
export const bridgeDownloads=Object.freeze({
 windows:Object.freeze({name:'Windows',platform:'Windows 10 / 11 · x64',file:windows,source:'downloads/WuffBeat-Local-Bridge-582-source.zip',
  instructions:'Open the EXE once. While running, the bridge appears near the Windows clock.'}),
 linux:Object.freeze({name:'Linux',platform:'Linux · x86-64, including Steam Deck in Desktop Mode',file:linux,source:'downloads/WuffBeat-Local-Bridge-608-linux-source.zip',
  instructions:'Extract the archive. From the extracted folder, run ./WuffBeat-Local-Bridge. Keep it open while importing; no sudo required.'})
});

export function recommendedBridge(nav=globalThis.navigator){
 const ua=nav?.userAgent??'',platform=nav?.userAgentData?.platform||nav?.platform||'';
 if(nav?.userAgentData?.mobile||/Android|iPhone|iPad|iPod|CrOS/i.test(ua+' '+platform))return null;
 if(/\bWindows\b|^Win(?:32|64)$/i.test(platform)||/Windows NT/i.test(ua))return 'windows';
 if(/\bLinux\b/i.test(platform)||/Linux|Steam Deck|SteamOS/i.test(ua)){
  return /aarch64|armv[78]|arm64|(?:^|\W)i[3-6]86(?:$|\W)/i.test(platform+' '+ua)?null:'linux';
 }
 return null;
}
export function bridgeDownloadMarkup(){
 const selection=bridgeDownloads[recommendedBridge()];
 return selection?`<a class="primary" data-bridge-download href="${selection.file}" download>Download for ${selection.name} <span aria-hidden="true">↓</span></a>`:
  '<button class="primary" type="button" data-bridge-download data-bridge-versions aria-haspopup="dialog">Choose a version</button>';
}
export function bridgeVersionsButton(){
 return '<button class="secondary" type="button" data-bridge-versions aria-haspopup="dialog">All versions</button>';
}
export function mountBridgeDownloads(doc=document){
 const home=doc.querySelector('#landingBridge [data-bridge-download]');
 if(home)home.outerHTML=bridgeDownloadMarkup();
 const dlg=doc.createElement('dialog');
 dlg.id='bridgeVersions';
 dlg.className='bridge-versions';
 dlg.setAttribute('aria-labelledby','bridgeVersionsTitle');
 const choice=recommendedBridge(doc.defaultView.navigator);
 dlg.innerHTML=`<div class="bridge-versions-content"><header><div><span class="eyebrow">OPTIONAL · LINK IMPORT</span><h2 id="bridgeVersionsTitle">Local Bridge downloads</h2></div>
 <button class="secondary" type="button" data-bridge-close aria-label="Close versions" autofocus>×</button></header>
 <p>Pick the system you’ll run Local Bridge on. Local audio files and beatmaps don’t need it.</p>
 ${!choice?'<p class="bridge-versions-note">No build was detected for this device. You can still download a version for another computer.</p>':''}
 <div class="bridge-versions-list">${Object.entries(bridgeDownloads).map(([id,item])=>`
  <article><h3>${item.name} ${id===choice?'<small>For this device</small>':''}</h3>
  <p>${item.platform}</p><p>${item.instructions}</p>
  <div class="bridge-version-actions"><a class="primary" href="${item.file}" download>Download for ${item.name}</a>
  <a href="${item.source}" download>Source</a><a href="${item.file}.sha256">SHA-256</a></div></article>`).join('')}</div></div>`;
 doc.body.appendChild(dlg);
 let opener=null;
 doc.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-bridge-versions]');
  if(!button||dlg.open)return;
  event.preventDefault();
  opener=button;dlg.showModal();
 });
 dlg.querySelector('[data-bridge-close]').onclick=()=>dlg.close();
 dlg.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  event.preventDefault();event.stopPropagation();dlg.close();
 });
 dlg.addEventListener('close',()=>{if(opener?.isConnected&&!opener.hidden)opener.focus({preventScroll:true});opener=null;});
 return dlg;
}
