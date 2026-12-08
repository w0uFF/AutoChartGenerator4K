export const ROGUE_LEVELS=["easy","normal","hard","expert"];
const NUMBER_LIMIT=1e6;
const MAX_TRACKS=256;
const VALID=/^[a-z0-9][a-z0-9_-]{0,95}$/u;
const KEY=/^[a-z0-9][a-z0-9_-]{0,95}\/(easy|normal|hard|expert)$/u;
const level=v=>ROGUE_LEVELS.includes(v);
const id=v=>typeof v==="string"&&VALID.test(v);
const bounded=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const score=n=>bounded(n,0,NUMBER_LIMIT);
const accuracy=n=>Number.isFinite(n)&&n>=0&&n<=100;
export const rogueKey=(chapter,difficulty)=>chapter+"/"+difficulty;
export const rogueRank=n=>[[1e6,"SSS"],[995e3,"SS"],[980e3,"S"],[920e3,"A"],[850e3,"B"],[750e3,"C"],[600e3,"D"],[450e3,"E"],[0,"F"]].find(([floor])=>n>=floor)?.[1];
export const emptyRogueBucket=()=>({run:null,records:[],seed:"first"});
const row=v=>v&&id(v.track)&&score(v.score)&&accuracy(v.accuracy)?{track:v.track,score:v.score,accuracy:v.accuracy}:null;
function readRun(v) {
  if(v==null)return null;
  if(!id(v.id)||!bounded(v.attempts,0,NUMBER_LIMIT)||!Array.isArray(v.tracks)||!v.tracks.length||v.tracks.length>MAX_TRACKS||
    !v.tracks.every(id)||new Set(v.tracks).size!==v.tracks.length||!Array.isArray(v.wins)||v.wins.length>v.tracks.length||v.wins.length>v.attempts)return null;
  const wins=v.wins.map(row);
  return wins.every((item,i)=>item?.track===v.tracks[i])?{id:v.id,tracks:[...v.tracks],attempts:v.attempts,wins}:null;
}
const record=v=>v&&id(v.id)&&score(v.score)&&accuracy(v.accuracy)&&bounded(v.stages,1,MAX_TRACKS)&&bounded(v.attempts,v.stages,NUMBER_LIMIT)?
  {id:v.id,score:v.score,accuracy:v.accuracy,stages:v.stages,attempts:v.attempts}:null;
export function readRogueProgress(raw,{strict=false}={}) {
  if(raw==null&&!strict)return {level:"normal",buckets:{},legacyCleared:[]};
  const stop=()=>{if(strict)throw new TypeError("Invalid Campaign challenge progress.");return {level:"normal",buckets:{},legacyCleared:[]};};
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||!level(raw.level)||!raw.buckets||typeof raw.buckets!=="object"||Array.isArray(raw.buckets))return stop();
  const inputs=Object.entries(raw.buckets);
  if(inputs.length>64)return stop();
  const legacyCleared=raw.legacyCleared??[];
  if(!Array.isArray(legacyCleared)||legacyCleared.length>MAX_TRACKS||!legacyCleared.every(id))return stop();
  const result={level:raw.level,buckets:{},legacyCleared:[...new Set(legacyCleared)]};
  for(const [key,value] of inputs){
    if(!KEY.test(key)||!value||!Array.isArray(value.records)||value.records.length>12)return stop();
    const run=readRun(value.run),records=value.records.map(record);
    if(value.run!=null&&!run||records.some(r=>!r)||new Set(records.map(r=>r.id)).size!==records.length)return stop();
    if(value.seed!=null&&!id(value.seed))return stop();
    result.buckets[key]={run,records,seed:value.seed??"first"};
  }
  return result;
}
export function createRogueRun(idValue,tracks){
  if(!id(idValue))return null;
  return readRun({id:idValue,attempts:0,tracks:[...tracks],wins:[]});
}
export function rogueActiveIndex(bucket,tracks) {
  const wins=bucket?.run?.wins??[];
  let matched=0;
  while(matched<wins.length&&wins[matched].track===tracks[matched])matched++;
  return matched;
}
export function rogueGoals(difficulty,chart) {
  const i=ROGUE_LEVELS.indexOf(difficulty), count=chart?.notes?.length??0;
  if(i<0||!count)return [];
  const holds=chart.notes.filter(note=>note?.end>note?.t).length;
  return [
    {id:"precision",title:"Precision",target:[76,83,89,93][i],detail:"accuracy"},
    {id:"combo",title:"Flow",target:Math.max(1,Math.floor(count*[.35,.48,.60,.72][i])),detail:"combo"},
    ...holds?[{id:"holds",title:"Long-note control",target:Math.min(holds,Math.max(1,Math.ceil(holds*[.6,.7,.8,.9][i]))),detail:"holds"}]:[]
  ];
}
export function rogueResult(bucket,run,track,chart,difficulty,result,bots,teamVerdict){
  const pos=run?.wins.length;
  const candidate=row({track,score:result?.score,accuracy:result?.accuracy});
  if(!candidate||!bounded(result.maxCombo,0,2e5)||!bounded(result.completedHolds,0,2e5)||
    !Array.isArray(bots)||!bots.length||bots.length>2||!bots.every(score)||!level(difficulty)||
    !run||run.tracks[pos]!==track||run.attempts>=NUMBER_LIMIT)return null;
  const won=teamVerdict??bots.every(n=>candidate.score>n);
  const earned=rogueGoals(difficulty,chart).filter(goal=>({precision:result.accuracy,combo:result.maxCombo,holds:result.completedHolds})[goal.id]>=goal.target).map(x=>x.id);
  const next={...run,attempts:run.attempts+1,wins:won?[...run.wins,candidate]:run.wins};
  const done=next.wins.length===next.tracks.length;
  let records=bucket.records, completion=null;
  if(done){
    completion={id:run.id,stages:run.tracks.length,attempts:next.attempts,
      score:Math.round(next.wins.reduce((sum,w)=>sum+w.score,0)/next.wins.length),
      accuracy:Math.round(next.wins.reduce((sum,w)=>sum+w.accuracy,0)/next.wins.length*100)/100};
    records=[...records.filter(r=>r.id!==completion.id),completion].sort((a,b)=>b.score-a.score||b.accuracy-a.accuracy||a.attempts-b.attempts).slice(0,8);
  }
  return {won,earned,done,completion,bucket:{run:next,records,seed:bucket.seed??"first"}};
}
const hash=v=>[...v].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261);
export function rogueLineup(tracks,ownDog,roster,chapter,seed="first") {
  const viable=[...new Set(roster.filter(id))].filter(dog=>dog!==ownDog);
  let previous=[];
  return tracks.map((track,index)=>{
    const count=Math.min(viable.length,index===tracks.length-1?2:1);
    previous=viable.slice().sort((a,b)=>Number(previous.includes(a))-Number(previous.includes(b))||
      hash(chapter+":"+seed+":"+track+":"+a)-hash(chapter+":"+seed+":"+track+":"+b)||a.localeCompare(b)).slice(0,count);
    return previous;
  });
}
