import {createDiscordPresence, playingPresence} from "../runtime/discord-presence.mjs?v=status-only";
import {fetchYouTubeSetup, helperWasPaired} from "../src/youtube-import.js?v=discord-presence";
import {loadRunLibrary} from "./catalog.mjs?v=catalog-1039";
import {ACTIONS,DIFFICULTIES,varyRunChart} from "./chart.mjs?v=three-actions";
import {generateRunCharts} from "./generate.mjs?v=three-actions";
import {RunSession} from "./session.mjs?v=connectors3";
import {makeYard,loadYardArt} from "./yard.mjs?v=pause-companion-hd";
import {DEFAULT_BINDINGS,CONTROL_PRESETS,presetFor,visibleWritingKey,BINDING_NAMES,keyLabel,readBindings,readAlternates,assignInput,actionForInput,mouseInput,bindingCue,INPUT_SHAPES,shapeIsFilled} from "./controls.mjs?v=layout-presets";
import {gamepadProfile,padBindings,padAlternates,assignPad,padCue,pressedPadInputs,padPresetFor,applyPadPreset} from "./gamepad.mjs?v=pad-presets";
import {assertReplay,makeReplay,ReplayCursor,startVideoCapture,canRecordVideo} from "./replay.mjs?v=worlds-restored";
import {COMPANIONS,THEMES,pickRunPacks} from "./packs.mjs?v=worlds-restored";

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const embedded=window.parent!==window&&params.has("embed"),controlsOnly=embedded&&params.get("embed")==="controls";
const postRun=(type,detail={})=>{if(embedded)window.parent.postMessage({channel:"wuffbeat-run",type,...detail},location.origin);};
let replayRequest=null, runVolume=.60, embeddedReady=!embedded;
const $tracks=$("tracks"),$status=$("status"),$library=$("library");
const bindButtons=Array.from(document.querySelectorAll("[data-bind],[data-alt-bind]"));
const bindStorage="wuffrun-keybinds-v1",altStorage="wuffrun-alt-keybinds-v1",hintStorage="wuffrun-input-hints-v1";
const padStorage="wuffrun-gamepad-bindings-v1";
let padSettings={},activePad=null,activePadCues=null;
const padStates=new Map();
let showInputHints=true;
const keyLayout=new Map();
let layoutsReady=false,layoutRequest=0;
let bindings={...DEFAULT_BINDINGS},alternate=readAlternates(null,bindings),bindingTarget=null;
try{
  bindings=readBindings(JSON.parse(localStorage.getItem(bindStorage)));
  alternate=readAlternates(JSON.parse(localStorage.getItem(altStorage)),bindings);
  showInputHints=localStorage.getItem(hintStorage)!=="off";
  const savedPads=JSON.parse(localStorage.getItem(padStorage));
  if(savedPads&&typeof savedPads==="object"&&!Array.isArray(savedPads))padSettings=savedPads;
}catch{}
const volumeStorage="wuffrun-volume-v1",sizeStorage="wuffrun-size-v1",sizePresets={full:1,comfort:.75,compact:.60};
let volumeOverride=null, sizePreset="full";
try{
  const saved=localStorage.getItem(volumeStorage);
  if(saved!==null&&Number.isFinite(Number(saved)))volumeOverride=Math.max(0,Math.min(1,Number(saved)));
  const size=localStorage.getItem(sizeStorage);
  if(Object.hasOwn(sizePresets,size))sizePreset=size;
}catch{}
const clockLabel=t=>[Math.floor(Math.max(0,t)/60),String(Math.floor(Math.max(0,t)%60)).padStart(2,"0")].join(":");
const actions=Array.from(document.querySelectorAll("[data-action]"));
const heldInputs=new Map();
const consumedMouse=new Map();
let pointerType="mouse";
let library=[],selected=null,stage=null,ctx=null,prepared=null,run=null;
const standalonePresence=parent===window?createDiscordPresence({
  setup:fetchYouTubeSetup,paired:helperWasPaired,
  getState:()=>run?.presenceStarted?playingPresence("WuffRun",run.track.title,DIFFICULTIES[run.chart.difficulty].label):{context:"menu"},
}):null;
let equipped=null,lookVersion=0,lookLoading=false,acceptedLook=null;
const lastWorldKey="wuffrun-last-world-v1";
let lastPlayedWorld=null;
try{lastPlayedWorld=localStorage.getItem(lastWorldKey);}catch{}
let loading=false,toggleBusy=false,sequence=0,raf=0,localId=0;

function setStatus(text){$status.textContent=text;}
function setControls(){
  const blocked=loading||Boolean(run);
  for(const node of [$("start"),$("heroStart")])node.disabled=blocked||lookLoading||!stage||!selected||!embeddedReady;
  $("difficulty").disabled=blocked;
  const changingAllowed=!loading&&(!run&&!replayRequest||run?.paused&&!run.replay&&!run.dead&&!toggleBusy);
  $("chooseDog").disabled=$("chooseWorld").disabled=!changingAllowed;
  for(const id of ["resume","restart","pauseDifficultySelect"])$(id).disabled=lookLoading;
  $("runSettings").hidden=controlsOnly;
  $("runLook").hidden=Boolean(run?.replay||replayRequest)||($("companionChoice").hidden&&$("worldChoice").hidden);
  $("search").disabled=$("import").disabled=blocked;
  for(const btn of $tracks.querySelectorAll("button"))btn.disabled=blocked;
  $("pause").disabled=!run||run.paused||run.dead;
  for(const button of bindButtons)button.disabled=loading||Boolean(run?.dead);
  const editing=!run||run.paused&&!run.replay&&!run.dead;
  $("runKeyPreset").value=activePad?padPresetFor(padSettings,activePad):presetFor(bindings);
  $("runPresetRow").hidden=!editing;
  for(const button of bindButtons)if(button.dataset.altBind)button.hidden=!editing;
  paintBindings(false);
}
function renderLibrary(){
  const query=$("search").value.trim().toLocaleLowerCase();
  const matches=library.filter(t=>`${t.title} ${t.group}`.toLocaleLowerCase().includes(query));
  const result=document.createDocumentFragment();
  for(const t of matches){
    const button=document.createElement("button"),copy=document.createElement("span");
    button.type="button";button.className="track";button.dataset.track=t.id;
    button.setAttribute("aria-pressed",String(t.id===selected?.id));
    const cover=t.cover?document.createElement("img"):document.createElement("span");
    if(t.cover){cover.src=t.cover;cover.alt="";cover.loading="lazy";}
    else {cover.className="track-icon";cover.textContent="♫";cover.setAttribute("aria-hidden","true");}
    copy.className="track-copy";
    const title=document.createElement("strong"),group=document.createElement("span");
    title.textContent=t.title;group.textContent=t.group;
    copy.append(title,group);button.append(cover,copy);result.append(button);
    button.addEventListener("click",()=>choose(t));
  }
  if(!matches.length){const empty=document.createElement("p");empty.textContent="No matching songs.";result.append(empty);}
  $tracks.replaceChildren(result);
  setControls();
}
function choose(t){
  if(loading||run)return;
  selected=t;
  $("chosen").textContent=t.title;
  $("chosenGroup").textContent=t.group;
  for(const btn of $tracks.querySelectorAll("button"))btn.setAttribute("aria-pressed",String(btn.dataset.track===t.id));
  setStatus(t.file?"Ready to analyse your local audio.":"Ready · "+t.title);
  setControls();
}
function getAudio(){
  const Runtime=window.AudioContext||window.webkitAudioContext;
  if(!Runtime)throw Error("This browser does not support Web Audio.");
  ctx??=new Runtime({latencyHint:"interactive"});
  return ctx;
}
async function prepare(t,replay=null){
  if(!replay&&prepared?.id===t.id&&prepared.track===t)return prepared;
  const audio=getAudio();
  const file=async()=>{
    if(t.file)return t.file.arrayBuffer();
    if(t.bytes instanceof ArrayBuffer)return t.bytes.slice(0);
    if(typeof t.audio!=="string")throw Error("The audio source for this run is no longer available.");
    const response=await fetch(t.audio);
    if(!response.ok)throw Error("The audio could not load.");
    return response.arrayBuffer();
  };
  const decode=async()=>audio.decodeAudioData(await file());
  let buffer,charts;
  if(replay){
    const chart=assertReplay(replay).chart;
    buffer=await decode();
    if(Math.abs(chart.duration-buffer.duration)>.25)throw Error("The original audio does not match this replay.");
    return {buffer,charts:{[chart.difficulty]:chart}};
  }
  if(t.charts){
    [buffer,charts]=[await decode(),t.charts];
  }else if(t.file){
    buffer=await decode();
    if(buffer.duration<6||buffer.duration>900)throw Error("Choose audio between six seconds and fifteen minutes.");
    setStatus("Finding the beats and building a course…");
    charts=await generateRunCharts(buffer);
  }else{
    const staticCharts=async()=>{
      const response=await fetch(new URL(`./charts/${encodeURIComponent(t.id)}.json?v=three-actions`,import.meta.url));
      if(!response.ok)throw Error("The course could not load.");
      return response.json();
    };
    [buffer,charts]=await Promise.all([decode(),staticCharts()]);
  }
  for(const level of Object.keys(DIFFICULTIES)){
    const c=varyRunChart(charts[level]);
    if(c.difficulty!==level||Math.abs(c.duration-buffer.duration)>.25)throw Error("The course does not match the track.");
    if(c!==charts[level])charts={...charts,[level]:c};
  }
  return (prepared={id:t.id,track:t,buffer,charts});
}
function labelRun(r){
  $("score").textContent=new Intl.NumberFormat().format(r.session.result().score);
  $("combo").textContent=r.session.combo;
  const life=$("life");life.value=r.session.health;life.toggleAttribute("data-low",r.session.health<=30);
}
function now(r){
  const stamp=ctx.getOutputTimestamp?.();
  const out=stamp?.contextTime>0&&stamp.performanceTime>0?
    Math.min(ctx.currentTime,stamp.contextTime+(performance.now()-stamp.performanceTime)/1000):ctx.currentTime;
  return (r.elapsed=Math.max(r.elapsed??-Infinity,out-r.start));
}
function drawFrame(){
  if(!run||run.paused||run.dead)return;
  const r=run,t=now(r),display=Math.max(0,t);
  if(!r.replay&&!r.presenceStarted&&t>=0){r.presenceStarted=true;postRun("presence",{active:true});standalonePresence?.changed();}
  if(r.replay){
    while(r.visualIndex<r.visuals.length&&r.visuals[r.visualIndex].change.t<=t){
      const {pair,art}=r.visuals[r.visualIndex++];
      applyLook(pair,art);
    }
    r.cursor.advance(t,r.session,event=>{
      const button=actions.find(a=>a.dataset.action===event.action);
      button?.classList.toggle("active",event.down);
      if(event.down)stage.move(event.action,event.t);
    });
    if(r.replay.failed&&t>=r.replay.endedAt){fallOut(r,r.replay.endedAt);return;}
  }else r.session.advance(t);
  if(r.dead)return;
  $("time").textContent=clockLabel(display)+" / "+clockLabel(run.chart.duration);
  $("progressBar").value=Math.min(1,display/run.chart.duration);
  stage.draw(t,run.session);
  r.capture?.draw({score:r.session.result(),title:r.track.title,t,countdown:t<0?Math.ceil(-t):null});
  raf=requestAnimationFrame(drawFrame);
}
function idle(){
  $("coverLookDock").append($("runLook"));
  showRunSettings(false);
  cancelAnimationFrame(raf);
  stage.draw(0,null,{idle:true});
  $("hud").hidden=true;$("pauseLayer").hidden=true;$("cover").hidden=false;
  $("progressBar").value=0;
  $("time").textContent="0:00";
  setControls();
}
function stop({preserveCapture=false}={}){
  heldInputs.clear();
  for(const button of actions)button.classList.remove("active");
  if(!run)return;
  const old=run;run=null;
  if(old.presenceStarted){postRun("presence",{active:false});standalonePresence?.changed();}
  if(!preserveCapture&&old.capture)void old.capture.stop(true).catch(()=>{});
  old.source.onended=null;
  try{old.source.stop();}catch{}
  old.source.disconnect();
  old.gain.disconnect();old.captureGain?.disconnect();
  old.gain=null;
  cancelAnimationFrame(raf);
  stage.reset();
}
function finish(r,{failed=false}={}){
  if(run!==r||r.dead&&!failed)return;
  if(!failed){
    r.session.advance(r.chart.duration+.5);
    if(r.dead)return;
  }
  const score=r.session.result();
  const video=r.capture?.stop();
  if(!r.replay&&embedded){
    try{
      const replay=makeReplay({chart:r.chart,events:r.events,companion:r.initialLook.companion,theme:r.initialLook.theme,appearance:r.appearance.length?r.appearance:undefined,
        endedAt:failed?Math.max(0,Math.min(r.chart.duration+.5,r.failedAt)):r.chart.duration,failed});
      postRun("result",{replay,score,failed,track:{id:r.track.id,title:r.track.title}});
    }catch(error){postRun("error",{message:error.message});}
  }
  stop({preserveCapture:Boolean(video)});
  idle();
  if(video){
    const title=r.track.title+" · WuffRun";
    setStatus("Finishing your video…");
    void video.then(blob=>{
      if(!blob)throw Error("No replay video was captured.");
      if(embedded)postRun("video",{blob,mime:blob.type,title,duration:r.replay.endedAt+(failed?1.1:0)+3});
      else downloadVideo(blob,title);
      setStatus("Replay video ready.");
    }).catch(error=>{setStatus(error.message);postRun("error",{message:error.message});});
    return;
  }
  if(r.replay){setStatus("Replay ended · "+r.track.title);return;}
  $("results-title").textContent=failed?"Run failed":"Track complete";
  $("resultsTrack").textContent=r.track.title+" · "+DIFFICULTIES[r.chart.difficulty].label;
  const fmt=new Intl.NumberFormat();
  const stats=[];
  for(const [name,value] of [["Accuracy",score.accuracy.toFixed(2)+"%"],["Score",fmt.format(score.score)],
    ["Max combo",fmt.format(score.maxCombo)],["Perfect",fmt.format(score.perfect)],["Good",fmt.format(score.good)],["Miss",fmt.format(score.miss)]]){
    const div=document.createElement("div"),term=document.createElement("dt"),valueEl=document.createElement("dd");
    term.textContent=name;valueEl.textContent=value;div.append(term,valueEl);stats.push(div);
  }
  $("resultsStats").replaceChildren(...stats);
  $("resultsMastery").textContent="";
  $("resultsMastery").hidden=true;
  $("results").showModal();
  setStatus((failed?"Run failed · ":"Track complete · ")+r.track.title);
}
function fallOut(r,at){
  if(!r||r.dead||run!==r)return;
  r.dead=true;r.failedAt=at;cancelAnimationFrame(raf);
  r.source.onended=null;
  const cutoff=ctx.currentTime;
  r.gain.gain.cancelScheduledValues(cutoff);
  r.gain.gain.setTargetAtTime(0,cutoff,.035);
  r.captureGain?.gain.setTargetAtTime(0,cutoff,.035);
  try{r.source.stop(cutoff+.15);}catch{}
  setControls();
  const began=performance.now();
  function descend(time){
    if(run!==r)return;
    const fall=Math.max(0,(time-began)/1000);
    stage.draw(at,r.session,{paused:true,fall});
    r.capture?.draw({score:r.session.result(),title:r.track.title,t:at+fall});
    if(fall<1.10)raf=requestAnimationFrame(descend);
    else finish(r,{failed:true});
  }
  raf=requestAnimationFrame(descend);
}
function play(payload,track,difficulty,replay=null,exportVideo=false,visuals=[]){
  const chart=payload.charts[difficulty],source=ctx.createBufferSource(),gain=ctx.createGain();
  const capture=exportVideo?startVideoCapture($("yard"),ctx,$("yardCues")):null;
  source.buffer=payload.buffer;gain.gain.value=volumeOverride??runVolume;source.connect(gain);gain.connect(ctx.destination);
  const captureGain=capture?ctx.createGain():null;
  if(captureGain){captureGain.gain.value=.60;source.connect(captureGain);captureGain.connect(capture.audio);}
  stage.reset();
  const start=ctx.currentTime+3;
  const session=new RunSession(chart,{onJudge:(note,kind,at)=>{stage.feedback(note,kind,at,chart.route);if(run){labelRun(run);if(run.session.failed&&!run.replay)fallOut(run,at);}}});
  const r={source,gain,start,session,track,chart,initialLook:equipped,appearance:[],visualIndex:0,visuals,paused:false,events:[],replay,capture,captureGain,cursor:replay?new ReplayCursor(replay):null};
  if(capture){
    try{capture.begin();}catch(error){source.disconnect();gain.disconnect();captureGain?.disconnect();throw error;}
  }
  run=r;
  source.onended=()=>{
    if(!replay)return finish(r);
    r.cursor.advance(replay.endedAt,r.session);
    if(replay.failed)fallOut(r,replay.endedAt);else finish(r);
  };
  source.start(start);
  $("cover").hidden=true;$("hud").hidden=false;$("pauseLayer").hidden=true;
  labelRun(r);
  setStatus((exportVideo?"Recording replay · ":replay?"Watching replay · ":"Playing ")+track.title+" · "+DIFFICULTIES[difficulty].label);
  setControls();
  $("yard").focus({preventScroll:true});
  cancelAnimationFrame(raf);raf=requestAnimationFrame(drawFrame);
}
function fillStageChoices(){
  const dog=$("chooseDog"),world=$("chooseWorld");
  for(const [id,pack] of Object.entries(COMPANIONS))dog.add(new Option(pack.label,id));
  world.add(new Option("Random world","random"));
  for(const [id,pack] of Object.entries(THEMES))world.add(new Option(pack.label,id));
  $("companionChoice").hidden=dog.options.length<=1;
  $("worldChoice").hidden=Object.keys(THEMES).length<=1;
  world.value=Object.keys(THEMES)[0];
  try{
    const previous=JSON.parse(localStorage.getItem("wuffrun-packs-v1")||"{}");
    if(Object.hasOwn(COMPANIONS,previous?.companion))dog.value=previous.companion;
    if(!$("worldChoice").hidden&&(previous?.theme==="random"||Object.hasOwn(THEMES,previous?.theme)))world.value=previous.theme;
  }catch{}
  acceptedLook={dog:dog.value,world:world.value};
  dog.onchange=world.onchange=event=>void changeLook(event.target===world);
}
function applyLook(pair,art){
  if(art)stage.setArt(art);
  equipped=pair;
  $("activeDog").textContent=COMPANIONS[pair.companion].label.toUpperCase();
  $("activeWorld").textContent=THEMES[pair.theme].label;
  $("courseName").textContent=COMPANIONS[pair.companion].label.toUpperCase()+"’S COURSE";
}
async function setStage({roll=false,replay=null,keepWorld=false,guard=()=>true,forRun=false}={}){
  const requested=replay?.theme??$("chooseWorld").value,companion=replay?.companion??$("chooseDog").value;
  const theme=keepWorld||(!roll&&requested==="random")?(equipped?.theme??Object.keys(THEMES)[0]):requested;
  const pair=pickRunPacks({theme,companion,previousTheme:forRun?(lastPlayedWorld??equipped?.theme):equipped?.theme});
  if(pair.theme===equipped?.theme&&pair.companion===equipped?.companion)return stage;
  if(stage){
    const art=await loadYardArt(pair);
    if(!guard())return stage;
    applyLook(pair,art);
  }else{
    stage=await makeYard($("yard"),{...pair,cueCanvas:$("yardCues"),companionCanvas:$("yardCompanion"),inputHint:action=>showInputHints?inputCue(action):null});
    applyLook(pair);
  }
  return stage;
}
async function changeLook(worldChanged){
  if(!stage||loading||replayRequest||run&&(!run.paused||run.replay||run.dead||toggleBusy))return;
  const owner=run, previous=equipped, ticket=++lookVersion;
  const stillCurrent=()=>ticket===lookVersion&&run===owner;
  lookLoading=true;setControls();
  try{
    await setStage({roll:worldChanged,keepWorld:!worldChanged&&$("chooseWorld").value==="random",guard:stillCurrent});
    if(!stillCurrent())return;
    if(owner){
      const t=Math.min(owner.chart.duration,Math.max(-3,now(owner)));
      if(equipped!==previous){
        const change={t,...equipped};
        if(owner.appearance.at(-1)?.t===t)owner.appearance[owner.appearance.length-1]=change;
        else owner.appearance.push(change);
      }
      stage.draw(now(owner),owner.session,{paused:true});
    }else stage.draw(0,null,{idle:true});
    acceptedLook={dog:$("chooseDog").value,world:$("chooseWorld").value};
    try{localStorage.setItem("wuffrun-packs-v1",JSON.stringify({companion:acceptedLook.dog,theme:acceptedLook.world}));}catch{}
  }catch(error){
    if(stillCurrent()){
      $("chooseDog").value=acceptedLook.dog;$("chooseWorld").value=acceptedLook.world;
      setStatus(error.message);
    }
  }finally{if(ticket===lookVersion){lookLoading=false;setControls();}}
}
async function replayVisuals(replay){
  return Promise.all((replay?.appearance??[]).map(async change=>{
    const pair=pickRunPacks(change);
    return {change,pair,art:await loadYardArt(pair)};
  }));
}
function inputCue(action){
  return activePadCues?.[action]??bindingCue(bindings[action],keyLayout);
}
function refreshPadCues(){
  const map=activePad&&padBindings(padSettings,activePad);
  activePadCues=map&&Object.fromEntries(Object.entries(map).map(([action,code])=>[action,padCue(activePad,code)]));
}
function paintKeycap(node,cue){
  node.replaceChildren();
  if(cue.shape){
    const ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    path.setAttribute("d",INPUT_SHAPES[cue.shape]);
    path.setAttribute("fill",shapeIsFilled(cue.shape)?"currentColor":"none");
    path.setAttribute("stroke",shapeIsFilled(cue.shape)?"none":"currentColor");
    path.setAttribute("stroke-width","2.8");
    path.setAttribute("stroke-linecap","round");
    path.setAttribute("stroke-linejoin","round");
    svg.append(path);
    node.append(svg);
    if(cue.pad&&/^[LR]S$/.test(cue.label??""))node.prepend(document.createTextNode(cue.label+" "));
  }else node.textContent=cue.label??"";
  node.style.color=cue.ink??"";
}
const bindingInfo=button=>button?.dataset.altBind?{action:button.dataset.altBind,slot:"alt"}:button?.dataset.bind?{action:button.dataset.bind,slot:"main"}:null;
const sameBinding=(a,b)=>a?.action===b?.action&&a?.slot===b?.slot;
const bindingAvailable=()=>!loading&&!toggleBusy&&(!run||(run.paused&&!run.dead&&!run.replay));
function paintBindings(refreshPreview=true){
  const canBind=bindingAvailable(),padAlt=activePad&&padAlternates(padSettings,activePad);
  for(const button of bindButtons){
    const target=bindingInfo(button),{action,slot}=target,isAlt=slot==="alt";
    const altKey=isAlt?(activePad?padAlt[action]:alternate[action]):null;
    const cue=isAlt?(altKey?(activePad?padCue(activePad,altKey):bindingCue(altKey,keyLayout)):{label:"+"}):inputCue(action);
    const code=isAlt?altKey:bindings[action];
    const key=activePad?(cue.name??"Unassigned"):cue.shape?"Arrow "+cue.shape:code?keyLabel(code,keyLayout):"Unassigned";
    const active=canBind&&sameBinding(target,bindingTarget);
    const name=BINDING_NAMES[action]+(isAlt?" alternate":"");
    paintKeycap(button.querySelector("kbd"),active?{label:"…"}:activePad?cue:{...cue,label:code?key:"+"});
    button.setAttribute("aria-label",!canBind?name:active?"Press an input for "+name:"Change "+name+" input: "+key);
    button.toggleAttribute("data-binding",active);
    button.title=!canBind?name:active?"Press a keyboard, mouse or controller button. Escape cancels."+(isAlt?" Delete clears.":""):"Change "+name+" input: "+key;
  }
  $("runKeyPreset").value=activePad?padPresetFor(padSettings,activePad):presetFor(bindings);
  if(refreshPreview&&!run)stage?.draw(0,null,{idle:true});
  else if(refreshPreview&&run?.paused&&!run.dead)stage?.draw(now(run),run.session,{paused:true});
}
async function refreshKeyLayout(){
  const request=++layoutRequest;
  try{
    const live=await navigator.keyboard?.getLayoutMap?.();
    if(request!==layoutRequest||!live?.size)return;
    for(const [code,key] of live)if(visibleWritingKey(code,key))keyLayout.set(code,key);
    layoutsReady=true;
    paintBindings();
  }catch{}
}
function learnKeyLayout(event){
  if(layoutsReady||event.repeat||event.isComposing||event.shiftKey||event.metaKey||event.altKey||event.ctrlKey||!event.isTrusted)return;
  if(!visibleWritingKey(event.code,event.key)||keyLayout.get(event.code)===event.key)return;
  keyLayout.set(event.code,event.key);
  if([...(Object.values(bindings)),...(Object.values(alternate))].includes(event.code))paintBindings();
}
function showInputDevice(profile=null,index=null){
  if((activePad?.key??null)===(profile?.key??null)&&(activePad?.index??null)===index)return;
  activePad=profile?{...profile,index}:null;
  refreshPadCues();
  paintBindings();
}
function stopBinding(status){
  if(!bindingTarget)return;
  bindingTarget=null;paintBindings();
  if(status)setStatus(status);
}
paintBindings();
document.addEventListener("pointerdown",event=>{
  pointerType=event.pointerType||"mouse";
  if(pointerType!=="mouse"&&bindingTarget&&!event.target.closest?.("[data-bind],[data-alt-bind]"))stopBinding("Binding unchanged.");
},{capture:true});
for(const button of bindButtons)button.onclick=()=>{
  if(!bindingAvailable())return;
  const target=bindingInfo(button);
  if(sameBinding(bindingTarget,target)){stopBinding("Binding unchanged.");return;}
  bindingTarget=target;paintBindings();
  setStatus("Press an input for "+BINDING_NAMES[target.action]+(target.slot==="alt"?" (alternate). Escape cancels; Delete clears.":". Escape cancels."));
};
async function start(){
  if(loading||lookLoading||run||!stage||!selected||!embeddedReady)return;
  stopBinding();
  const request=replayRequest, replay=request?.replay??null, exportVideo=Boolean(request?.exportVideo);
  if(exportVideo&&!canRecordVideo($("yard"))){const message="Video export is not supported by this browser.";setStatus(message);postRun("error",{message});return;}
  const ticket=++sequence, track=selected, level=replay?.difficulty??$("difficulty").value;
  loading=true;setControls();setStatus("Loading "+track.title+"…");
  try{
    await getAudio().resume();
    const [payload,,visuals]=await Promise.all([prepare(track,replay),setStage({roll:true,replay,forRun:!replay}),replayVisuals(replay)]);
    if(sequence!==ticket)return;
    if(ctx.state!=="running")await ctx.resume();
    play(payload,track,level,replay,exportVideo,visuals);
    if(!replay){
      lastPlayedWorld=equipped.theme;
      try{localStorage.setItem(lastWorldKey,lastPlayedWorld);}catch{}
    }
  }catch(error){const message=error.message||"This track could not start.";setStatus(message);if(embedded)postRun("error",{message});}
  finally{loading=false;setControls();}
}
function showRunSettings(paused){
  $(paused?"pauseSettingsDock":"coverSettingsDock").append($("runSettings"));
  $("pauseDifficultyRow").hidden=Boolean(run?.replay||replayRequest);
  $("pauseDifficultyHint").hidden=!paused;
  $("pauseDifficultySelect").value=paused&&run?run.chart.difficulty:$("difficulty").value;
  syncRunOptions();
}
async function pause(){
  if(!run||run.paused||run.dead||toggleBusy)return;
  const owned=run;toggleBusy=true;
  try{
    await ctx.suspend();
    if(run!==owned)return;
    owned.paused=true;owned.capture?.pause();cancelAnimationFrame(raf);
    showRunSettings(true);
    $("pauseLookDock").append($("runLook"));
    stage.draw(now(owned),owned.session,{paused:true});
    toggleBusy=false;
    $("pauseLayer").hidden=false;setControls();$("resume").focus();
    setStatus(owned.replay?"Paused · "+owned.track.title:"Paused · Select Jump, Slide, or Paw to rebind it.");
  }catch{setStatus("The audio could not pause.");}
  finally{toggleBusy=false;}
}
async function resume(){
  if(!run?.paused||toggleBusy||lookLoading)return;
  stopBinding();
  const owned=run;toggleBusy=true;
  try{
    await ctx.resume();
    if(run!==owned)return;
    owned.paused=false;owned.capture?.resume();$("pauseLayer").hidden=true;setControls();
    setStatus("Playing "+owned.track.title);$("yard").focus({preventScroll:true});raf=requestAnimationFrame(drawFrame);
  }catch{setStatus("The audio could not resume.");}
  finally{toggleBusy=false;}
}
function syncRunOptions(){
  const percent=Math.round((volumeOverride??runVolume)*100);
  $("runVolume").value=String(percent);
  $("runVolumeValue").value=percent+"%";
  document.querySelectorAll('input[name="wuffRunSize"]').forEach(input=>{input.checked=input.value===sizePreset;});
  document.documentElement.style.setProperty("--wuffrun-size",String(sizePresets[sizePreset]));
  document.documentElement.dataset.stageSize=sizePreset;
}
function restartLevel(level){
  if(!run?.paused||run.dead||run.replay||!Object.hasOwn(DIFFICULTIES,level)||level===run.chart.difficulty)return;
  stopBinding();stop();idle();
  $("difficulty").value=level;
  $("embeddedDifficulty").textContent=DIFFICULTIES[level].label;
  void start();
}
function closeEmbedded(){
  if(!embedded)return;
  ++sequence;stopBinding();stop();postRun("close");
}
function backToLibrary(){
  if(embedded){closeEmbedded();return;}
  stopBinding();stop();
  idle();
  setStatus("Ready · "+(selected?.title??"Choose a song"));
  $("start").focus({preventScroll:false});
}
function press(action,source){
  const r=run;
  if(!r||r.replay||r.paused||r.dead||toggleBusy||heldInputs.has(source))return;
  const t=now(r);
  if(t<0||t>=r.chart.duration)return;
  const already=[...heldInputs.values()].includes(action);
  heldInputs.set(source,action);
  if(already)return;
  if(embedded)r.events.push({action,t,down:true});
  stage.move(action,t);
  const button=actions.find(a=>a.dataset.action===action);
  button.classList.add("active");
  r.session.input(action,t);
}
function release(source){
  const action=heldInputs.get(source);
  if(!action)return;
  heldInputs.delete(source);
  if([...heldInputs.values()].includes(action))return;
  actions.find(a=>a.dataset.action===action)?.classList.remove("active");
  if(run&&!run.replay&&!run.dead){
    const at=Math.min(run.chart.duration,Math.max(0,now(run)));
    if(embedded)run.events.push({action,t:at,down:false});
    run.session.release(action,at);
  }
}
for(const button of actions){
  button.addEventListener("pointerdown",event=>{
    if(!run||run.paused||run.replay||event.button!==0)return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    press(button.dataset.action,"pointer:"+event.pointerId);
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])
    button.addEventListener(type,event=>release("pointer:"+event.pointerId));
  button.addEventListener("click",event=>{
    if(!run||run.paused||run.replay||event.detail!==0)return;
    press(button.dataset.action,"assistive");
    release("assistive");
  });
}
function saveKeyboardBindings(){
  try{localStorage.setItem(bindStorage,JSON.stringify(bindings));localStorage.setItem(altStorage,JSON.stringify(alternate));}catch{}
}
function applyPreset(value){
  if(!bindingAvailable())return;
  const padPreset=applyPadPreset(padSettings,value);
  if(padPreset){
    stopBinding();
    padSettings=padPreset.saved;
    try{localStorage.setItem(padStorage,JSON.stringify(padSettings));}catch{}
    const index=[...padStates].find(([,state])=>state.profile.key===padPreset.profile.key)?.[0]??null;
    showInputDevice(padPreset.profile,index);
    refreshPadCues();
    paintBindings();
    const label=$("runKeyPreset").selectedOptions[0].textContent;
    setStatus(label+" preset selected. Controllers without a standard mapping can be bound manually.");
    return;
  }
  if(!Object.hasOwn(CONTROL_PRESETS,value))return;
  stopBinding();
  bindings={...CONTROL_PRESETS[value]};
  alternate=readAlternates(alternate,bindings);
  saveKeyboardBindings();showInputDevice();
  paintBindings();
  setStatus(value==="keyboard"?"Keyboard preset selected.":"Keyboard + mouse preset selected.");
}
function bindInput(code){
  const {action,slot}=bindingTarget,noun=BINDING_NAMES[action]+(slot==="alt"?" alternate":"");
  const result=assignInput(bindings,alternate,action,slot,code);
  if(result.conflict){setStatus("That input is already used for "+BINDING_NAMES[result.conflict]+". Try another.");return;}
  if(result.error){setStatus("That input is reserved. Try another, or press Escape to cancel.");return;}
  bindings=result.primary;
  alternate=result.alternate;
  showInputDevice();
  saveKeyboardBindings();
  stopBinding(code===null?noun+" cleared.":noun+" is now "+keyLabel(code,keyLayout)+".");
}
function clearAlternate(){
  const target=bindingTarget;
  if(!activePad){bindInput(null);return;}
  const result=assignPad(padSettings,activePad,target.action,null,"alt");
  if(!result.saved)return;
  padSettings=result.saved;
  refreshPadCues();
  try{localStorage.setItem(padStorage,JSON.stringify(padSettings));}catch{}
  stopBinding(BINDING_NAMES[target.action]+" alternate cleared.");
}
const actionFor=code=>actionForInput(bindings,alternate,code);
const onPlayfield=event=>event.target===$("yard")&&run&&!run.paused&&!run.dead&&!toggleBusy;
const isMouse=event=>!event.sourceCapabilities?.firesTouchEvents&&pointerType==="mouse";
const cancelMouse=event=>{event.preventDefault();event.stopImmediatePropagation();};
function mouseDown(event){
  if(!isMouse(event))return;
  const code=mouseInput(event.button);
  if(!code)return;
  consumedMouse.delete(event.button);
  if(bindingTarget){
    const clicked=bindingInfo(event.target.closest?.("[data-bind],[data-alt-bind]"));
    if(event.button===0&&clicked&&!sameBinding(clicked,bindingTarget))return;
    if(event.button===0&&!clicked&&event.target.closest?.("button,a,input,select,label")){
      stopBinding("Binding unchanged.");return;
    }
    consumedMouse.set(event.button,Infinity);
    cancelMouse(event);bindInput(code);return;
  }
  const action=onPlayfield(event)&&actionFor(code);
  if(action){
    showInputDevice();
    consumedMouse.set(event.button,Infinity);
    cancelMouse(event);press(action,code);
  }
}
function mouseUp(event){
  if(!isMouse(event))return;
  const code=mouseInput(event.button);
  if(!code)return;
  if(consumedMouse.has(event.button)){
    consumedMouse.set(event.button,performance.now()+400);
    cancelMouse(event);
  }
  release(code);
}
document.addEventListener("mousedown",mouseDown,true);
document.addEventListener("mouseup",mouseUp,true);
for(const type of ["click","auxclick"])document.addEventListener(type,event=>{
  if(isMouse(event)&&event.detail>0&&(consumedMouse.get(event.button)??0)>=performance.now())cancelMouse(event);
},true);
document.addEventListener("contextmenu",event=>{
  if(isMouse(event)&&(bindingTarget||(consumedMouse.get(2)??0)>=performance.now()||
    onPlayfield(event)&&actionFor("Mouse2")))cancelMouse(event);
},true);
document.addEventListener("keydown",event=>{
  learnKeyLayout(event);
  if(bindingTarget){
    if(event.code==="Tab"){stopBinding("Binding unchanged.");return;}
    if(event.metaKey||event.altKey||event.ctrlKey||event.repeat)return;
    event.preventDefault();
    if(event.code==="Escape"){stopBinding("Binding unchanged.");return;}
    if(event.code==="Delete"&&bindingTarget.slot==="alt"){clearAlternate();return;}
    bindInput(event.code);
    return;
  }
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  const formField=event.target.matches?.("input,select,textarea")||event.target.isContentEditable;
  if(embedded&&!controlsOnly&&!formField&&["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","PageUp","PageDown","Home","End"].includes(event.code))event.preventDefault();
  if(!run||event.repeat)return;
  if(event.code==="Escape"){
    event.preventDefault();
    void (run.paused?resume():pause());
  }else if(!formField&&!run.paused){
    const focused=(event.code==="Space"||event.code==="Enter")?event.target.closest?.("[data-action]")?.dataset.action:null;
    const action=focused||actionFor(event.code);
    if(action){event.preventDefault();showInputDevice();press(action,"key:"+event.code);}
  }
});
function pollPads(){
  let pads=[];
  try{if(!document.hidden&&document.hasFocus())pads=Array.from(navigator.getGamepads?.()??[]).filter(pad=>pad?.connected);}catch{}
  const present=new Set();
  for(const pad of pads){
    present.add(pad.index);
    let state=padStates.get(pad.index);
    if(!state||state.id!==pad.id||state.mapping!==pad.mapping){
      if(state)for(const code of state.down)release("pad:"+pad.index+":"+code);
      state={id:pad.id,mapping:pad.mapping,profile:gamepadProfile(pad),down:new Set(),neutralAxes:new Set()};
      padStates.set(pad.index,state);
    }
    pad.axes.forEach((value,i)=>{if(Math.abs(value)<.40)state.neutralAxes.add(i);});
    const down=pressedPadInputs(pad,state.down);
    for(const code of down){
      if(code[0]==="a"&&!state.neutralAxes.has(Number(code.slice(1,-1))))down.delete(code);
    }
    for(const code of state.down)if(!down.has(code))release("pad:"+pad.index+":"+code);
    const fresh=[...down].filter(code=>!state.down.has(code));
    state.down=down;
    if(!fresh.length)continue;
    showInputDevice(state.profile,pad.index);
    if(bindingTarget){
      const {action,slot}=bindingTarget,code=fresh[0],result=assignPad(padSettings,state.profile,action,code,slot);
      if(result.conflict)setStatus("That input is already used for "+BINDING_NAMES[result.conflict]+". Try another.");
      else if(result.saved){
        padSettings=result.saved;
        refreshPadCues();
        try{localStorage.setItem(padStorage,JSON.stringify(padSettings));}catch{}
        stopBinding(BINDING_NAMES[action]+(slot==="alt"?" alternate":"")+" is now "+padCue(state.profile,code).name+".");
      }
      continue;
    }
    const current=padBindings(padSettings,state.profile),alts=padAlternates(padSettings,state.profile,current);
    for(const code of fresh){
      const action=actionForInput(current,alts,code);
      if(action)press(action,"pad:"+pad.index+":"+code);
    }
  }
  for(const [index,state] of padStates)if(!present.has(index)&&!document.hidden&&document.hasFocus()){
    for(const code of state.down)release("pad:"+index+":"+code);
    padStates.delete(index);
    if(activePad?.index===index)showInputDevice();
  }
  // Sample releases while unfocused without buffering fresh presses for the run.
  if(document.hidden||!document.hasFocus()){
    for(const [index,state] of padStates)for(const code of state.down)release("pad:"+index+":"+code);
  }
  requestAnimationFrame(pollPads);
}
if(typeof navigator.getGamepads==="function")requestAnimationFrame(pollPads);
document.addEventListener("keyup",event=>release("key:"+event.code));
window.addEventListener("blur",()=>{for(const key of heldInputs.keys())release(key);consumedMouse.clear();});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&run&&!run.paused)void pause();});
$("start").onclick=$("heroStart").onclick=start;
if($("embedExit"))$("embedExit").onclick=closeEmbedded;
$("pause").onclick=pause;$("resume").onclick=resume;$("exitRun").onclick=backToLibrary;
function chooseDifficulty(level){
  if(!Object.hasOwn(DIFFICULTIES,level)||replayRequest)return;
  if(run?.paused){restartLevel(level);return;}
  if(run||loading)return;
  $("difficulty").value=level;
  $("pauseDifficultySelect").value=level;
  $("embeddedDifficulty").textContent=DIFFICULTIES[level].label;
}
$("pauseDifficultySelect").onchange=event=>chooseDifficulty(event.target.value);
$("difficulty").onchange=event=>chooseDifficulty(event.target.value);
$("runVolume").oninput=()=>{
  volumeOverride=Number($("runVolume").value)/100;
  if(run?.gain&&ctx){
    run.gain.gain.cancelScheduledValues(ctx.currentTime);
    run.gain.gain.setValueAtTime(volumeOverride,ctx.currentTime);
  }
  try{localStorage.setItem(volumeStorage,String(volumeOverride));}catch{}
  syncRunOptions();
};
for(const input of document.querySelectorAll('input[name="wuffRunSize"]'))input.onchange=()=>{
  if(!input.checked||!Object.hasOwn(sizePresets,input.value))return;
  sizePreset=input.value;
  try{localStorage.setItem(sizeStorage,sizePreset);}catch{}
  syncRunOptions();
};
syncRunOptions();
$("runKeyPreset").onchange=event=>applyPreset(event.target.value);
window.addEventListener("focus",refreshKeyLayout);
navigator.keyboard?.addEventListener?.("layoutchange",refreshKeyLayout);
void refreshKeyLayout();
$("restart").onclick=()=>{if(!run?.paused||lookLoading||toggleBusy)return;stopBinding();stop();idle();void start();};
$("retry").onclick=()=>{$("results").close();void start();};
$("resultsBack").onclick=()=>{$("results").close();backToLibrary();};
$("results").addEventListener("close",()=>{if(!run&&!loading)$("start").focus();});
$("showInputHints").checked=showInputHints;
$("showInputHints").onchange=()=>{
  showInputHints=$("showInputHints").checked;
  try{localStorage.setItem(hintStorage,showInputHints?"on":"off");}catch{}
  if(!run)stage?.draw(0,null,{idle:true});
  if(run?.paused)stage?.draw(now(run),run.session,{paused:true});
};
$("search").oninput=renderLibrary;
$("import").onchange=()=>{
  const file=$("import").files?.[0];$("import").value="";
  if(!file||loading||run)return;
  if(file.size>180*1024*1024){setStatus("Choose an audio file smaller than 180 MB.");return;}
  const t={id:"local-"+(++localId),title:file.name.replace(/\.[^.]+$/,""),group:"Imported · this session",file};
  library=[t,...library.filter(t=>!t.file)];
  $("search").value="";
  renderLibrary();choose(t);
};
async function init(){
  try{
    fillStageChoices();
    if(controlsOnly){setStatus("Select Jump, Slide, or Paw to change its input.");postRun("ready");return;}
    const [tracks]=await Promise.all([loadRunLibrary(),setStage()]);
    library=tracks;
    renderLibrary();
    const wanted=params.get("track");
    choose(library.find(t=>t.id===wanted)??library.find(t=>t.id==="dog-force")??library[0]);
    if(Object.hasOwn(DIFFICULTIES,params.get("difficulty")))$("difficulty").value=params.get("difficulty");
    idle();
    if(embedded){
      const onMessage=event=>{
        if(event.source!==window.parent||event.origin!==location.origin||event.data?.channel!=="wuffbeat-run")return;
        if(event.data.type==="mastery-result"&&$("results").open&&typeof event.data.message==="string"){
          $("resultsMastery").textContent=event.data.message;
          $("resultsMastery").hidden=false;
          return;
        }
        if(!["load","replay"].includes(event.data.type)||loading||run)return;
        try{configureEmbedded(event.data);}catch(error){setStatus(error.message);postRun("error",{message:error.message});}
      };
      window.addEventListener("message",onMessage);
      postRun("ready");
    }
  }catch(error){setStatus(error.message);postRun("error",{message:error.message});}
}
function downloadVideo(blob,title){
  const link=document.createElement("a"),url=URL.createObjectURL(blob);
  link.href=url;link.download=title.replace(/[^\p{L}\p{N}]+/gu,"-").slice(0,110)+(blob.type.startsWith("video/mp4")?".mp4":".webm");
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);
}
function configureEmbedded({type,track,difficulty,replay,exportVideo=false,volume}){
  if(Number.isFinite(volume))runVolume=Math.max(0,Math.min(1,volume));
  syncRunOptions();
  const suppliedId=typeof track?.id==="string"?track.id:"";
  let configured=suppliedId?library.find(song=>song.id===suppliedId):selected;
  if(track?.bytes instanceof ArrayBuffer||track?.bytes instanceof Blob){
    const payload=track.bytes;
    configured={id:suppliedId,title:String(track.title??"Imported track").slice(0,140),group:"My Songs",
      ...(payload instanceof Blob?{file:payload}:{bytes:payload}),charts:track.charts};
    if(type==="load"&&!configured.charts)throw Error("This track has no WuffRun chart.");
  }
  if(!configured||!configured.id)throw Error("The original audio for this WuffRun track is missing.");
  if(type==="load"&&track?.charts)configured={...configured,charts:track.charts};
  replayRequest=type==="replay"?{replay:assertReplay(replay),exportVideo:Boolean(exportVideo)}:null;
  const level=replayRequest?.replay.difficulty??difficulty;
  if(Object.hasOwn(DIFFICULTIES,level))$("difficulty").value=level;
  embeddedReady=true;
  choose(configured);
  showRunSettings(false);
  if($("embeddedTitle"))$("embeddedTitle").textContent=configured.title;
  if($("embeddedDifficulty"))$("embeddedDifficulty").textContent=DIFFICULTIES[$("difficulty").value]?.label??"";
  const label=replayRequest?(exportVideo?"Export video":"Watch replay"):"Play track";
  $("heroStart").textContent=$("start").textContent=label;
  if(replayRequest)setStatus((exportVideo?"Video export records the replay in real time.":"Replay ready.")+" · "+configured.title);
}
void init();
