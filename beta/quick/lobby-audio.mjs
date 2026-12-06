export function createLobbyAudio({root, button, status, preferences}){
  const audio=new Audio();
  audio.preload="none";audio.loop=true;
  const key="wuffbeat-lobby-music-muted";
  let muted=false, source=null, url="", revision=0, blocked=false;
  try{muted=localStorage.getItem(key)==="true";}catch{}
  const label=()=>{
    button.setAttribute("aria-pressed",String(muted));
    button.textContent=muted?"Unmute lobby music":blocked?"Play lobby music":"Mute lobby music";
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
    const volume=Number(preferences());
    audio.volume=Number.isFinite(volume)?Math.min(1,Math.max(0,volume)):.6;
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
  return {update,stop};
}
