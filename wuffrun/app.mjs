import {loadRunLibrary} from "./catalog.mjs";
import {ACTIONS,DIFFICULTIES,assertRunChart} from "./chart.mjs?v=repeat-limit-1026";
import {generateRunCharts} from "./generate.mjs?v=repeat-limit-1026";
import {RunSession} from "./session.mjs?v=connectors3";
import {makeYard} from "./yard.mjs?v=hold-tails";
import {DEFAULT_BINDINGS,BINDING_NAMES,keyLabel,readBindings,changeBinding,mouseInput,bindingCue,INPUT_SHAPES,shapeIsFilled} from "./controls.mjs?v=device-cues";
import {gamepadProfile,padBindings,assignPad,padCue,pressedPadInputs} from "./gamepad.mjs?v=device-cues";
import {COMPANIONS,THEMES,pickRunPacks} from "./packs.mjs?v=hold-obstacles";

const $=id=>document.getElementById(id);
const $tracks=$("tracks"),$status=$("status"),$library=$("library");
const bindButtons=Array.from(document.querySelectorAll("[data-bind]"));
const bindStorage="wuffrun-keybinds-v1",hintStorage="wuffrun-input-hints-v1";
const padStorage="wuffrun-gamepad-bindings-v1";
let padSettings={},activePad=null,activePadCues=null;
const padStates=new Map();
let showInputHints=true;
let bindings={...DEFAULT_BINDINGS},bindingTarget=null;
try{
  bindings=readBindings(JSON.parse(localStorage.getItem(bindStorage)));
  showInputHints=localStorage.getItem(hintStorage)!=="off";
  const savedPads=JSON.parse(localStorage.getItem(padStorage));
  if(savedPads&&typeof savedPads==="object"&&!Array.isArray(savedPads))padSettings=savedPads;
}catch{}
const clockLabel=t=>[Math.floor(Math.max(0,t)/60),String(Math.floor(Math.max(0,t)%60)).padStart(2,"0")].join(":");
const actions=Array.from(document.querySelectorAll("[data-action]"));
const heldInputs=new Map();
const consumedMouse=new Map();
let pointerType="mouse";
let library=[],selected=null,stage=null,ctx=null,prepared=null,run=null;
let equipped=null;
let loading=false,toggleBusy=false,sequence=0,raf=0,localId=0;

function setStatus(text){$status.textContent=text;}
function setControls(){
  const blocked=loading||Boolean(run);
  for(const node of [$("start"),$("heroStart")])node.disabled=blocked||!stage||!selected;
  $("difficulty").disabled=$("chooseDog").disabled=$("chooseWorld").disabled=blocked;
  $("search").disabled=$("import").disabled=blocked;
  for(const btn of $tracks.querySelectorAll("button"))btn.disabled=blocked;
  $("pause").disabled=!run||run.paused||run.dead;
  for(const button of bindButtons)button.disabled=loading||Boolean(run?.dead);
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
async function prepare(t){
  if(prepared?.id===t.id)return prepared;
  const audio=getAudio();
  const file=async()=>{
    if(t.file)return t.file.arrayBuffer();
    const response=await fetch(t.audio);
    if(!response.ok)throw Error("The audio could not load.");
    return response.arrayBuffer();
  };
  const decode=async()=>audio.decodeAudioData(await file());
  let buffer,charts;
  if(t.file){
    buffer=await decode();
    if(buffer.duration<6||buffer.duration>900)throw Error("Choose audio between six seconds and fifteen minutes.");
    setStatus("Finding the beats and building a course…");
    charts=await generateRunCharts(buffer);
  }else{
    const staticCharts=async()=>{
      const response=await fetch(new URL(`./charts/${encodeURIComponent(t.id)}.json?v=repeat-limit-1026`,import.meta.url));
      if(!response.ok)throw Error("The course could not load.");
      return response.json();
    };
    [buffer,charts]=await Promise.all([decode(),staticCharts()]);
  }
  for(const level of Object.keys(DIFFICULTIES)){
    const c=assertRunChart(charts[level]);
    if(c.difficulty!==level||Math.abs(c.duration-buffer.duration)>.25)throw Error("The course does not match the track.");
  }
  return (prepared={id:t.id,buffer,charts});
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
  return out-r.start;
}
function drawFrame(){
  if(!run||run.paused||run.dead)return;
  const r=run,t=now(r),display=Math.max(0,t);
  r.session.advance(t);
  if(r.dead)return;
  $("time").textContent=clockLabel(display)+" / "+clockLabel(run.chart.duration);
  $("progressBar").value=Math.min(1,display/run.chart.duration);
  stage.draw(t,run.session);
  raf=requestAnimationFrame(drawFrame);
}
function idle(){
  cancelAnimationFrame(raf);
  stage.draw(0,null,{idle:true});
  $("hud").hidden=true;$("pauseLayer").hidden=true;$("cover").hidden=false;
  $("progressBar").value=0;
  $("time").textContent="0:00";
  setControls();
}
function stop(){
  heldInputs.clear();
  for(const button of actions)button.classList.remove("active");
  if(!run)return;
  const old=run;run=null;
  old.source.onended=null;
  try{old.source.stop();}catch{}
  old.source.disconnect();
  old.gain.disconnect();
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
  stop();
  idle();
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
  $("results").showModal();
  setStatus((failed?"Run failed · ":"Track complete · ")+r.track.title);
}
function fallOut(r,at){
  if(!r||r.dead||run!==r)return;
  r.dead=true;cancelAnimationFrame(raf);
  r.source.onended=null;
  const cutoff=ctx.currentTime;
  r.gain.gain.cancelScheduledValues(cutoff);
  r.gain.gain.setTargetAtTime(0,cutoff,.035);
  try{r.source.stop(cutoff+.15);}catch{}
  setControls();
  const began=performance.now();
  function descend(time){
    if(run!==r)return;
    const fall=Math.max(0,(time-began)/1000);
    stage.draw(at,r.session,{paused:true,fall});
    if(fall<1.10)raf=requestAnimationFrame(descend);
    else finish(r,{failed:true});
  }
  raf=requestAnimationFrame(descend);
}
function play(payload,track,difficulty){
  const chart=payload.charts[difficulty],source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=payload.buffer;gain.gain.value=.60;source.connect(gain);gain.connect(ctx.destination);
  stage.reset();
  const start=ctx.currentTime+3;
  const session=new RunSession(chart,{onJudge:(note,kind,at)=>{stage.feedback(note,kind,at,chart.route);if(run){labelRun(run);if(run.session.failed)fallOut(run,at);}}});
  const r={source,gain,start,session,track,chart,paused:false};
  run=r;
  source.onended=()=>finish(r);
  source.start(start);
  $("cover").hidden=true;$("hud").hidden=false;$("pauseLayer").hidden=true;
  labelRun(r);
  setStatus("Playing "+track.title+" · "+DIFFICULTIES[difficulty].label);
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
  if($("worldChoice").hidden)world.value=Object.keys(THEMES)[0];
  try{
    const previous=JSON.parse(localStorage.getItem("wuffrun-packs-v1")||"{}");
    if(Object.hasOwn(COMPANIONS,previous?.companion))dog.value=previous.companion;
    if(!$("worldChoice").hidden&&(previous?.theme==="random"||Object.hasOwn(THEMES,previous?.theme)))world.value=previous.theme;
    const save=()=>localStorage.setItem("wuffrun-packs-v1",JSON.stringify({companion:dog.value,theme:world.value}));
    dog.addEventListener("change",()=>{try{save();}catch{}});
    world.addEventListener("change",()=>{try{save();}catch{}});
  }catch{}
}
async function setStage({roll=false}={}){
  const requested=$("chooseWorld").value,companion=$("chooseDog").value;
  const theme=!roll&&requested==="random"?(equipped?.theme??Object.keys(THEMES)[0]):requested;
  const pair=pickRunPacks({theme,companion,previousTheme:equipped?.theme});
  if(pair.theme===equipped?.theme&&pair.companion===equipped?.companion)return stage;
  const yard=await makeYard($("yard"),{...pair,inputHint:action=>showInputHints?inputCue(action):null});
  equipped=pair;
  $("activeDog").textContent=COMPANIONS[pair.companion].label.toUpperCase();
  $("activeWorld").textContent=THEMES[pair.theme].label;
  $("courseName").textContent=COMPANIONS[pair.companion].label.toUpperCase()+"’S COURSE";
  return stage=yard;
}
function inputCue(action){
  return activePadCues?.[action]??bindingCue(bindings[action]);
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
function paintBindings(refreshPreview=true){
  for(const button of bindButtons){
    const action=button.dataset.bind,cue=inputCue(action),key=activePad?cue.name:cue.shape?"Arrow "+cue.shape:keyLabel(bindings[action]),active=action===bindingTarget&&!run;
    paintKeycap(button.querySelector("kbd"),active?{label:"…"}:activePad?cue:{...cue,label:key});
    button.setAttribute("aria-label",run?BINDING_NAMES[action]:active?"Press an input for "+BINDING_NAMES[action]:"Change "+BINDING_NAMES[action]+" input: "+key);
    button.toggleAttribute("data-binding",active);
    button.title=run?BINDING_NAMES[action]:active?"Press a keyboard, mouse or controller button. Escape cancels.":"Change "+BINDING_NAMES[action]+" input: "+key;
  }
  if(refreshPreview&&!run)stage?.draw(0,null,{idle:true});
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
  if(pointerType!=="mouse"&&bindingTarget&&!event.target.closest?.("[data-bind]"))stopBinding("Binding unchanged.");
},{capture:true});
for(const button of bindButtons)button.onclick=()=>{
  if(loading||run)return;
  if(bindingTarget===button.dataset.bind){stopBinding("Key binding unchanged.");return;}
  bindingTarget=button.dataset.bind;paintBindings();
  setStatus("Press a key, mouse button or controller input for "+BINDING_NAMES[bindingTarget]+". Escape cancels.");
};
async function start(){
  if(loading||run||!stage||!selected)return;
  stopBinding();
  const ticket=++sequence, track=selected, level=$("difficulty").value;
  loading=true;setControls();setStatus("Loading "+track.title+"…");
  try{
    await getAudio().resume();
    const [payload]=await Promise.all([prepare(track),setStage({roll:true})]);
    if(sequence!==ticket)return;
    if(ctx.state!=="running")await ctx.resume();
    play(payload,track,level);
  }catch(error){setStatus(error.message||"This track could not start.");}
  finally{loading=false;setControls();}
}
async function pause(){
  if(!run||run.paused||run.dead||toggleBusy)return;
  const owned=run;toggleBusy=true;
  try{
    await ctx.suspend();
    if(run!==owned)return;
    owned.paused=true;cancelAnimationFrame(raf);
    $("pauseLayer").hidden=false;setControls();$("resume").focus();
    setStatus("Paused · "+owned.track.title);
  }catch{setStatus("The audio could not pause.");}
  finally{toggleBusy=false;}
}
async function resume(){
  if(!run?.paused||toggleBusy)return;
  const owned=run;toggleBusy=true;
  try{
    await ctx.resume();
    if(run!==owned)return;
    owned.paused=false;$("pauseLayer").hidden=true;setControls();
    setStatus("Playing "+owned.track.title);$("yard").focus({preventScroll:true});raf=requestAnimationFrame(drawFrame);
  }catch{setStatus("The audio could not resume.");}
  finally{toggleBusy=false;}
}
function backToLibrary(){
  stop();
  idle();
  setStatus("Ready · "+(selected?.title??"Choose a song"));
  $("start").focus({preventScroll:false});
}
function press(action,source){
  const r=run;
  if(!r||r.paused||r.dead||toggleBusy||heldInputs.has(source))return;
  const t=now(r);
  if(t<0)return;
  const already=[...heldInputs.values()].includes(action);
  heldInputs.set(source,action);
  if(already)return;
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
  if(run)run.session.release(action,now(run));
}
for(const button of actions){
  button.addEventListener("pointerdown",event=>{
    if(!run||event.button!==0)return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    press(button.dataset.action,"pointer:"+event.pointerId);
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])
    button.addEventListener(type,event=>release("pointer:"+event.pointerId));
  button.addEventListener("click",event=>{
    if(!run||event.detail!==0)return;
    press(button.dataset.action,"assistive");
    release("assistive");
  });
}
function bindInput(code){
  const action=bindingTarget,outcome=changeBinding(bindings,action,code);
  if(outcome.error==="in-use"){setStatus("That input is already used for "+BINDING_NAMES[outcome.conflict]+". Try another.");return;}
  if(outcome.error){setStatus("That input is reserved. Try another, or press Escape to cancel.");return;}
  bindings=outcome.bindings;
  showInputDevice();
  try{localStorage.setItem(bindStorage,JSON.stringify(bindings));}catch{}
  stopBinding(BINDING_NAMES[action]+" is now "+keyLabel(bindings[action])+".");
}
const actionFor=code=>Object.keys(bindings).find(action=>bindings[action]===code);
const onPlayfield=event=>event.target===$("yard")&&run&&!run.paused&&!run.dead&&!toggleBusy;
const isMouse=event=>!event.sourceCapabilities?.firesTouchEvents&&pointerType==="mouse";
const cancelMouse=event=>{event.preventDefault();event.stopImmediatePropagation();};
function mouseDown(event){
  if(!isMouse(event))return;
  const code=mouseInput(event.button);
  if(!code)return;
  consumedMouse.delete(event.button);
  if(bindingTarget){
    const different=event.target.closest?.("[data-bind]")?.dataset.bind;
    if(event.button===0&&different&&different!==bindingTarget)return;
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
  if(bindingTarget){
    if(event.code==="Tab"){stopBinding("Binding unchanged.");return;}
    if(event.metaKey||event.altKey||event.ctrlKey||event.repeat)return;
    event.preventDefault();
    if(event.code==="Escape"){stopBinding("Binding unchanged.");return;}
    bindInput(event.code);
    return;
  }
  if(!run||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.matches?.("input,select,textarea"))return;
  if(event.code==="Escape"){
    event.preventDefault();
    void (run.paused?resume():pause());
  }else if(!run.paused){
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
      const action=bindingTarget,code=fresh[0],result=assignPad(padSettings,state.profile,action,code);
      if(result.conflict)setStatus("That input is already used for "+BINDING_NAMES[result.conflict]+". Try another.");
      else if(result.saved){
        padSettings=result.saved;
        refreshPadCues();
        try{localStorage.setItem(padStorage,JSON.stringify(padSettings));}catch{}
        stopBinding(BINDING_NAMES[action]+" is now "+padCue(state.profile,code).name+".");
      }
      continue;
    }
    const current=padBindings(padSettings,state.profile);
    for(const code of fresh){
      const action=Object.keys(current).find(key=>current[key]===code);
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
$("pause").onclick=pause;$("resume").onclick=resume;$("exitRun").onclick=backToLibrary;
$("restart").onclick=()=>{stop();idle();void start();};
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
    const [tracks]=await Promise.all([loadRunLibrary(),setStage()]);
    library=tracks;
    renderLibrary();
    const params=new URLSearchParams(location.search);
    const wanted=params.get("track");
    choose(library.find(t=>t.id===wanted)??library.find(t=>t.id==="dog-force")??library[0]);
    if(Object.hasOwn(DIFFICULTIES,params.get("difficulty")))$("difficulty").value=params.get("difficulty");
    idle();
  }catch(error){setStatus(error.message);}
}
void init();
