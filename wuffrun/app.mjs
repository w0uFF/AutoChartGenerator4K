import {loadRunLibrary} from "./catalog.mjs";
import {ACTIONS,DIFFICULTIES,assertRunChart} from "./chart.mjs";
import {generateRunCharts} from "./generate.mjs";
import {RunSession} from "./session.mjs";
import {makeYard} from "./yard.mjs";

const $=id=>document.getElementById(id);
const $tracks=$("tracks"),$status=$("status"),$library=$("library");
const keys={Space:"jump",ArrowUp:"jump",KeyD:"jump",ArrowDown:"slide",KeyS:"slide",KeyF:"paw",KeyJ:"paw"};
const clockLabel=t=>[Math.floor(Math.max(0,t)/60),String(Math.floor(Math.max(0,t)%60)).padStart(2,"0")].join(":");
const actions=Array.from(document.querySelectorAll("[data-action]"));
let library=[],selected=null,stage=null,ctx=null,prepared=null,run=null;
let loading=false,toggleBusy=false,sequence=0,raf=0,localId=0;

function setStatus(text){$status.textContent=text;}
function setControls(){
  const blocked=loading||Boolean(run);
  for(const node of [$("start"),$("heroStart")])node.disabled=blocked||!stage||!selected;
  $("difficulty").disabled=blocked;
  $("search").disabled=$("import").disabled=blocked;
  for(const btn of $tracks.querySelectorAll("button"))btn.disabled=blocked;
  $("pause").disabled=!run||run.paused;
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
      const response=await fetch(new URL(`./charts/${encodeURIComponent(t.id)}.json?v=yard`,import.meta.url));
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
}
function now(r){
  const stamp=ctx.getOutputTimestamp?.();
  const out=stamp?.contextTime>0&&stamp.performanceTime>0?
    Math.min(ctx.currentTime,stamp.contextTime+(performance.now()-stamp.performanceTime)/1000):ctx.currentTime;
  return out-r.start;
}
function drawFrame(){
  if(!run||run.paused)return;
  const t=now(run),display=Math.max(0,t);
  run.session.advance(t);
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
function finish(r){
  if(run!==r)return;
  r.session.advance(r.chart.duration+.5);
  const score=r.session.result();
  stop();
  idle();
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
  setStatus("Track complete · "+r.track.title);
}
function play(payload,track,difficulty){
  const chart=payload.charts[difficulty],source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=payload.buffer;gain.gain.value=.60;source.connect(gain);gain.connect(ctx.destination);
  stage.reset();
  const start=ctx.currentTime+3;
  const session=new RunSession(chart,{onJudge:(note,kind,at)=>{stage.feedback(note,kind,at);if(run)labelRun(run);}});
  const r={source,gain,start,session,track,chart,paused:false};
  run=r;
  source.onended=()=>finish(r);
  source.start(start);
  $("cover").hidden=true;$("hud").hidden=false;$("pauseLayer").hidden=true;
  labelRun(r);
  setStatus("Playing "+track.title+" · "+DIFFICULTIES[difficulty].label);
  setControls();
  $("pause").focus({preventScroll:true});
  cancelAnimationFrame(raf);raf=requestAnimationFrame(drawFrame);
}
async function start(){
  if(loading||run||!stage||!selected)return;
  const ticket=++sequence, track=selected, level=$("difficulty").value;
  loading=true;setControls();setStatus("Loading "+track.title+"…");
  try{
    await getAudio().resume();
    const payload=await prepare(track);
    if(sequence!==ticket)return;
    if(ctx.state!=="running")await ctx.resume();
    play(payload,track,level);
  }catch(error){setStatus(error.message||"This track could not start.");}
  finally{loading=false;setControls();}
}
async function pause(){
  if(!run||run.paused||toggleBusy)return;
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
    setStatus("Playing "+owned.track.title);$("pause").focus({preventScroll:true});raf=requestAnimationFrame(drawFrame);
  }catch{setStatus("The audio could not resume.");}
  finally{toggleBusy=false;}
}
function backToLibrary(){
  stop();
  idle();
  setStatus("Ready · "+(selected?.title??"Choose a song"));
  $("start").focus({preventScroll:false});
}
function press(action){
  const r=run;
  if(!r||r.paused||toggleBusy)return;
  const t=now(r);
  if(t<0)return;
  stage.move(action,t);
  const button=actions.find(a=>a.dataset.action===action);
  button.classList.add("active");
  clearTimeout(button.flash);
  button.flash=setTimeout(()=>button.classList.remove("active"),140);
  r.session.input(action,t);
}
for(const button of actions)button.addEventListener("click",()=>press(button.dataset.action));
document.addEventListener("keydown",event=>{
  if(!run||event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.matches("input,select,textarea"))return;
  if(event.code==="Escape"){
    event.preventDefault();
    void (run.paused?resume():pause());
  }else if(keys[event.code]&&!run.paused){
    event.preventDefault();press(keys[event.code]);
  }
});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&run&&!run.paused)void pause();});
$("start").onclick=$("heroStart").onclick=start;
$("pause").onclick=pause;$("resume").onclick=resume;$("exitRun").onclick=backToLibrary;
$("restart").onclick=()=>{stop();idle();void start();};
$("retry").onclick=()=>{$("results").close();void start();};
$("resultsBack").onclick=()=>{$("results").close();backToLibrary();};
$("results").addEventListener("close",()=>{if(!run&&!loading)$("start").focus();});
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
    const [tracks,yard]=await Promise.all([loadRunLibrary(),makeYard($("yard"))]);
    library=tracks;stage=yard;
    renderLibrary();
    const params=new URLSearchParams(location.search);
    const wanted=params.get("track");
    choose(library.find(t=>t.id===wanted)??library.find(t=>t.id==="dog-force")??library[0]);
    if(Object.hasOwn(DIFFICULTIES,params.get("difficulty")))$("difficulty").value=params.get("difficulty");
    idle();
  }catch(error){setStatus(error.message);}
}
void init();
