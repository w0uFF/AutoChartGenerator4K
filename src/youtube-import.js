import {bridgeDownloadMarkup,bridgeLaunchMarkup,bridgeLaunchHelp,bridgeVersionsButton,browserBridge,bridgeDownloads,linuxBridgeInstall,browserSteamBridgeDevice,steamFrameBridgeHelpMarkup,steamDeckBridgeInstall} from './bridge-downloads.js';
import {normalizeLinkedAAC} from './link-aac.js';
import {songWorkMarkup,showSongWorkStep,showSongWorkOutcome} from './song-work.js';
const localEndpoint='http://127.0.0.1:8937/v1/import';
const maxBytes=64*1024*1024;
const mediaEndpoint='http://127.0.0.1:8937/v2/media-import';
const supportedTypes={'.m4a':'audio/mp4','.webm':'audio/webm','.mp3':'audio/mpeg','.opus':'audio/ogg','.mp4':'video/mp4'};
const platforms={youtube:'YouTube',soundcloud:'SoundCloud',bandcamp:'Bandcamp',vimeo:'Vimeo',dailymotion:'Dailymotion'};
const platformList=Object.values(platforms).join(', ');
const videoId=/^[A-Za-z0-9_-]{11}$/;

export function youtubeVideoURL(input){
 let url;
 try{url=new URL(String(input).trim());}catch{throw Error('Paste a single YouTube video link.');}
 if(url.protocol!=='https:'||url.port||url.username||url.password)throw Error('Use an HTTPS YouTube video link.');
 const path=url.pathname.split('/').filter(Boolean);
 let id='';
 if(url.hostname==='youtu.be'&&path.length===1)id=path[0];
 else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)){
  if(path.length===1&&path[0]==='watch'){
   const ids=url.searchParams.getAll('v');if(ids.length===1)id=ids[0];
  }else if(path.length===2&&path[0]==='shorts')id=path[1];
 }
 if(!videoId.test(id))throw Error('Use a single YouTube watch, Shorts or youtu.be link.');
 return 'https://www.youtube.com/watch?v='+id;
}

const genericImportLinkError = "Use one public YouTube, SoundCloud, Bandcamp, Vimeo or Dailymotion track or video URL.";
export function importLinkGuidance(input, allowPlaylists = true, fallback = genericImportLinkError) {
  const raw = String(input ?? "").trim();
  let host = "";
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw).hostname;
  } catch {}
  if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(host))
    return allowPlaylists ? "Paste the HTTPS link to a public YouTube video, Short, or playlist." : "Paste the HTTPS link to a single public YouTube video or Short.";
  if (["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com", "on.soundcloud.com"].includes(host))
    return allowPlaylists ? "Paste the full HTTPS link to a public SoundCloud track, album, or playlist. Open short share links first." : "Paste the full HTTPS link to a single public SoundCloud track. Open short share links first.";
  if (host === "bandcamp.com" || host.endsWith(".bandcamp.com"))
    return "Bandcamp links can't be imported directly. Download the audio with permission and choose the file in WuffBeat.";
  if (["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(host))
    return "Vimeo links can't be imported directly. Use a local audio file you have permission to use.";
  if (["dailymotion.com", "www.dailymotion.com", "dai.ly"].includes(host))
    return "Dailymotion links can't be imported directly. Use a local audio file you have permission to use.";
  return fallback;
}
export function importLinkProblem(error, input, allowPlaylists) {
  const message = error?.message || "The import did not complete.";
  return message === genericImportLinkError ||
    /^(?:Use (?:one |a single |an HTTPS )|Paste (?:a |an )).*(?:URL|link)\.$/.test(message)
    ? importLinkGuidance(input, allowPlaylists) : message;
}

export function mediaLink(input){
 const raw=String(input).trim();
 let url;
 try{url=new URL(raw);}catch{throw Error('Paste a link to one public track or video.');}
 if(url.protocol!=='https:'||url.port||url.username||url.password||raw.length>1024)throw Error('Use an HTTPS link to a single public track or video.');
 const h=url.hostname;
 if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com'].includes(h))return {platform:'youtube',url:youtubeVideoURL(raw)};
 const platform=
  /^(www\.|m\.)?soundcloud\.com$/.test(h)?'soundcloud':
  /^[a-z0-9-]+\.bandcamp\.com$/.test(h)?'bandcamp':
  /^(www\.)?vimeo\.com$/.test(h)?'vimeo':
  /^(www\.)?dailymotion\.com$/.test(h)||h==='dai.ly'?'dailymotion':null;
 if(!platform)throw Error('Supported sources: '+platformList+'.');
 url.hash='';
 return {platform,url:url.href};
}
export function fetchYouTubeAudio({url,...options}){
 return fetchLinkedAudio({canonical:youtubeVideoURL(url),endpoint:localEndpoint,...options});
}
export function fetchMediaAudio({url,...options}){
 const link=mediaLink(url);
 return fetchLinkedAudio({canonical:link.url,endpoint:mediaEndpoint,platform:link.platform,...options});
}
async function fetchLinkedAudio({canonical,endpoint,platform,code,authorized,signal,request=fetch}){
 const key=String(code).trim();
 if(!codePattern.test(key))throw Error('Connect WuffBridge first.');
 if(authorized!==true)throw Error('Confirm that you are allowed to download this media.');
 let response;
 try{
  response=await request(endpoint,{method:'POST',headers:{'Content-Type':'application/json','X-PulseFour-Code':key},
   body:JSON.stringify({url:canonical,authorized:true}),mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',
   referrerPolicy:'no-referrer',targetAddressSpace:'loopback',signal});
 }catch(e){
  if(e?.name==='AbortError')throw e;
  const error=Error('Could not reach the local helper. Open it and allow local network access for WuffBeat if prompted.');
  error.bridgeStatus=503;
  throw error;
 }
 if(!response.ok){
  const payload=await response.json().catch(()=>({}));
  const error=Error(typeof payload.error==='string'?payload.error.slice(0,250):'The helper could not retrieve this media.');
  error.bridgeStatus=response.status;
  throw error;
 }
 const ext=response.headers.get('X-PulseFour-Extension'),type=Object.hasOwn(supportedTypes,ext)?supportedTypes[ext]:null;
 const length=Number(response.headers.get('Content-Length'));
 if(!type||!Number.isSafeInteger(length)||length<1||length>maxBytes)
  throw Error('The local audio format or size is not supported.');
 const body=await response.blob();
 if(body.size!==length||body.size>maxBytes)throw Error('The audio transfer did not complete.');
 let name='Imported audio';
 try{name=decodeURIComponent(response.headers.get('X-PulseFour-Title')||name);}catch{}
 name=name.replace(/[\x00-\x1f\x7f/\\]/g,' ').trim().slice(0,100)||'Imported audio';
 const file=new File([body],name+ext,{type});
 return platform==='soundcloud'&&ext==='.m4a'?normalizeLinkedAAC(file,signal):file;
}

const thumbnailEndpoint='http://127.0.0.1:8937/v2/thumbnail';
const maxThumbnailBytes=512*1024;
export function fetchYouTubeThumbnail(options){
 return fetchPlatformThumbnail(options,'youtube');
}
export function fetchSoundCloudThumbnail(options){
 return fetchPlatformThumbnail(options,'soundcloud');
}
async function fetchPlatformThumbnail({url,code,authorized,signal,request=fetch},platform){
 if(authorized!==true||!codePattern.test(String(code).trim())||signal?.aborted)return null;
 try{
  const link=mediaLink(url);
  if(link.platform!==platform)return null;
  const response=await request(thumbnailEndpoint,{method:'POST',
   headers:{'Content-Type':'application/json','X-PulseFour-Code':String(code).trim()},
   body:JSON.stringify({url:link.url,authorized:true}),mode:'cors',credentials:'omit',
   cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',signal});
  if(!response.ok||response.headers.get('Content-Type')?.toLowerCase().split(';')[0]!=='image/jpeg')return null;
  const length=Number(response.headers.get('Content-Length'));
  if(!Number.isSafeInteger(length)||length<1||length>maxThumbnailBytes)return null;
  const blob=await response.blob();
  return blob.size===length?blob:null;
 }catch{return null;}
}

const setupEndpoint='http://127.0.0.1:8937/v2/setup';
const stopEndpoint='http://127.0.0.1:8937/v2/stop';
const codePattern=/^[A-Za-z0-9_-]{22}$/;

export function helperInformationMarkup(){
 const os=browserBridge(),device=browserSteamBridgeDevice();
 const setup=device==='frame'?steamFrameBridgeHelpMarkup():`<p>${os==='windows'?'Open the downloaded EXE. The bridge appears near the Windows clock. It does not add itself to startup.':os?.startsWith('linux')?(device==='deck'?steamDeckBridgeInstall:linuxBridgeInstall):os==='macos'?'Extract the archive and run <code>./WuffBeat-Local-Bridge</code> from Terminal. The macOS build is not notarized.':'Choose an available build for the computer that will run it.'}</p>`;
 return `<div class="pf-helper-info">
  <p>WuffBridge is an optional tool for Windows, Linux and macOS. It imports permitted public YouTube and SoundCloud links without uploading your audio. Local files and beatmap packs do not require it.</p>
  ${setup}
  <p>The first run downloads and verifies its dependencies. No administrator access or browser cookies are required. The published builds are unsigned; source code and checksums are available under All versions.</p>
  <div class="youtube-setup-actions">${bridgeDownloadMarkup()}${os?bridgeVersionsButton():''}</div>
 </div>`;
}

export async function fetchYouTubeSetup({signal,request=fetch}={}){
 const response=await request(setupEndpoint,{method:'GET',mode:'cors',credentials:'omit',
  cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',signal});
 if(!response.ok)throw Error('Local setup is not responding.');
 const status=await response.json();
 if(status?.version!==2||!['installing','ready','error'].includes(status.status))throw Error('Unexpected local setup response.');
 if(status.status==='ready'&&!codePattern.test(status.code))throw Error('Local setup did not send a valid pairing code.');
 return {discordPresence:status.discordPresence===true,youtubePlaylists:status.youtubePlaylists===true,soundCloudPlaylists:status.soundCloudPlaylists===true,status:status.status,step:status.step,code:status.code,mediaPlatforms:Array.isArray(status.mediaPlatforms)?status.mediaPlatforms.filter(p=>typeof p==='string'&&Object.hasOwn(platforms,p)):['youtube'],coverPlatforms:Array.isArray(status.coverPlatforms)?status.coverPlatforms.filter(p=>p==='youtube'||p==='soundcloud'):['youtube'],message:typeof status.message==='string'?status.message.slice(0,230):''};
}

const companionKey='pulse-four-youtube-helper-paired:'+new URL('../',import.meta.url).pathname;
export function helperWasPaired(storage){
 try{return (storage??globalThis.localStorage)?.getItem(companionKey)==='true';}catch{return false;}
}
export function rememberPairedHelper(storage){
 try{(storage??globalThis.localStorage)?.setItem(companionKey,'true');}catch{}
}

export function youtubePlaylistURL(input) {
  const raw = String(input).trim();
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (raw.length > 1024 || url.protocol !== "https:" || url.port || url.username || url.password) return null;
  const lists = url.searchParams.getAll("list");
  if (lists.length !== 1 || !/^PL[A-Za-z0-9_-]{9,78}$/.test(lists[0])) return null;
  const youtube = ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname);
  const supported = youtube && ["/playlist", "/watch"].includes(url.pathname) ||
    url.hostname === "youtu.be" && /^\/[A-Za-z0-9_-]{11}$/.test(url.pathname);
  return supported ? "https://www.youtube.com/playlist?list=" + lists[0] : null;
}
export function soundCloudPlaylistURL(input) {
  const raw = String(input).trim();
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (raw.length > 1024 || url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"].includes(url.hostname)) return null;
  if (url.searchParams.has("secret_token")) return null;
  const path = url.pathname.replace(/\/$/, "");
  return /^\/[A-Za-z0-9_-]+\/sets\/[A-Za-z0-9_-]+$/.test(path) ? "https://soundcloud.com" + path : null;
}
export async function fetchMediaPlaylist({ url, code, authorized, signal, request = fetch }) {
  const soundCloud = soundCloudPlaylistURL(url);
  const canonical = soundCloud || youtubePlaylistURL(url);
  const platform = soundCloud ? "soundcloud" : "youtube";
  const key = String(code).trim();
  if (!canonical) throw Error("Use an HTTPS YouTube or SoundCloud playlist link.");
  if (!codePattern.test(key) || authorized !== true) throw Error("Connect WuffBridge and confirm download permission first.");
  const response = await request("http://127.0.0.1:8937/v2/playlist", {
    method: "POST", headers: { "Content-Type": "application/json", "X-PulseFour-Code": key },
    body: JSON.stringify({ url: canonical, authorized: true }), mode: "cors", credentials: "omit",
    cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", targetAddressSpace: "loopback", signal
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw Error(typeof result?.error === "string" ? result.error.slice(0, 250) : "The playlist could not be read.");
  if (!Array.isArray(result?.tracks) || result.tracks.length > 250 ||
      !Number.isInteger(result.skipped) || result.skipped < 0 || result.skipped > 250 || typeof result.limited !== "boolean")
    throw Error("Unexpected playlist response from WuffBridge.");
  if ((result.platform ?? "youtube") !== platform) throw Error("Unexpected playlist source from WuffBridge.");
  const seen = new Set(), urls = new Set();
  const tracks = result.tracks.map((entry) => {
    const id = typeof entry?.id === "string" ? entry.id : "";
    const link = soundCloud ? entry?.url : "https://www.youtube.com/watch?v=" + id;
    const valid = soundCloud
      ? /^[0-9]{1,20}$/.test(id) && typeof link === "string" && /^https:\/\/soundcloud\.com\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+$/.test(link)
      : /^[A-Za-z0-9_-]{11}$/.test(id);
    if (!valid || typeof entry.title !== "string" || seen.has(id) || urls.has(link))
      throw Error("Unexpected playlist entry from WuffBridge.");
    seen.add(id);
    urls.add(link);
    return { title: entry.title.trim().slice(0, 100) || (soundCloud ? "SoundCloud audio" : "YouTube audio"), url: link };
  });
  if (!tracks.length) throw Error("No public tracks were found in this playlist.");
  return { platform, tracks, skipped: result.skipped, limited: result.limited, title: typeof result.title === "string" ? result.title.trim().slice(0, 60) : "" };
}

export function openYouTubeImport({modal,show,close,importFile,onBack,initialState,onPlaylist}){
 if(!browserBridge()){
  show(`<span class="eyebrow">LOCAL SONG IMPORT</span><h2>Link import unavailable on this device</h2>
   <p>No compatible WuffBridge build was detected for this device. You can still import audio files and beatmap packs here, or download WuffBridge for another computer under All versions.</p>
   <div class="modal-actions"><button class="primary" type="button" id="mobileImportBack">${onBack?'Back to import choices':'Close'}</button>${bridgeVersionsButton()}</div>`,
   {mobileImportBack:()=>onBack?onBack():close()});
  return;
 }
 const abort=new AbortController();
 const os=browserBridge(),build=bridgeDownloads[os],device=browserSteamBridgeDevice();
 const el=id=>modal.querySelector('#'+id);
 const retry=initialState=>openYouTubeImport({modal,show,close,importFile,onBack,initialState,onPlaylist});
 const clearError=()=>{
  const error=el('youtubeError');error.hidden=true;error.textContent='';
 };
 let pending=false,pairedCode='',readyPlatforms=[],coverPlatforms=[],playlistsReady=false,soundCloudPlaylistsReady=false,poll=null,pollUntil=0,checking=false,known=helperWasPaired();
 const remember=()=>{known=true;rememberPairedHelper();};
 const offline=()=>{
  connection('idle',known?'Helper not running':'Not connected');
  el('youtubeSetup').hidden=false;
  el('youtubeAbout').hidden=false;
  el('youtubeStatus').textContent=known?
   'Open your existing WuffBridge, then select “Check connection”. No reinstall needed.':
   'Link imports need WuffBridge. If you already have it, open it and select “Check connection”. Otherwise, download it below.';
 };
 const update=()=>{
  let isSoundCloud=false;
  try{isSoundCloud=mediaLink(el('youtubeUrl').value).platform==='soundcloud';}catch{}
  el('soundCloudCoverBridgeHint').hidden=!(isSoundCloud&&pairedCode&&readyPlatforms.includes('soundcloud')&&!coverPlatforms.includes('soundcloud'));
  el('startYouTube').disabled=pending||!el('youtubeUrl').value.trim()||!el('youtubeAuthorized').checked||!pairedCode;
  el('youtubeStop').hidden=!pairedCode;
  el('youtubeTrayTip').hidden=!pairedCode;
  el('youtubeStop').disabled=pending;
 };
 const endPoll=()=>{if(poll!==null)clearTimeout(poll);poll=null;pollUntil=0;};
 const connection=(state,label)=>{
  const pill=el('youtubeConnection');
  if(pill.dataset.status!==state)pill.dataset.status=state;
  if(pill.textContent!==label)pill.textContent=label;
 };
 const steps={
  verify:'Checking the local setup…',
  'download-yt-dlp':'Downloading the audio importer…',
  'download-deno':'Downloading its runtime…'
 };
 const check=async()=>{
  if(checking||abort.signal.aborted||!el('youtubeConnection'))return;
  checking=true;
  const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),2200);
  const closed=()=>stop.abort();
  abort.signal.addEventListener('abort',closed,{once:true});
  try{
   const status=await fetchYouTubeSetup({signal:stop.signal});
   if(abort.signal.aborted)return;
   if(status.status==='ready'){
    pairedCode=status.code;readyPlatforms=status.mediaPlatforms;coverPlatforms=status.coverPlatforms;playlistsReady=status.youtubePlaylists;soundCloudPlaylistsReady=status.soundCloudPlaylists;remember();endPoll();connection('ready','Ready on this device');
    el('youtubeSetup').hidden=true;el('youtubeAbout').hidden=true;
    const listed=readyPlatforms.filter(p=>p==='youtube'||p==='soundcloud');
    el('youtubeStatus').textContent=listed.length?'Link sources: '+listed.map(source=>platforms[source]).join(', ')+'. Some links may not work.':'No verified link sources are available on this connection.';
    update();return;
   }
   if(status.status==='error'){
    endPoll();el('youtubeSetup').hidden=false;el('youtubeAbout').hidden=false;connection('error','Setup needs attention');
    el('youtubeStatus').textContent=status.message||'Setup could not finish. Open the companion to see what happened.';
    return;
   }
   el('youtubeSetup').hidden=false;el('youtubeAbout').hidden=false;connection('waiting','Installing');
   if(!pollUntil)pollUntil=Date.now()+240000;
   const hint=steps[status.step]||'Preparing the local companion…';
   if(el('youtubeStatus').textContent!==hint)el('youtubeStatus').textContent=hint;
  }catch{
   if(abort.signal.aborted)return;
   if(pollUntil&&Date.now()>=pollUntil){
    endPoll();offline();return;
   }
   if(!pollUntil)offline();
  }finally{
   clearTimeout(timer);abort.signal.removeEventListener('abort',closed);checking=false;
   if(!abort.signal.aborted&&pollUntil)poll=setTimeout(check,900);
  }
 };
 const stopHelper=async()=>{
  if(pending||!pairedCode)return;
  pending=true;update();
  const status=el('youtubeStatus');
  try{
   const response=await fetch(stopEndpoint,{method:'POST',headers:{'X-PulseFour-Code':pairedCode},mode:'cors',
    credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',targetAddressSpace:'loopback',signal:abort.signal});
   if(!response.ok)throw Error('The local helper could not stop.');
   if(!status.isConnected)return;
   pairedCode='';readyPlatforms=[];coverPlatforms=[];endPoll();offline();
  }catch(e){if(status.isConnected&&e.name!=='AbortError')status.textContent=e.message||String(e);}
  finally{pending=false;if(status.isConnected)update();}
 };
 const begin=(installing)=>{
  if(checking)return;
  endPoll();pollUntil=Date.now()+(installing?240000:8000);
  connection('waiting',installing?'Waiting for setup':'Connecting');
  el('youtubeStatus').textContent=installing?
   (device==='frame'?'In Steam Frame Desktop Mode, install the ARM64 Flatpak from Dolphin → Downloads with Discover. Launch WuffBridge, then check the connection here.':os?.startsWith('linux')?`${device==='deck'?'In Desktop Mode, open':'Open'} the Flatpak with your software center, install it, then launch WuffBridge. Setup progress will appear here.`:'Open the downloaded companion once. Setup progress will appear here.'):
   'Looking for WuffBridge on this device. Allow local network access if your browser asks.';
  void check();
 };
 const recheckOnFocus=()=>{if(!pending&&!pairedCode&&!pollUntil)void check();};
 const destroy=()=>{endPoll();abort.abort();modal.removeEventListener('close',destroy);window.removeEventListener('focus',recheckOnFocus);};
 show(`<span class="eyebrow">LOCAL SONG IMPORT</span><h2 id="youtubeTitle" data-dialog-title>Import from a link</h2>
  <p>Paste a public YouTube or SoundCloud link you have permission to download. Not all tracks can be imported.</p>
  <div class="youtube-connection-row"><span id="youtubeConnection" role="status" data-status="waiting">Checking this device…</span><span class="youtube-local-label">On this device</span><button class="secondary youtube-stop" id="youtubeStop" type="button" hidden>Stop helper</button></div>
  <p id="youtubeTrayTip" class="youtube-tray-tip" hidden><span aria-hidden="true">⌃</span><span>${os==='windows'?'Connection controls are available near the Windows clock, including under hidden icons.':'Keep WuffBridge running while importing. Use Stop helper to close it.'}</span></p>
  <label class="youtube-field">Track, video${onPlaylist ? " or playlist" : ""} link <input id="youtubeUrl" type="url" placeholder="https://…" autocomplete="off"></label>
  <div class="pf-media-sources"><a class="pf-media-source" href="https://www.youtube.com/" target="_blank" rel="noopener noreferrer">Open YouTube <span aria-hidden="true">↗</span></a><a class="pf-media-source" href="https://soundcloud.com/" target="_blank" rel="noopener noreferrer">Open SoundCloud <span aria-hidden="true">↗</span></a></div>
  <p id="soundCloudCoverBridgeHint" class="pf-media-error" hidden>Audio can still import, but the WuffBridge that is running cannot retrieve SoundCloud covers. Stop the current bridge, then ${build?`<a href="${build.file}" download>download the updated WuffBridge</a>`:`<button type="button" class="secondary" data-bridge-versions>choose a version</button>`}.</p>
  <label class="youtube-consent"><input id="youtubeAuthorized" type="checkbox"> I am allowed to download the audio at this link.</label>
  <p id="youtubeStatus" role="status">Checking which sources are available…</p>
  <div class="youtube-setup" id="youtubeSetup" hidden>
   ${device==='frame'?'<p>Steam Frame · ARM64. Install the Flatpak in Desktop Mode. See About WuffBridge below for the Dolphin and Discover steps.</p>':''}
   <div class="youtube-setup-actions">${bridgeLaunchMarkup(os)}${bridgeDownloadMarkup()}${build?bridgeVersionsButton():''}<button class="secondary" id="youtubeConnect" type="button">Check connection</button></div>
   ${bridgeLaunchHelp(os)}
  </div>
  <details class="youtube-help youtube-about" id="youtubeAbout" hidden>
   <summary>About WuffBridge &amp; download</summary>
   <div class="youtube-about-inner">${helperInformationMarkup()}</div>
  </details>
  <p class="youtube-source-help">Choose <strong>Import files</strong> to add audio already on your device.</p>
  ${songWorkMarkup('youtubeWorkProgress','youtube',true)}
  <p class="pf-media-error" id="youtubeError" role="alert" hidden></p>
  <div class="modal-actions"><button class="primary" id="startYouTube" disabled>Import link</button><button class="secondary" id="cancelYouTube">${onBack?'Back':'Cancel'}</button></div>`,{cancelYouTube:()=>{destroy();if(onBack)onBack();else close();},youtubeConnect:()=>begin(false),youtubeStop:stopHelper,startYouTube:async()=>{
   if(pending)return;
   pending=true;update();clearError();
   const status=el('youtubeStatus'),error=el('youtubeError');
   const state={url:el('youtubeUrl').value,authorized:el('youtubeAuthorized').checked};
   let issue='';
   status.textContent='Fetching audio on this device…';
   const progress=el('youtubeWorkProgress');showSongWorkStep(progress,'download');
   try{
    const soundCloudPlaylist=onPlaylist&&soundCloudPlaylistURL(state.url);
    const playlistURL=onPlaylist&&(soundCloudPlaylist||youtubePlaylistURL(state.url));
    if(playlistURL){
     if(soundCloudPlaylist?!soundCloudPlaylistsReady:!playlistsReady){
      if(os==='windows'){
       el('youtubeAbout').hidden=false;
       el('youtubeAbout').open=true;
       throw Error('Download the latest Windows WuffBridge below. Close the older Bridge, open the new one and check the connection.');
      }
      throw Error('Playlist import currently needs the latest Windows WuffBridge. Single video links still work on supported systems.');
     }
     status.textContent='Reading this playlist…';
     const listing=await fetchMediaPlaylist({url:playlistURL,code:pairedCode,authorized:state.authorized,signal:abort.signal});
     if(!status.isConnected||abort.signal.aborted)return;
     const code=pairedCode,covers=coverPlatforms.includes(listing.platform);
     remember();destroy();close();
     onPlaylist(listing,{code,covers},()=>retry(state));
     return;
    }
    let link;
    try{link=mediaLink(state.url);}catch{throw Error(importLinkGuidance(state.url,Boolean(onPlaylist)));}
    if(link.platform!=='youtube'&&link.platform!=='soundcloud')throw Error(importLinkGuidance(state.url,Boolean(onPlaylist)));
    if(!readyPlatforms.includes(link.platform))throw Error('This connection does not accept '+platforms[link.platform]+' links. You can import the audio as a local file instead.');
    const options={url:link.url,code:pairedCode,authorized:state.authorized};
    const isYouTube=link.platform==='youtube';
    const audio=await (isYouTube?fetchYouTubeAudio:fetchMediaAudio)({...options,signal:abort.signal});
    if(!status.isConnected||abort.signal.aborted)return;
    let thumbnail;
    const needsCoverBridge=!isYouTube&&!coverPlatforms.includes(link.platform);
    if(coverPlatforms.includes(link.platform)){
     status.textContent='Getting the cover image…';showSongWorkStep(progress,'thumbnail');
     const artworkRequest=new AbortController();
     const abortArtwork=()=>artworkRequest.abort();
     const timer=setTimeout(abortArtwork,6000);
     abort.signal.addEventListener('abort',abortArtwork,{once:true});
     const fetchCover=isYouTube?fetchYouTubeThumbnail:fetchSoundCloudThumbnail;
     try{thumbnail=await fetchCover({...options,signal:artworkRequest.signal});}
     finally{clearTimeout(timer);abort.signal.removeEventListener('abort',abortArtwork);}
    }
    if(!status.isConnected||abort.signal.aborted)return;
    showSongWorkOutcome(progress,'thumbnail',thumbnail?'done':'unavailable',thumbnail?'Cover image received':needsCoverBridge?'Update WuffBridge for SoundCloud covers':'Cover image unavailable');
    remember();destroy();close();
    await importFile(audio,thumbnail,isYouTube?'youtube':'link',()=>retry(state),needsCoverBridge?'update-bridge':undefined);
   }catch(e){if(status.isConnected&&e.name!=='AbortError')issue=importLinkProblem(e,state.url,Boolean(onPlaylist));}
   finally{
    pending=false;
    if(status.isConnected){
     progress.hidden=true;update();
     if(issue){
      status.textContent='';
      error.hidden=false;error.textContent='Import failed: '+issue;
      error.scrollIntoView({block:'nearest'});
     }
    }
   }
  }});
 for(const download of modal.querySelectorAll('a[data-bridge-download]'))download.addEventListener('click',()=>begin(true));
 if(initialState){
  el('youtubeUrl').value=initialState.url;
  el('youtubeAuthorized').checked=initialState.authorized;
 }
 el('youtubeUrl').addEventListener('input',()=>{clearError();update();});
 el('youtubeAuthorized').addEventListener('change',update);
 window.addEventListener('focus',recheckOnFocus);
 modal.addEventListener('close',destroy,{once:true});
 el('youtubeUrl').focus({preventScroll:true});
 void check();
}
