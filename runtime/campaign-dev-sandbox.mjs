import {BOSS_TRACK,CAMPAIGN_LENGTHS,routeLength,routeTitle,selectCampaignRoute} from "./campaign-procedural-872.mjs?v=892";
import {bossChallenge} from "./campaign-route-871.mjs";
import {campaignRivalTeam} from "./campaign-rival-variety.mjs?v=910";
import {perkOffers,rogueRandom,rogueRivalPressure,rogueRivalPressureWindow,rogueRivalScoreBonus} from "./rogue-intermission.mjs?v=907";
import {createPracticeBotRun} from "../beta/group/match/practice-bot.mjs?v=billie-shields";
import {mountGroupBoard,groupParticipantLabel} from "../beta/group/integration/group-board.mjs?v=865";

const LEVELS=["easy","normal","hard","expert"];
const triggerDigest="c50a35a95dbcd07981a387e40c416ea5248415b5b32e31b707a1b9cd6dc8c903";
const triggerLength=35;
const sandboxGroups=new WeakSet();
export const isCampaignDevGroup=group=>Boolean(group&&sandboxGroups.has(group));
const scoreOf=stats=>Number.isFinite(stats?.score)?stats.score:0;
const title=value=>value[0].toUpperCase()+value.slice(1);

export function createCampaignDevRun({course,difficulty,dogs,companion,mode,botCount,seed}){
  if(!course||!LEVELS.includes(difficulty)||!["solo","coop"].includes(mode)||!Number.isInteger(botCount)||botCount<1||botCount>3)return null;
  const order=selectCampaignRoute({...course,length:routeLength(course.id),difficulty,seed});
  if(!order.length)return null;
  const roster=[...new Map(dogs.map(row=>[row.id,{id:row.id,name:row.name}])).values()];
  const own=roster.find(row=>row.id===companion)??roster[0];
  if(!own)return null;
  const pool=roster.filter(row=>row.id!==own.id);
  const random=rogueRandom(seed+":debug-roster");
  const shuffled=pool.map(dog=>({dog,key:random()})).sort((a,b)=>a.key-b.key).map(row=>row.dog);
  const teammates=mode==="coop"?shuffled.slice(0,botCount):[];
  if(mode==="coop"&&teammates.length!==botCount)return null;
  const history=[], rivalRoster=roster.map(dog=>dog.id), avoidDogs=[own.id,...teammates.map(dog=>dog.id),"cat-boss"];
  const dogsById=new Map(roster.map(dog=>[dog.id,dog]));
  for(const [stageIndex,trackId] of order.entries()){
    if(trackId===BOSS_TRACK){history.push(["cat-boss"]);continue;}
    const count=mode==="coop"?teammates.length+1:order[stageIndex+1]===BOSS_TRACK?2:1;
    history.push(campaignRivalTeam({roster:rivalRoster,avoidDogs,history,count,seed:seed+":"+stageIndex+":"+trackId}));
  }
  let index=0,phase="track",perk=null,previousHadNeutral,lastResult=null;
  function choices(){
    return phase==="perk"?perkOffers({seed,index,boss:order[index]===BOSS_TRACK,previousHadNeutral}):[];
  }
  function stage(){
    if(phase==="complete")return null;
    const trackId=order[index],boss=trackId===BOSS_TRACK;
    const rivals=boss?[{id:"cat-boss",name:"Purrgath"}]:history[index].map(id=>({...dogsById.get(id)}));
    const allies=boss?shuffled:[...teammates];
    return {seed,course:course.id,index,length:order.length,trackId,baseDifficulty:difficulty,
      difficulty:boss?bossChallenge(difficulty).difficulty:difficulty,boss,mode,own,teammates:[...teammates],allies,rivals,perk};
  }
  const state=()=>({phase,stage:stage(),choices:choices(),lastResult});
  function choose(id){
    const offers=choices(),chosen=offers.find(card=>card.id===id);
    if(!chosen)return false;
    previousHadNeutral=offers.some(card=>card.kind==="neutral");perk=chosen.id;phase="track";
    return true;
  }
  function finish({won,simulated=false}){
    if(phase!=="track"||typeof won!=="boolean")return false;
    lastResult={won,simulated,index,trackId:order[index]};
    if(!won)return true;
    index++;perk=null;
    phase=index>=order.length?"complete":"perk";
    return true;
  }
  return {state,choose,finish};
}

export function matchCampaignDevShortcut(win,document,onMatch,{digest=triggerDigest,length=triggerLength,canMatch=()=>true}={}){
  let buffer="",last=0,disposed=false;
  const editing=event=>event.target?.closest?.("input,textarea,select,[contenteditable]:not([contenteditable=false])");
  async function check(candidate){
    if(disposed||!canMatch()||candidate.length!==length||!/^[a-z]+$/.test(candidate)||!win.crypto?.subtle)return;
    try{
      const data=await win.crypto.subtle.digest("SHA-256",new TextEncoder().encode(candidate));
      const hex=[...new Uint8Array(data)].map(byte=>byte.toString(16).padStart(2,"0")).join("");
      if(!disposed&&canMatch()&&hex===digest){buffer="";onMatch();}
    }catch{}
  }
  async function onKey(event){
    if(disposed||!canMatch()||event.repeat||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||editing(event)){buffer="";return;}
    const now=win.performance.now(),key=event.key?.toLowerCase();
    if(now-last>2800)buffer="";
    last=now;
    if(!key||!/^[a-z]$/.test(key)){buffer="";return;}
    buffer=(buffer+key).slice(-length);
    await check(buffer);
  }
  function onPaste(event){
    if(!canMatch()||editing(event))return;
    return check(event.clipboardData?.getData("text/plain")??"");
  }
  document.addEventListener("keydown",onKey,true);
  document.addEventListener("paste",onPaste,true);
  return ()=>{
    disposed=true;document.removeEventListener("keydown",onKey,true);document.removeEventListener("paste",onPaste,true);
  };
}

export function installCampaignDevSandbox({document,window,getCourses,getTrack,getDogs,getCompanion,allowed,launch}){
  const node=(name,copy,className)=>{
    const el=document.createElement(name);if(copy)el.textContent=copy;if(className)el.className=className;return el;
  };
  const button=(copy,onClick,primary=false)=>{
    const el=node("button",copy,primary?"primary":"secondary");el.type="button";el.onclick=onClick;return el;
  };
  const dialog=node("dialog",null,"campaign-dev-dialog"), name="campaignDevTitle";
  dialog.setAttribute("aria-labelledby",name);
  const pill=button("Cheat ON · Sandbox",()=>open());pill.classList.add("campaign-dev-badge");pill.hidden=true;
  const rel=new URL("../assets/campaign-dev-sandbox.css?v=901",import.meta.url);
  let benchmarkActivated=false;
  let attached=false,run=null,playing=null,benchmark=null,benchmarkReport=null,benchmarkLoad="baseline",mode="solo",length="3",level="normal",botCount=1,info="";
  function attach(){
    if(attached)return;
    const css=node("link");css.rel="stylesheet";css.href=rel.href;document.head.append(css);
    document.body.append(dialog,pill);attached=true;
  }
  function open(){
    if(!allowed())return false;
    attach();pill.hidden=false;render();
    if(!dialog.open)dialog.showModal();
    dialog.querySelector("[data-dev-focus]")?.focus({preventScroll:true});
    return true;
  }
  function dropSession(){run=null;playing=null;info="";render();}
  const release=matchCampaignDevShortcut(window,document,()=>{benchmarkActivated=true;open();},{canMatch:allowed});
  function configRow(label,values,picked,onPick){
    const wrap=node("div",null,"campaign-dev-field"), labelNode=node("strong",label), choices=node("div",null,"campaign-dev-actions");
    choices.setAttribute("role","group");choices.setAttribute("aria-label",label);
    for(const [id,text] of values){
      const option=button(text,()=>{onPick(id);render();dialog.querySelector("[data-dev-focus]")?.focus({preventScroll:true});});
      option.setAttribute("aria-pressed",String(picked===id));choices.append(option);
    }
    wrap.append(labelNode,choices);return wrap;
  }
  function skip(){
    if(!allowed()||!run||run.state().phase!=="track")return;
    if(playing){
      const handle=playing.handle;
      if(!handle?.leave?.())return;
      playing=null;
    }
    if(!run.finish({won:true,simulated:true}))return;
    info="Simulated win. Nothing was saved.";render();
  }
  async function play(){
    if(!allowed()||!run||playing)return;
    const session=run,stage=session.state().stage,track=getTrack(stage?.trackId);
    if(!track||!track.charts?.[stage.difficulty]?.notes?.length)return;
    const token={handle:null};playing=token;dialog.close();pill.hidden=false;
    const done=won=>{
      if(playing!==token||run!==session)return false;
      playing=null;session.finish({won});
      info=won?"Test duel won. Nothing was saved.":"Test duel lost. Retry or simulate a win.";pill.hidden=true;open();return true;
    };
    try{
      const handle=await launch({stage,track,done,onExit(){
        if(playing!==token)return;
        playing=null;pill.hidden=true;open();
      }});
      if(playing!==token)return;
      if(handle){token.handle=handle;return;}
    }catch{}
    playing=null;pill.hidden=true;info="Couldn’t load that test track.";open();
  }
  async function compareRenderers(){
    if(!benchmarkActivated||!allowed()||benchmark||playing||pill.hidden)return;
    const course=getCourses().find(value=>value.id==="route-3");
    const scratch=createCampaignDevRun({course,difficulty:"normal",dogs:getDogs(),companion:getCompanion(),mode:"solo",botCount:1,seed:"renderer-qa-v1"});
    const stage=scratch?.state().stage,track=getTrack(stage?.trackId);
    if(!stage||!track?.official){info="The built-in benchmark track is not ready.";render();return;}
    const task=new AbortController();
    benchmark=task;benchmarkReport=null;dialog.close();pill.hidden=false;
    const stop=()=>{if(document.hidden)task.abort();};
    document.addEventListener("visibilitychange",stop);
    try{
      const {runRendererBenchmark}=await import("./dev-render-benchmark.mjs?v=2");
      benchmarkReport=await runRendererBenchmark({
        screen:{width:window.innerWidth,height:window.innerHeight,pixelRatio:window.devicePixelRatio},
        load:benchmarkLoad,signal:task.signal,
        runPass:capture=>new Promise(resolve=>{
          let handle=null,settled=false,stopPending=false;
          const original=capture.frame;
          const recordFailure=capture.fail;
          const startedAt=performance.now();
          let lastDraw=null;
          const cleanup=()=>{window.clearInterval(watchdog);task.signal.removeEventListener("abort",cancel);};
          const settle=(failure,shouldLeave=true)=>{
            if(settled)return;
            settled=true;cleanup();
            if(failure)recordFailure(failure);
            if(shouldLeave){if(handle)handle.leave();else stopPending=true;}
            resolve();
          };
          const cancel=()=>settle(null);
          const watchdog=window.setInterval(()=>{
            const now=performance.now();
            if(lastDraw===null&&now-startedAt>35000)settle("no-frame");
            else if(lastDraw!==null&&now-lastDraw>8000)settle("frame-stall");
            else if(now-startedAt>60000)settle("pass-timeout");
          },500);
          task.signal.addEventListener("abort",cancel,{once:true});
          capture.active=()=>!settled&&!task.signal.aborted;
          capture.fail=reason=>window.queueMicrotask(()=>settle(reason));
          capture.frame=(...args)=>{
            lastDraw=performance.now();
            if(original(...args))window.queueMicrotask(()=>settle(null));
          };
          launch({stage,track,rendererBenchmark:capture,done:()=>settle("ended-early",false),
            onExit:()=>settle("ended-early",false)})
            .then(value=>{handle=value;if(stopPending)handle?.leave();if(!value&&!settled)settle("start-failed");})
            .catch(()=>settle("start-failed"));
        })
      });
      const failed=benchmarkReport.passes.filter(row=>!row.complete).length;
      info=failed? `${failed} renderer pass${failed===1?" did":"es did"} not finish. Download JSON to share the partial results.`
        :"Benchmark complete. Download the local JSON to share it.";
    }catch(error){info=error.message||"Benchmark stopped.";}
    finally{
      document.removeEventListener("visibilitychange",stop);
      if(benchmark===task){benchmark=null;open();}
    }
  }
  function exportBenchmark(){
    if(!benchmarkActivated||!allowed()||pill.hidden||!benchmarkReport)return;
    const blob=new Blob([JSON.stringify(benchmarkReport,null,2)],{type:"application/json"});
    const url=window.URL.createObjectURL(blob);
    const link=node("a");link.href=url;link.download="wuffbeat-render-benchmark.json";
    document.body.append(link);link.click();link.remove();
    window.setTimeout(()=>window.URL.revokeObjectURL(url),30000);
  }
  function render(){
    const heading=node("h2","Campaign dev sandbox");heading.id=name;
    const header=node("div",null,"campaign-dev-header");
    header.append(node("span","CHEAT ON · LOCAL TEST ONLY","eyebrow"),heading,button("Close",()=>dialog.close()));
    const description=node("p","No medal points, mastery, records or history are saved. Does not connect to multiplayer.");
    const status=node("p",info,"campaign-dev-status");status.setAttribute("role","status");status.hidden=!info;
    const body=node("div",null,"campaign-dev-body");
    if(benchmark){
      body.append(button("Stop benchmark",()=>{benchmark.abort();dialog.close();}));
      dialog.replaceChildren(header,description,status,body);return;
    }
    const benchmarkBox=node("div",null,"campaign-dev-field");
    benchmarkBox.append(node("strong","Renderer benchmark"),node("p","Automatically compares Classic 2D Auto, Classic 2D Canvas, and 3D Perspective. Keep this tab visible."));
    benchmarkBox.append(configRow("GPU load",[["baseline","Baseline"],["gpu-load","Local AI running"],["software-browser","Browser software mode"]],benchmarkLoad,value=>{benchmarkLoad=value;render();}));
    const runBench=button("Run renderer benchmark",()=>void compareRenderers());runBench.disabled=Boolean(playing);benchmarkBox.append(runBench);
    if(benchmarkReport){
      for(const row of benchmarkReport.passes){
        const failure={"no-frame":"No frames drawn","frame-stall":"Frames stopped","frame-error":"Error while drawing","context-lost":"WebGL context lost","ended-early":"Track ended early","start-failed":"Could not start","pass-timeout":"Timed out","no-samples":"No timing samples"}[row.failure];
        const stats=row.steady.frames?`${row.steady.fps} FPS · p95 ${row.steady.p95Ms} ms`:"No steady frames measured";
        benchmarkBox.append(node("p",`${row.label}: ${row.actualRenderer||"Unknown"} · ${failure||stats}`));
      }
      benchmarkBox.append(button("Download JSON",exportBenchmark));
    }
    if(benchmarkActivated)body.append(benchmarkBox);
    if(!run){
      body.append(configRow("Test mode",[["solo","Solo"],["coop","Co-op with bots"]],mode,value=>mode=value),
        configRow("Route length",CAMPAIGN_LENGTHS.map(value=>[value,routeTitle(value)]),length,value=>length=value),
        configRow("Difficulty",LEVELS.map(value=>[value,title(value)]),level,value=>level=value));
      if(mode==="coop")body.append(configRow("Bot teammates",[[1,"1 bot"],[2,"2 bots"],[3,"3 bots"]],botCount,value=>botCount=value));
      const start=button("Create test run",()=>{
        if(!allowed())return;
        const course=getCourses().find(value=>value.id==="route-"+length);
        run=createCampaignDevRun({course,difficulty:level,dogs:getDogs(),companion:getCompanion(),mode,botCount,seed:window.crypto.randomUUID()});
        info=run?"":"Campaign tracks aren’t ready yet.";render();
      },true);
      start.dataset.devFocus="";body.append(start);
    }else{
      const state=run.state(),stage=state.stage;
      if(!stage)body.append(node("h3","Test run complete"));
      else{
        const track=getTrack(stage.trackId);
        body.append(node("h3",stage.boss?"Boss finale":`Stage ${stage.index+1} of ${stage.length}`),
          node("p",stage.mode==="coop"?`Co-op · ${stage.teammates.map(dog=>dog.name).join(", ")}`:"Solo"));
        if(state.phase==="perk"){
          body.append(node("strong","Choose a one-track perk"));
          const options=node("div",null,"campaign-dev-actions");
          for(const row of state.choices)options.append(button(row.label,()=>{
            if(allowed()&&run.choose(row.id)){info="";render();}
          }));
          body.append(options);
        }else{
          body.append(node("p",track?.title??stage.trackId,"campaign-dev-track"),
            node("p",`Rival${stage.rivals.length===1?"":"s"} · ${stage.rivals.map(dog=>dog.name).join(", ")}`));
          const actions=node("div",null,"campaign-dev-actions");
          const playButton=button("Play test track",()=>void play(),true);playButton.disabled=Boolean(playing);
          const skipButton=button("Skip as win",skip);skipButton.disabled=Boolean(playing&&!playing.handle);
          skipButton.dataset.devFocus="";
          actions.append(playButton,skipButton);body.append(actions);
        }
      }
      const reset=button("End test run",()=>{
        if(!allowed()||(playing&&!playing.handle?.leave?.()))return;
        dropSession();
      });
      reset.disabled=Boolean(playing&&!playing.handle);
      body.append(reset);
    }
    const off=button("Turn cheat mode off",()=>{
      if(playing&&!playing.handle?.leave?.())return;
      benchmarkActivated=false;benchmarkReport=null;run=null;playing=null;info="";pill.hidden=true;dialog.close();
    });
    off.disabled=Boolean(playing&&!playing.handle);
    dialog.replaceChildren(header,description,status,body,off);
  }
  dialog.addEventListener("keydown",event=>event.stopPropagation());
  dialog.addEventListener("close",()=>{
    if(dialog.open)return;
    if((playing||benchmark)&&!pill.hidden){pill.focus({preventScroll:true});return;}
    run=null;info="";pill.hidden=true;benchmarkActivated=false;benchmarkReport=null;
  });
  function sync(){
    if(!attached||pill.hidden||allowed())return;
    benchmark?.abort();benchmarkActivated=false;benchmarkReport=null;run=null;playing=null;info="";pill.hidden=true;
    if(dialog.open)dialog.close();
  }
  return {open,sync,enabled:()=>!pill.hidden,destroy(){release();benchmark?.abort();playing?.handle?.leave?.();dialog.remove();pill.remove();}};
}

export async function launchCampaignDevGameplay({stage,track,done,onExit,rendererBenchmark,start,getGame,exit,JudgeEngine,snapshot,scoring,mount,mountRivals,showDogs,countdown}){
  if(getGame()||!track?.official||stage.trackId!==track.id||!track.charts[stage.difficulty]?.notes?.length)return null;
  const chart=track.charts[stage.difficulty],scores=new Map(),latest=new Map(),boss=stage.boss?bossChallenge(stage.baseDifficulty):null;
  const rand=rogueRandom(stage.seed+":"+stage.index);
  const own={seat:0,id:"sandbox-player",name:stage.own.name,dogId:stage.own.id,difficulty:stage.difficulty,ally:true};
  const team=stage.allies.map((dog,i)=>({seat:i+1,id:"sandbox-team-"+i,name:dog.name,dogId:dog.id,difficulty:stage.difficulty,strength:stage.difficulty,ally:true,bot:true}));
  const rivals=stage.rivals.map((dog,i)=>({seat:32+i,id:"sandbox-rival-"+i,name:dog.name,dogId:dog.id,difficulty:stage.difficulty,strength:stage.difficulty,bot:true}));
  const playerBots=stage.mode==="coop"?team.slice(0,stage.teammates.length):[];
  const compactRivals=playerBots.length>=2;
  const visibleRivals=compactRivals?[]:rivals.slice(0,3-playerBots.length);
  const tracks=[own,...playerBots,...visibleRivals];
  const hudBots=[...rivals,...team.slice(playerBots.length)];
  let rivalHud=null;
  const round={seat:0,roster:tracks,mode:stage.mode==="coop"?"coop":"ffa",showDogs,countdownStep:countdown(chart.bpm)};
  const botRuns=[...team,...rivals].map(row=>({seat:row.seat,run:createPracticeBotRun(chart,{
    difficulty:stage.difficulty,dogId:row.dogId,seed:Math.floor(rand()*4294967296),attempt:stage.index+1,
    beatable:true,windowScale:boss?.window??1,pressure:row.ally?1:rogueRivalPressure(stage.perk),
    pressureWindow:row.ally?undefined:rogueRivalPressureWindow(stage.perk),
    scoreBonus:row.ally?undefined:combo=>rogueRivalScoreBonus(stage.perk,stage.baseDifficulty,chart.notes.length,combo)
  },{JudgeEngine,snapshot,scoring:{...scoring,modifier:boss?.modifier}})}));
  const leave=()=>{if(!isCampaignDevGroup(getGame()?.group)||getGame()?.group!==group)return false;exit();return true;};
  const group={...round,campaignDevSandbox:true,...(rendererBenchmark?{rendererBenchmark,active:rendererBenchmark.active}:{}),playerPerk:stage.perk,practice:true,practiceDog:stage.own.id,bossChallenge:boss,botRuns,
    latest:()=>latest,progress(){},botProgress(seat,value){
      latest.set(seat,value);
      if(value.stage)getGame()?.group?.board?.update(seat,value.stage);
      rivalHud?.update(seat,value);
    },
    botFinish(seat,result){scores.set(seat,result);},
    result(result){
      if(getGame()?.group!==group)return;
      const ownMean=(scoreOf(result)+team.reduce((total,row)=>total+scoreOf(scores.get(row.seat)),0))/(team.length+1);
      const enemyMean=rivals.reduce((total,row)=>total+scoreOf(scores.get(row.seat)),0)/rivals.length;
      const won=stage.mode==="solo"&&!stage.boss?rivals.length>0&&rivals.every(row=>scores.has(row.seat)&&scoreOf(result)>scoreOf(scores.get(row.seat))):ownMean>enemyMean;
      leave();done(won);
    },
    leave(){if(leave())onExit();},
    mount(game){
      const result=mount(game,round,mountGroupBoard,groupParticipantLabel);
      if(mountRivals&&hudBots.length&&(stage.mode==="coop"||stage.boss)&&game.group.board){
        rivalHud=mountRivals(hudBots,compactRivals||stage.boss,[0,...playerBots.map(row=>row.seat)]);
        const destroy=game.group.board.destroy;
        game.group.board.destroy=()=>{rivalHud.destroy();destroy();};
      }
      return result;
    }
  };
  sandboxGroups.add(group);
  await start({track,difficulty:stage.difficulty,group});
  return getGame()?.group===group?{leave}:null;
}
