import {campaignObjectiveGoals,earnedCampaignObjectives} from "./campaign-economy.mjs?v=892";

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
const expeditionModifiers=["none","second-chance","high-stakes"];
const offerId=v=>typeof v==="string"&&/^[a-z0-9][a-z0-9:_-]{0,95}$/u.test(v);
export const rogueKey=(chapter,difficulty)=>chapter+"/"+difficulty;
export const rogueRank=n=>[[1e6,"SSS"],[995e3,"SS"],[980e3,"S"],[920e3,"A"],[850e3,"B"],[750e3,"C"],[600e3,"D"],[450e3,"E"],[0,"F"]].find(([floor])=>n>=floor)?.[1];
export const emptyRogueBucket=()=>({run:null,records:[],seed:"first"});
const row=v=>v&&id(v.track)&&score(v.score)&&accuracy(v.accuracy)?{track:v.track,score:v.score,accuracy:v.accuracy}:null;
export function newSoloExpedition(modifier="none"){
  return {modifier:expeditionModifiers.includes(modifier)?modifier:"none",secondChanceUsed:false,lost:false,stages:[]};
}
function readSoloExpedition(value,tracks){
  if(!value||!expeditionModifiers.includes(value.modifier)||typeof value.secondChanceUsed!=="boolean"||
    typeof value.lost!=="boolean"||!Array.isArray(value.stages)||value.stages.length>tracks.length)return null;
  const stages=[],seen=new Set();
  for(const entry of value.stages){
    if(!entry||!bounded(entry.index,1,tracks.length-1)||seen.has(entry.index)||
      !Array.isArray(entry.rivals)||entry.rivals.length>3||!Array.isArray(entry.perks)||entry.perks.length>3||
      !entry.perks.every(offerId)||new Set(entry.perks).size!==entry.perks.length)return null;
    const rivals=entry.rivals.map(rival=>rival&&offerId(rival.id)&&id(rival.track)&&id(rival.dog)&&
      typeof rival.pattern==="string"&&rival.pattern.length<=72?{id:rival.id,track:rival.track,dog:rival.dog,pattern:rival.pattern}:null);
    if(rivals.some(rival=>!rival)||new Set(rivals.map(rival=>rival.id)).size!==rivals.length)return null;
    const rival=entry.rival??null,perk=entry.perk??null;
    if(rival!==null&&!rivals.some(choice=>choice.id===rival&&choice.track===tracks[entry.index]))return null;
    if(perk!==null&&(!entry.perks.includes(perk)||rivals.length&&!rival))return null;
    seen.add(entry.index);
    stages.push({index:entry.index,rivals,rival,perks:[...entry.perks],perk});
  }
  if(value.opener!==undefined&&(!Array.isArray(value.opener)||value.opener.length<1||value.opener.length>2||!value.opener.every(id)))return null;
  if(value.lineup!==undefined&&!validSoloLineup(value.lineup,tracks))return null;
  return {modifier:value.modifier,secondChanceUsed:value.secondChanceUsed,lost:value.lost,stages,
    ...(value.opener?{opener:[...value.opener]}:{}),...(value.lineup?{lineup:value.lineup.map(dogs=>[...dogs])}:{})};
}
function validSoloLineup(lineup,tracks){
  return Array.isArray(lineup)&&lineup.length===tracks.length&&Array.from(lineup).every(dogs=>
    Array.isArray(dogs)&&dogs.length>=1&&dogs.length<=2&&Array.from(dogs).every(id)&&new Set(dogs).size===dogs.length);
}
export function createSoloRevenge(idValue,previous,lineup,modifier="none"){
  if(!previous||previous.id===idValue||!Array.isArray(previous.tracks)||!Array.isArray(previous.wins)||
    previous.wins.length!==previous.tracks.length||!validSoloLineup(lineup,previous.tracks))return null;
  const run=createRogueRun(idValue,previous.tracks);
  return run?{...run,expedition:{...newSoloExpedition(modifier),lineup:lineup.map(dogs=>[...dogs])}}:null;
}
export function settleSoloExpedition(expedition,won){
  if(!expedition||won||expedition.lost)return expedition;
  if(expedition.modifier==="second-chance"&&!expedition.secondChanceUsed)return {...expedition,secondChanceUsed:true};
  return {...expedition,lost:true};
}
function readRun(v) {
  if(v==null)return null;
  if(!id(v.id)||!bounded(v.attempts,0,NUMBER_LIMIT)||!Array.isArray(v.tracks)||!v.tracks.length||v.tracks.length>MAX_TRACKS||
    !v.tracks.every(id)||new Set(v.tracks).size!==v.tracks.length||!Array.isArray(v.wins)||v.wins.length>v.tracks.length||v.wins.length>v.attempts)return null;
  const wins=v.wins.map(row);
  if(!wins.every((item,i)=>item?.track===v.tracks[i]))return null;
  const expedition=v.expedition==null?null:readSoloExpedition(v.expedition,v.tracks);
  if(v.expedition!=null&&!expedition)return null;
  return {id:v.id,tracks:[...v.tracks],attempts:v.attempts,wins,...expedition?{expedition}:{}};
}
const record=v=>v&&id(v.id)&&score(v.score)&&accuracy(v.accuracy)&&bounded(v.stages,1,MAX_TRACKS)&&bounded(v.attempts,v.stages,NUMBER_LIMIT)?
  {id:v.id,score:v.score,accuracy:v.accuracy,stages:v.stages,attempts:v.attempts,
    ...(expeditionModifiers.includes(v.modifier)?{modifier:v.modifier}:{}),...(typeof v.assisted==="boolean"?{assisted:v.assisted}:{})}:null;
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
  return ROGUE_LEVELS.includes(difficulty)?campaignObjectiveGoals(chart):[];
}
export function rogueResult(bucket,run,track,chart,difficulty,result,bots,teamVerdict){
  const pos=run?.wins.length;
  const candidate=row({track,score:result?.score,accuracy:result?.accuracy});
  if(!candidate||!bounded(result.maxCombo,0,2e5)||!bounded(result.completedHolds,0,2e5)||
    !Array.isArray(bots)||!bots.length||bots.length>2||!bots.every(score)||!level(difficulty)||
    !run||run.tracks[pos]!==track||run.attempts>=NUMBER_LIMIT)return null;
  const won=teamVerdict??bots.every(n=>candidate.score>n);
  const earned=earnedCampaignObjectives(chart,result);
  const next={...run,attempts:run.attempts+1,wins:won?[...run.wins,candidate]:run.wins};
  const done=next.wins.length===next.tracks.length;
  let records=bucket.records, completion=null;
  if(done){
    completion={id:run.id,stages:run.tracks.length,attempts:next.attempts,
      score:Math.round(next.wins.reduce((sum,w)=>sum+w.score,0)/next.wins.length),
      accuracy:Math.round(next.wins.reduce((sum,w)=>sum+w.accuracy,0)/next.wins.length*100)/100};
    if(run.expedition){
      completion.modifier=run.expedition.modifier;
      completion.assisted=run.expedition.secondChanceUsed||run.expedition.stages.some(choice=>["pressure","cold-start","wide-window"].includes(choice.perk));
    }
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
