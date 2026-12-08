import {BOSS_TRACK,CAMPAIGN_LENGTHS,routeLength,routeTitle,selectCampaignRoute} from "./campaign-procedural-872.mjs?v=892";
import {bossChallenge} from "./campaign-route-871.mjs";
import {applyRivalOffer,perkOffers,rivalOffers,rogueRandom,rogueRivalPressure,rogueRivalPressureWindow,rogueRivalScoreBonus} from "./rogue-intermission.mjs?v=906";
import {createPracticeBotRun} from "../beta/group/match/practice-bot.mjs?v=905";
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
  let order=selectCampaignRoute({...course,length:routeLength(course.id),difficulty,seed});
  if(!order.length)return null;
  const roster=[...new Map(dogs.map(row=>[row.id,{id:row.id,name:row.name}])).values()];
  const own=roster.find(row=>row.id===companion)??roster[0];
  if(!own)return null;
  const pool=roster.filter(row=>row.id!==own.id);
  const random=rogueRandom(seed+":debug-roster");
  const shuffled=pool.map(dog=>({dog,key:random()})).sort((a,b)=>a.key-b.key).map(row=>row.dog);
  const teammates=mode==="coop"?shuffled.slice(0,botCount):[];
  if(mode==="coop"&&teammates.length!==botCount)return null;
  const available=shuffled.filter(row=>!teammates.includes(row));
  let index=0,phase="track",lead=null,perk=null,previousHadNeutral,lastResult=null;
  function choices(){
    if(phase==="rival")return rivalOffers({seed,index,order,pool:course.tracks,trackInfo:course.trackInfo,difficulty,
      dogs:available.map(row=>row.id),avoidDogs:lead?[lead]:[]});
    if(phase==="perk")return perkOffers({seed,index,boss:order[index]===BOSS_TRACK,previousHadNeutral});
    return [];
  }
  function stage(){
    if(phase==="complete")return null;
    const trackId=order[index],boss=trackId===BOSS_TRACK;
    const rivals=boss?[{id:"cat-boss",name:"Purrgath"}]:
      [...available].sort((a,b)=>Number(b.id===lead)-Number(a.id===lead)).slice(0,mode==="coop"?teammates.length+1:1);
    const allies=boss?shuffled:[...teammates];
    return {seed,course:course.id,index,length:order.length,trackId,baseDifficulty:difficulty,
      difficulty:boss?bossChallenge(difficulty).difficulty:difficulty,boss,mode,own,teammates:[...teammates],allies,rivals,perk};
  }
  const state=()=>({phase,stage:stage(),choices:choices(),lastResult});
  function choose(id){
    const offers=choices(),chosen=offers.find(card=>card.id===id);
    if(!chosen)return false;
    if(phase==="rival"){
      order=applyRivalOffer(order,index,chosen)??order;lead=chosen.dog;phase="perk";
    }else{
      previousHadNeutral=offers.some(card=>card.kind==="neutral");perk=chosen.id;phase="track";
    }
    return true;
  }
  function finish({won,simulated=false}){
    if(phase!=="track"||typeof won!=="boolean")return false;
    lastResult={won,simulated,index,trackId:order[index]};
    if(!won)return true;
    index++;lead=null;perk=null;
    if(index>=order.length){phase="complete";return true;}
    phase=order[index]===BOSS_TRACK?"perk":"rival";
    if(phase==="rival"&&!choices().length)phase="perk";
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
  let attached=false,run=null,playing=null,mode="solo",length="3",level="normal",botCount=1,info="";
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
  const release=matchCampaignDevShortcut(window,document,open,{canMatch:allowed});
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
  function render(){
    const heading=node("h2","Campaign dev sandbox");heading.id=name;
    const header=node("div",null,"campaign-dev-header");
    header.append(node("span","CHEAT ON · LOCAL TEST ONLY","eyebrow"),heading,button("Close",()=>dialog.close()));
    const description=node("p","No medal points, mastery, records or history are saved. Does not connect to multiplayer.");
    const status=node("p",info,"campaign-dev-status");status.setAttribute("role","status");status.hidden=!info;
    const body=node("div",null,"campaign-dev-body");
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
        if(state.phase==="rival"||state.phase==="perk"){
          body.append(node("strong",state.phase==="rival"?"Choose a test rival":"Choose a one-track perk"));
          const options=node("div",null,"campaign-dev-actions");
          for(const row of state.choices)options.append(button(row.label??getDogs().find(dog=>dog.id===row.dog)?.name??row.id,()=>{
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
      run=null;playing=null;info="";pill.hidden=true;dialog.close();
    });
    off.disabled=Boolean(playing&&!playing.handle);
    dialog.replaceChildren(header,description,status,body,off);
  }
  dialog.addEventListener("keydown",event=>event.stopPropagation());
  dialog.addEventListener("close",()=>{
    if(dialog.open)return;
    if(playing&&!pill.hidden){pill.focus({preventScroll:true});return;}
    run=null;info="";pill.hidden=true;
  });
  function sync(){
    if(!attached||pill.hidden||allowed())return;
    run=null;playing=null;info="";pill.hidden=true;
    if(dialog.open)dialog.close();
  }
  return {open,sync,enabled:()=>!pill.hidden,destroy(){release();playing?.handle?.leave?.();dialog.remove();pill.remove();}};
}

export async function launchCampaignDevGameplay({stage,track,done,onExit,start,getGame,exit,JudgeEngine,snapshot,scoring,mount,mountRivals,showDogs,countdown}){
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
  const group={...round,campaignDevSandbox:true,playerPerk:stage.perk,practice:true,practiceDog:stage.own.id,bossChallenge:boss,botRuns,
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
      leave();done(ownMean>enemyMean);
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
