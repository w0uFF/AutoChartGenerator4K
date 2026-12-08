const asset = new URL("../assets/cinematics/purrgath-intro.mp4",import.meta.url);
const poster = new URL("../assets/side-stage/purrgath-871.webp",import.meta.url);
const style = new URL("../assets/boss-cinematic-872.css?v=892",import.meta.url);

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
export function createBossCinematic({seat,onAction,onCancel}){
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
    if(!state){close();return;}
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
        video=el("video","boss-cinematic-video");video.playsInline=true;video.preload="auto";video.src=asset;
        video.addEventListener("ended",()=>{
          if(body)body.textContent="Waiting for the pack…";
          if(participant)onAction("ended");
        },{once:true});
        spare=el("button","boss-cinematic-secondary","Play cinematic");
        spare.type="button";spare.hidden=true;
        const play=()=>video?.play().then(()=>{spare.hidden=true;},()=>{spare.hidden=false;});
        spare.addEventListener("click",play);
        body=el("p","boss-cinematic-status");body.setAttribute("aria-live","polite");
        action=el("button","boss-cinematic-secondary",state.required.length===1?"Skip intro":"Vote to skip");
        action.type="button";action.hidden=!participant;
        action.addEventListener("click",()=>onAction("skip"));
        const strip=el("div","boss-cinematic-controls"), hold=el("span","boss-cinematic-hold");
        hold.hidden=!participant;
        skipMeter=el("progress");skipMeter.max=1;skipMeter.value=0;skipMeter.setAttribute("aria-label","Hold Space to skip");
        hold.append(el("small",null,"Hold Space to skip"),skipMeter);
        strip.append(body,spare,hold,action);if(onCancel)strip.append(cancel());dialog.append(video,strip);
        video.addEventListener("error",()=>{
          if(body)body.textContent=participant?"Cinematic unavailable. Vote to continue.":"Cinematic unavailable.";
          spare.hidden=true;
        });
        void play();
        action.focus({preventScroll:true});
      }else{
        const card=el("div","boss-cinematic-ready");
        const art=el("img","boss-cinematic-portrait");art.src=poster;art.alt="";
        const content=el("div","boss-cinematic-brief");
        const label=el("p","boss-cinematic-label","BOSS FINALE");
        const title=el("h2",null,"Take back the beat");
        const instructions=el("p",null,"Purrgath’s ship pulls in kibble with every beat. Play his song better than he does to shut off the beam and save Earth’s kibble.");
        body=el("p","boss-cinematic-status");body.setAttribute("aria-live","polite");
        action=el("button","boss-cinematic-primary","Ready");
        action.type="button";action.hidden=!participant;
        action.addEventListener("click",()=>onAction("ready"));
        const commands=el("div","boss-cinematic-commands");commands.append(action);
        if(onCancel)commands.append(cancel());
        content.append(label,title,instructions,body,commands);card.append(art,content);dialog.append(card);
        action.focus({preventScroll:true});
      }
    }
    if(phase==="intro"){
      action.disabled=state.skipped.includes(seat);
      if(!video.error&&!video.ended)body.textContent=!participant?"Spectating":state.required.length>1?`${state.skipped.length}/${state.required.length} voted to skip`:"";
    }else{
      action.disabled=state.ready.includes(seat);
      if(action.disabled)action.textContent="Ready ✓";
      body.textContent=state.ready.length===state.required.length?"Starting…":`${state.ready.length}/${state.required.length} ready`;
    }
  }
  return {update,close};
}

export function playSoloBossCinematic(){
  return new Promise(resolve=>{
    let state={id:1,phase:"intro",required:[0],skipped:[],watched:[],ready:[]};
    const cine=createBossCinematic({seat:0,onCancel(){cine.close();resolve(false);},onAction(action){
      if(state.phase==="intro"&&(action==="ended"||action==="skip")){
        state={...state,phase:"ready"};cine.update(state);
      }else if(state.phase==="ready"&&action==="ready"){cine.close();resolve(true);}
    }});
    cine.update(state);
  });
}
