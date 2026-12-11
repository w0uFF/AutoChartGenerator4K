import {BOSS_TRACK} from "./campaign-procedural-872.mjs?v=892";
import {DOG_SPECIALTY,practiceSpecialty} from "../beta/group/match/practice-patterns.mjs?v=billie-shields";

const PERKS = Object.freeze([
  {id:"pressure",kind:"upgrade",label:"Pressure",description:"Rivals play a little less precisely throughout the next track."},
  {id:"cold-start",kind:"upgrade",label:"Cold Start",description:"Rivals play less precisely in the first half of the next chart."},
  {id:"wide-window",kind:"upgrade",label:"Breathing Room",description:"Your hit windows are 12% wider for this track."},
  {id:"double-down",kind:"risk",points:7,label:"Double Down",description:"Rivals play more precisely throughout the next track. Win"},
  {id:"final-rush",kind:"risk",points:6,label:"Final Rush",description:"Rivals play more precisely in the second half of the next chart. Win",retired:true},
  {id:"head-start",kind:"risk",points:6,label:"Head Start",description:"Rivals start with a {bonus}-point lead. Win"},
  {id:"combo-chase",kind:"risk",points:7,label:"Combo Chase",description:"Rivals gain up to {bonus} extra score from their best combo. Win"},
  {id:"tight-window",kind:"risk",points:7,label:"Needle Eye",description:"Your hit windows are 12% narrower for this track. Win"},
  {id:"ghost-notes",kind:"risk",points:8,label:"Ghost Notes",description:"Incoming notes disappear before the hit line. Hold notes reappear while held. Win"},
  {id:"prime",kind:"neutral",points:3,label:"Victory Bounty",description:"Win the next duel"},
  {id:"clean",kind:"neutral",points:4,label:"Clean Take",description:"Win with at least 90% accuracy"},
  {id:"combo",kind:"neutral",points:4,label:"In the Groove",description:"Win with a combo spanning 40% of the chart"},
  {id:"closer",kind:"neutral",points:4,label:"Photo Finish",description:"Win by at least 30,000 score",regularOnly:true},
  {id:"boss-signal-jam",kind:"upgrade",label:"Signal Jam",description:"Purrgath plays less precisely in the second half of the boss track.",bossOnly:true},
  {id:"boss-clean-signal",kind:"neutral",points:4,label:"Clean Signal",description:"Beat Purrgath with at least 90% accuracy",bossOnly:true},
  {id:"boss-kibble-boost",kind:"risk",points:8,label:"Kibble Boost",description:"Purrgath starts with a {bonus}-point lead. Win",bossOnly:true}
].map(perk=>Object.freeze({...perk,description:perk.points
  ?perk.description+" for "+perk.points+" extra medal points."
  :perk.description})));

const PLAYER_WINDOW_FACTOR=Object.freeze({"tight-window":.88,"wide-window":1.12});
export const rogueTimingWindowScale=(base,perk)=>base*(Object.hasOwn(PLAYER_WINDOW_FACTOR,perk)?PLAYER_WINDOW_FACTOR[perk]:1);

export function roguePlayerModifier(base,perk){
  const suffix=perk==="tight-window"?"tight":perk==="wide-window"?"wide":null;
  return suffix?(typeof base==="string"&&base.startsWith("boss-")?"boss-":"")+"perk-"+suffix:base;
}
export function ghostNoteCutoff(time,lead){
  return time+Math.min(.24,Math.max(.03,lead*.42));
}

const LEVEL_OFFSETS = Object.freeze({easy:-1,normal:0,hard:1,expert:2});
const RIVAL_SCORE_LIMITS=Object.freeze({
  "head-start":Object.freeze({easy:14000,normal:18000,hard:22000,expert:26000}),
  "combo-chase":Object.freeze({easy:24000,normal:30000,hard:36000,expert:42000}),
  "boss-kibble-boost":Object.freeze({easy:22000,normal:28000,hard:34000,expert:40000})
});
const RIVAL_COMBO_TARGETS=Object.freeze({easy:26,normal:76,hard:160,expert:385});
function rivalScoreLimit(id,level){
  const values=Object.hasOwn(RIVAL_SCORE_LIMITS,id)?RIVAL_SCORE_LIMITS[id]:null;
  return values?(Object.hasOwn(values,level)?values[level]:values.normal):0;
}
export function rogueRivalScoreBonus(id,level,notes,maxCombo){
  const maximum=rivalScoreLimit(id,level);
  if(id==="head-start"||id==="boss-kibble-boost")return maximum;
  if(id!=="combo-chase"||!Number.isFinite(notes)||notes<=0||!Number.isFinite(maxCombo))return 0;
  const target=Object.hasOwn(RIVAL_COMBO_TARGETS,level)?RIVAL_COMBO_TARGETS[level]:RIVAL_COMBO_TARGETS.normal;
  const cap=Math.max(1,Math.min(target,Math.floor(notes*.5)));
  const floor=Math.min(4,cap-1);
  const share=Math.max(0,Math.min(1,(maxCombo-floor)/(cap-floor)));
  return Math.round(maximum*share);
}

const pick = (items,random) => items[Math.floor(random()*items.length)];
const PRESSURE_WINDOWS = Object.freeze({
  "cold-start":Object.freeze({phase:"opening",multiplier:1.29}),
  "final-rush":Object.freeze({phase:"closing",multiplier:.77}),
  "boss-signal-jam":Object.freeze({phase:"closing",multiplier:1.26})
});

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
export const rogueRivalPressureWindow = id => Object.hasOwn(PRESSURE_WINDOWS,id) ? PRESSURE_WINDOWS[id] : undefined;

export function roguePerkPoints(id,level) {
  const points=roguePerk(id)?.points;
  return points?points+(Object.hasOwn(LEVEL_OFFSETS,level)?LEVEL_OFFSETS[level]:0):0;
}

export function roguePerkDescription(id,level,scoreLevel=level) {
  const perk=roguePerk(id),points=roguePerkPoints(id,level);
  if(!perk)return "";
  const limits=(Array.isArray(scoreLevel)&&scoreLevel.length?scoreLevel:[scoreLevel]).map(value=>rivalScoreLimit(id,value));
  const min=Math.min(...limits),max=Math.max(...limits);
  const amount=min===max?min.toLocaleString("en-US"):
    min.toLocaleString("en-US")+"–"+max.toLocaleString("en-US");
  const description=perk.description.replace("{bonus}",amount);
  return points?description.replace(/\d+(?= extra medal points\.$)/,String(points)):description;
}

export function validPerkDraft(cards,{boss}={}) {
  const ids = cards?.map(card => typeof card === "string" ? card : card.id) ?? [];
  const perks = ids.map(roguePerk), kinds=perks.map(perk=>perk?.kind);
  return ids.length === 3 && new Set(ids).size === 3 && kinds.every(Boolean) &&
    kinds.includes("risk") && kinds.includes("upgrade") &&
    (boss===true?perks.every(perk=>perk.bossOnly)&&kinds.includes("neutral"):boss===false?perks.every(perk=>!perk.bossOnly):true);
}

export function perkOffers({seed,index,boss=false,previousHadNeutral}) {
  const random=rogueRandom(seed+":perks:"+index);
  const eligible=PERKS.filter(card=>boss?card.bossOnly:!card.retired&&!card.bossOnly);
  if(boss)return eligible;
  const fromKind=kind=>eligible.filter(card=>card.kind===kind);
  const upgrade=pick(fromKind("upgrade"),random),risk=pick(fromKind("risk"),random);
  const drawnKind=pick(["upgrade","risk","neutral"],random);
  const thirdKind=previousHadNeutral===false?"neutral":drawnKind;
  const third=pick(fromKind(thirdKind).filter(card=>card!==upgrade&&card!==risk),random);
  return [upgrade,risk,third].map(perk=>({perk,slot:random()}))
    .sort((a,b)=>a.slot-b.slot).map(row=>row.perk);
}

export function replaceRetiredRisk(cards,seed,index){
  if(!validPerkDraft(cards))return cards;
  const ids=cards.map(card=>typeof card==="string"?card:card.id);
  if(!ids.includes("final-rush"))return cards;
  const replacement=pick(PERKS.filter(card=>["head-start","combo-chase"].includes(card.id)&&!ids.includes(card.id)),
    rogueRandom(seed+":risk-refresh:"+index));
  return cards.map(card=>(typeof card==="string"?card:card.id)==="final-rush"?(typeof card==="string"?replacement.id:replacement):card);
}

export function roguePerkReward(id,{accuracy,maxCombo,notes,margin,level} = {}) {
  const points=roguePerkPoints(id,level);
  if(id==="clean"||id==="boss-clean-signal") return accuracy>=90?points:0;
  if(id==="combo") return notes>0&&maxCombo>=Math.ceil(notes*.4)?points:0;
  if(id==="closer") return margin>=30000?points:0;
  return points;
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
  const count=Math.min(Math.max(2,candidates.length),Math.max(roster.length,candidates.length),index<3?2:3);
  if(!candidates.length)return [];
  const picked=new Set();
  return Array.from({length:count},(_,choice)=>{
    const row=candidates[choice]??candidates[0];
    const fresh=roster.filter(id=>!picked.has(id));
    const dog=(fresh.length?fresh:roster).map(id=>({id,cost:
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
