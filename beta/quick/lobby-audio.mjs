export function createLobbyAudio({root, button, status, volumeInput, volumeMirror, volumeValue, preferences}){
  const audio=new Audio();
  audio.preload="none";audio.loop=true;
  const key="wuffbeat-lobby-music-muted";
  const volumeKey="wuffbeat-lobby-music-volume";
  const clampVolume=value=>Math.min(1,Math.max(0,value));
  const initial=Number(preferences());
  let volume=Number.isFinite(initial)?clampVolume(initial):.15;
  let muted=false, source=null, url="", revision=0, blocked=false;
  try{
    muted=localStorage.getItem(key)==="true";
    const saved=localStorage.getItem(volumeKey);
    if(saved!==null&&saved!==""&&Number.isFinite(Number(saved)))volume=clampVolume(Number(saved));
  }catch{}
  function applyVolume(value){
    const percent=Math.round(clampVolume(value)*100);
    volume=percent/100;
    audio.volume=volume;
    for(const input of [volumeInput,volumeMirror])if(input){
      input.value=String(percent);
      input.setAttribute("aria-valuetext",percent+"%");
    }
    if(volumeValue)volumeValue.textContent=percent+"%";
  }
  applyVolume(volume);
  for(const input of [volumeInput,volumeMirror])if(input)input.addEventListener("input",()=>{
    if(!Number.isFinite(input.valueAsNumber))return;
    applyVolume(input.valueAsNumber/100);
    try{localStorage.setItem(volumeKey,String(volume));}catch{}
  });
  const label=()=>{
    button.setAttribute("aria-pressed",String(muted));
    const action=muted?"Unmute lobby music":blocked?"Play lobby music":"Mute lobby music";
    button.dataset.lobbySound=muted?"muted":blocked?"blocked":"playing";
    button.setAttribute("aria-label",action);
    button.title=action;
    status.hidden=!blocked||muted;
  };
  function stop(){
    ++revision;audio.pause();audio.removeAttribute("src");audio.load();
    if(url.startsWith("blob:"))URL.revokeObjectURL(url);
    source=null;url="";blocked=false;root.removeAttribute("data-playing");label();
  }
  function play(){
    if(!source||muted)return;
    const run=++revision;
    void audio.play().then(()=>{
      if(run!==revision)return;
      blocked=false;root.setAttribute("data-playing","");label();
    }).catch(error=>{
      if(run!==revision||error?.name==="AbortError")return;
      blocked=true;root.removeAttribute("data-playing");label();
    });
  }
  function update(track){
    const value=track?.duelAudio instanceof Blob?track.duelAudio:track?.audio??null;
    if(value===source){label();return;}
    stop();
    if(!value)return;
    if(typeof value==="string"){
      const candidate=new URL(value,location.href);
      if(candidate.origin!==location.origin||!["https:","http:"].includes(candidate.protocol))return;
      url=candidate.href;
    }else url=URL.createObjectURL(value);
    source=value;audio.src=url;
    if(!muted)play();
    else label();
  }
  button.onclick=()=>{
    if(blocked&&!muted){play();return;}
    muted=!muted;
    try{localStorage.setItem(key,String(muted));}catch{}
    if(muted){++revision;audio.pause();root.removeAttribute("data-playing");}
    else if(source)play();
    label();
  };
  label();
  return {update,stop,visualState:()=>({time:audio.currentTime,playing:Boolean(source&&!muted&&volume>0&&!audio.paused&&audio.readyState>=2)})};
}
