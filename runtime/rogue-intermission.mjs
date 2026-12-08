import {BOSS_TRACK} from "./campaign-procedural-872.mjs?v=892";
import {DOG_SPECIALTY,practiceSpecialty} from "../beta/group/match/practice-patterns.mjs?v=850";

const PERKS = Object.freeze([
  {id:"pressure",label:"Pressure",description:"The rivals play with slightly less precision on the next track."},
  {id:"prime",label:"Victory Bounty",description:"Win the next duel for 3 extra medal points."},
  {id:"clean",label:"Clean Take",description:"Win with at least 90% accuracy for 4 extra medal points."},
  {id:"combo",label:"In the Groove",description:"Win with a combo spanning 40% of the chart for 4 extra medal points."},
  {id:"closer",label:"Photo Finish",description:"Win by at least 30,000 score for 4 extra medal points."},
  {id:"double-down",kind:"risk",label:"Double Down",description:"Rivals play more precisely on the next track. Win for 7 extra medal points."}
].map(Object.freeze));

export function rogueRandom(seed) {
  let n = 2166136261;
  for (const char of String(seed)) n = Math.imul(n ^ char.codePointAt(0),16777619) >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let x = Math.imul(n ^ (n >>> 15),1 | n);
    x ^= x + Math.imul(x ^ (x >>> 7),61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const roguePerk = id => PERKS.find(perk => perk.id === id) ?? null;
export const rogueRivalPressure = id => id === "pressure" ? 1.18 : id === "double-down" ? .86 : 1;

export function perkOffers({seed,index,boss = false}) {
  const random = rogueRandom(seed + ":perks:" + index);
  const pool = PERKS.filter(perk => !boss || perk.id !== "closer").map(perk => ({perk,slot:random()}));
  return pool.sort((a,b) => a.slot-b.slot).slice(0,3).map(row => row.perk);
}

export function roguePerkReward(id,{accuracy,maxCombo,notes,margin} = {}) {
  if(id==="prime") return 3;
  if(id==="double-down") return 7;
  if(id==="clean") return accuracy>=90?4:0;
  if(id==="combo") return notes>0&&maxCombo>=Math.ceil(notes*.4)?4:0;
  if(id==="closer") return margin>=30000?4:0;
  return 0;
}

const weight = stats => stats.density * .58 + stats.peak * .38 + (stats.holdsOutOf ?? 0) * .4;
function patternFor(stats,dog){
  const favorite=DOG_SPECIALTY[dog], frequency=stats.patterns?.[favorite]??0;
  if(favorite&&frequency>=.035)return practiceSpecialty(dog)?.[0]??"Mixed patterns";
  if(stats.holdsOutOf>=.10)return "Long notes";
  if(stats.peak>=stats.density*1.65)return "Fast sections";
  return "Mixed patterns";
}

export function rivalOffers({seed,index,order,pool,trackInfo,difficulty,dogs,avoidDogs=[]}) {
  if(!Array.isArray(order)||!Array.isArray(pool)||!Number.isInteger(index)||index<1||
      !order[index]||order[index]===BOSS_TRACK) return [];
  const random=rogueRandom(seed+":rivals:"+index);
  const used=new Set(order.slice(0,index));
  const dogSet=[...new Set(dogs)].filter(dog=>typeof dog==="string");
  const preferred=dogSet.filter(dog=>!avoidDogs.includes(dog)), roster=preferred.length>=2?preferred:dogSet;
  const ranked=[...new Set(pool)].filter(id=>id!==BOSS_TRACK).flatMap(id=>{
    const row=trackInfo?.[id],stats=row?.levels?.[difficulty];
    return stats?[{id,stats,chapter:row.chapter,weight:weight(stats)}]:[];
  }).sort((a,b)=>a.weight-b.weight||a.id.localeCompare(b.id,"en"));
  const baseline=ranked.findIndex(row=>row.id===order[index]);
  if(baseline<0||!roster.length)return [];
  const priorChapter=trackInfo?.[order[index-1]]?.chapter;
  const candidates=ranked.flatMap((row,position)=>used.has(row.id)?[]:[{...row,cost:
    Math.abs(baseline-position)/Math.max(1,ranked.length-1)
    +(row.chapter&&row.chapter===priorChapter? .10:0)
    +(row.id===order[index]?-.28:0)+random()*.23}]).sort((a,b)=>a.cost-b.cost);
  const count=Math.min(Math.max(2,candidates.length),roster.length,index<3?2:3);
  if(!candidates.length)return [];
  const picked=new Set();
  return Array.from({length:count},(_,choice)=>{
    const row=candidates[choice]??candidates[0];
    const dog=roster.filter(id=>!picked.has(id)).map(id=>({id,cost:
      (row.stats.patterns?.[DOG_SPECIALTY[id]]??0)*2+random()*.22})).sort((a,b)=>b.cost-a.cost)[0].id;
    picked.add(dog);
    return {id:"rival-"+index+"-"+(choice+1),track:row.id,dog,pattern:patternFor(row.stats,dog)};
  });
}

export function applyRivalOffer(order,index,offer) {
  if(!Array.isArray(order)||!offer?.track||offer.track===BOSS_TRACK||index<1||
     index>=order.length-1||order.at(-1)!==BOSS_TRACK||order.slice(0,index).includes(offer.track))return null;
  const next=order.slice(), old=next.indexOf(offer.track);
  if(old>=index)next[old]=next[index];
  next[index]=offer.track;
  return next;
}
