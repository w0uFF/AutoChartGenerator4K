import {bossSubtitleAt} from "./cinematic-boss-locales.mjs?v=916";
const asset = new URL("../assets/cinematics/purrgath-intro.mp4",import.meta.url);
const style = new URL("../assets/boss-cinematic-872.css?v=916",import.meta.url);

const el=(tag,cls,text)=>{
  const item=document.createElement(tag);
  if(cls)item.className=cls;
  if(text)item.textContent=text;
  return item;
};
function loadStyle(){
  if(!document.querySelector("link[data-boss-cinematic]")){
    const link=el("link");link.rel="stylesheet";link.href=style;link.dataset.bossCinematic="";
    document.head.append(link);
  }
}
export function createBossCinematic({seat,onAction,onCancel,musicVolume,subtitleLanguage}){
  function syncVolume(player){
    const value=Number(musicVolume?.());
    const volume=Number.isFinite(value)?Math.min(1,Math.max(0,value)):.25;
    player.volume=volume;
    player.muted=volume===0;
  }
  let dialog,video,body,action,state,currentId,phase,spare,skipMeter,holdStart=0,holdFrame=0;
  function releaseHold(){
    if(holdFrame)cancelAnimationFrame(holdFrame);
    holdFrame=0;holdStart=0;
    if(skipMeter)skipMeter.value=0;
  }
  function skipKey(event){
    if(event.code!=="Space"||phase!=="intro"||!state?.required.includes(seat))return;
    if(event.type==="keydown"&&event.target===spare)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.type==="keyup"){releaseHold();return;}
    if(event.repeat||holdFrame||action?.disabled)return;
    holdStart=performance.now();
    const tick=stamp=>{
      const progress=Math.min(1,(stamp-holdStart)/850);
      skipMeter.value=progress;
      if(progress>=1){releaseHold();onAction("skip");}
      else holdFrame=requestAnimationFrame(tick);
    };
    holdFrame=requestAnimationFrame(tick);
  }
  function close(){
    releaseHold();
    skipMeter=null;
    window.removeEventListener("keydown",skipKey,true);
    window.removeEventListener("keyup",skipKey,true);
    window.removeEventListener("blur",releaseHold);
    if(video){video.pause();video.removeAttribute("src");video.load();video=null;}
    dialog?.close();dialog?.remove();dialog=null;currentId=null;phase=null;
  }
  function update(snapshot){
    state=snapshot;
    if(state?.phase!=="intro"){close();return;}
    if(!dialog||currentId!==state.id){
      close();
      loadStyle();
      currentId=state.id;
      dialog=el("dialog","boss-cinematic-872");
      dialog.setAttribute("aria-label","Purrgath boss finale");
      dialog.addEventListener("cancel",e=>{e.preventDefault();onCancel?.();});
      dialog.dataset.bossCinematic="";
      document.body.append(dialog);
      dialog.showModal();
      window.addEventListener("keydown",skipKey,true);
      window.addEventListener("keyup",skipKey,true);
      window.addEventListener("blur",releaseHold);
    }
    const participant=state.required.includes(seat);
    if(phase!==state.phase){
      releaseHold();skipMeter=null;
      phase=state.phase;
      if(video){video.pause();video.removeAttribute("src");video.load();video=null;}
      dialog.replaceChildren();
      const cancel=()=>{
        const button=el("button","boss-cinematic-secondary","Back");
        button.type="button";button.addEventListener("click",onCancel);
        return button;
      };
      if(phase==="intro"){
        video=el("video","boss-cinematic-video");video.playsInline=true;video.preload="auto";syncVolume(video);video.src=asset;
        video.addEventListener("ended",()=>{
          if(body)body.textContent="Waiting for the pack…";
          if(participant)onAction("ended");
        },{once:true});
        spare=el("button","boss-cinematic-secondary","Play cinematic");
        spare.type="button";spare.hidden=true;
        const player=video, playButton=spare;
        const play=()=>{syncVolume(player);return player.play().then(()=>{if(video===player)playButton.hidden=true;},()=>{if(video===player)playButton.hidden=false;});};
        spare.addEventListener("click",play);
        body=el("p","boss-cinematic-status");body.setAttribute("aria-live","polite");
        action=el("button","boss-cinematic-secondary",state.required.length===1?"Skip intro":"Vote to skip");
        action.type="button";action.hidden=!participant;
        action.addEventListener("click",()=>onAction("skip"));
        const strip=el("div","boss-cinematic-controls"), hold=el("span","boss-cinematic-hold");
        hold.hidden=!participant;
        skipMeter=el("progress");skipMeter.max=1;skipMeter.value=0;skipMeter.setAttribute("aria-label","Hold Space to skip");
        hold.append(el("small",null,"Hold Space to skip"),skipMeter);
        strip.append(body,spare,hold,action);if(onCancel)strip.append(cancel());
        const lang=subtitleLanguage?.();
        const caption=el("p","boss-cinematic-caption");
        caption.hidden=true;
        if(lang){
          caption.lang=lang;
          const drawCaption=()=>{
            if(video!==player)return;
            const text=player.ended?"":bossSubtitleAt(player.currentTime,lang);
            if(caption.textContent!==text)caption.textContent=text;
            caption.hidden=!text;
          };
          for(const event of ["loadedmetadata","timeupdate","seeked","ended"])video.addEventListener(event,drawCaption);
        }
        dialog.append(video,caption,strip);
        video.addEventListener("error",()=>{
          if(video!==player)return;
          if(body)body.textContent="Cinematic unavailable. Waiting for the pack…";
          spare.hidden=true;
          if(participant)onAction("ended");
        });
        void play();
        action.focus({preventScroll:true});
      }
    }
    syncVolume(video);
    action.disabled=state.skipped.includes(seat)||video.ended;
    if(!video.error&&!video.ended)body.textContent=!participant?"Spectating":state.required.length>1?`${state.skipped.length}/${state.skipNeeded??state.required.length} votes to skip`:"";
  }
  return {update,close};
}

export function playSoloBossCinematic(musicVolume,subtitleLanguage){
  return new Promise(resolve=>{
    const cine=createBossCinematic({seat:0,musicVolume,subtitleLanguage,onCancel(){cine.close();resolve(false);},onAction(action){
      if(action==="ended"||action==="skip"){cine.close();resolve(true);}
    }});
    cine.update({id:1,phase:"intro",required:[0],skipped:[],watched:[],ready:[]});
  });
}
