import {generateGuitarChart} from "./chart.mjs?v=990";
import {createGuitarSession} from "./engine.mjs?v=hit991";

export function campaignGuitarChart(track, difficulty, frets){
  const chart=generateGuitarChart(track?.charts,{difficulty,frets});
  if(!chart.notes.length)throw Error("This stage has no playable WuffHero notes.");
  return chart;
}

const rates={easy:.70,normal:.81,hard:.9,expert:.95};
const rivalLevels=Object.keys(rates);
const mask=frets=>frets.reduce((bits,fret)=>bits|1<<fret,0);
function seededRandom(seed){
  let state=2166136261;
  for(const char of String(seed??""))state=Math.imul(state^char.charCodeAt(0),16777619);
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)|0;
    return (state>>>0)/4294967296;
  };
}

export function createCampaignGuitarRival(chart,{difficulty=chart.difficulty,seed,pressure=1,windowScale=1,levelBlend=0}={}){
  const hitWindow=.10*Math.max(.65,Math.min(1.35,Number(windowScale)||1));
  const random=seededRandom(seed), session=createGuitarSession(chart,{window:hitWindow});
  const level=Object.hasOwn(rates,difficulty)?difficulty:"normal";
  const base=rates[level], next=rates[rivalLevels[rivalLevels.indexOf(level)+1]]??base;
  const blend=Number.isFinite(levelBlend)?Math.min(1,Math.max(0,levelBlend)):0;
  const target=Math.max(.35,Math.min(.99,(base+(next-base)*blend)*(Number.isFinite(pressure)?pressure:1)));
  const commands=[];
  let previousMiss=-Infinity;
  for(const note of chart.notes){
    if(random()>=target){previousMiss=note.t;continue;}
    const at=Math.max(note.t,previousMiss+hitWindow+.00001);
    if(at>=chart.duration||at>note.t+hitWindow){previousMiss=note.t;continue;}
    commands.push([at,mask(note.frets)]);
  }
  let cursor=0,last=-Infinity,finished=false;
  const snapshot=()=>{
    const s=session.state();
    return {score:s.score,hits:s.hits,misses:s.misses,overstrums:s.overstrums,accuracy:100*s.hits/Math.max(1,s.hits+s.misses),maxCombo:s.bestCombo};
  };
  function advance(time,end=chart.duration){
    if(!Number.isFinite(time)||time<last||finished)return snapshot();
    const until=Math.min(time,chart.duration,end);
    while(cursor<commands.length&&commands[cursor][0]<=until){
      const [at,held]=commands[cursor++];
      session.advance(at);
      if(session.state().boostReady&&session.state().baseMultiplier>=3)session.boost(at);
      const before=session.state().index;
      session.setFrets(held,at);
      if(session.state().index===before)session.strum(at);
    }
    finished=until===Math.min(chart.duration,end);
    session.advance(until+(finished?hitWindow+.00001:0));
    last=until;
    return snapshot();
  }
  return {advance,finish:(end=chart.duration)=>advance(end,end),snapshot};
}

export function guitarCampaignStats(chart,result){
  const {score,hits,misses,overstrums,bestCombo,completedHolds}=result;
  return {score,hits,misses,overstrums,total:chart.notes.length,
    accuracy:100*hits/Math.max(1,chart.notes.length+overstrums),maxCombo:bestCombo,completedHolds};
}
export function guitarCampaignGoals(chart){
  const count=chart?.notes?.length??0;
  if(!count)return [];
  const holds=chart.notes.filter(note=>note.end>note.t).length;
  const combo=Math.ceil(count*.46), coverage=Math.ceil(count*.66), sustain=Math.ceil(holds*.77);
  return [
    {id:"precision",metric:"accuracy",title:"Precision",target:85,detail:"Finish with 85% hit accuracy"},
    {id:"combo",metric:"maxCombo",title:"Flow",target:combo,detail:`Reach a ${combo}-note combo`},
    ...(holds>=4?[{id:"holds",metric:"completedHolds",title:"Long-note control",target:sustain,detail:`Complete ${sustain} holds`}]:
      [{id:"clean",metric:"hits",title:"Note coverage",target:coverage,detail:`Land ${coverage} guitar notes`}])
  ];
}
