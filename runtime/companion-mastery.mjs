export const COMPANION_MASTERY_VERSION = 1;

export const COMPANION_MASTERY_IDS = Object.freeze([
  "beauceron", "corgi", "collie", "husky", "beagle", "swiss", "aussie", "malinois", "staffie"
]);

export const COMPANION_MASTERY_TIERS = Object.freeze([
  Object.freeze({role:"background", label:"Background", points:4}),
  Object.freeze({role:"highway", label:"Highway", points:10}),
  Object.freeze({role:"hud", label:"Judgments & combo", points:18}),
  Object.freeze({role:"notes", label:"Notes & receptors", points:30})
]);

const companionIds = new Set(COMPANION_MASTERY_IDS);
const trackKey = /^[a-z0-9][a-z0-9_-]{0,95}$/u;
const stampKey = /^[a-z0-9][a-z0-9_-]{0,95}:(?:precision|combo|control)$/u;
const maxStamps = 384;
export const BOSS_FINALE_MASTERY = 1;
const bossTrackId = "cat-boss-finale";
const objectRecord = value => Boolean(value && typeof value === "object" && !Array.isArray(value));
const category = goal => goal === "precision" || goal === "combo" ? goal :
  goal === "holds" || goal === "clean" ? "control" : null;

export const emptyCompanionMastery = () => ({version:COMPANION_MASTERY_VERSION, dogs:{}});

export function readCompanionMastery(value, {strict=false}={}) {
  const invalid = () => { if(strict)throw new TypeError("Invalid companion mastery."); };
  const clean = emptyCompanionMastery();
  if(value == null)return clean;
  if(!objectRecord(value)||value.version!==COMPANION_MASTERY_VERSION||!objectRecord(value.dogs)){
    invalid();return clean;
  }
  for(const [dog,stamps] of Object.entries(value.dogs)){
    if(!companionIds.has(dog)||!Array.isArray(stamps)||stamps.length>maxStamps){
      invalid();continue;
    }
    const unique=new Set();
    for(const stamp of stamps){
      if(typeof stamp!=="string"||!stampKey.test(stamp)||unique.has(stamp)){invalid();continue;}
      unique.add(stamp);
    }
    if(unique.size)clean.dogs[dog]=[...unique];
  }
  if(value.practice!==undefined){
    if(!objectRecord(value.practice))invalid();
    else for(const [dog,tracks] of Object.entries(value.practice)){
      if(!companionIds.has(dog)||!objectRecord(tracks)||Object.keys(tracks).length>maxStamps){
        invalid();continue;
      }
      const entries=Object.entries(tracks).filter(([track,rank])=>{
        if(trackKey.test(track)&&Number.isInteger(rank)&&rank>=1&&rank<=4)return true;
        invalid();return false;
      });
      if(entries.length)(clean.practice??={})[dog]=Object.fromEntries(entries);
    }
  }
  if(value.finale!==undefined){
    if(!objectRecord(value.finale))invalid();
    else for(const [dog,won] of Object.entries(value.finale)){
      if(!companionIds.has(dog)||won!==true){invalid();continue;}
      (clean.finale??={})[dog]=true;
    }
  }
  return clean;
}

function masteryPoints(state, companionId) {
  const songs = new Map();
  for(const stamp of state.dogs[companionId]??[]){
    const track=stamp.slice(0,stamp.lastIndexOf(":"));
    songs.set(track,(songs.get(track)??0)+2);
  }
  for(const [track,units] of Object.entries(state.practice?.[companionId]??{})){
    songs.set(track,Math.max(units,songs.get(track)??0));
  }
  return [...songs.values()].reduce((total,units)=>total+units,0)/2+(state.finale?.[companionId]?BOSS_FINALE_MASTERY:0);
}

export function companionMasteryStatus(value, companionId) {
  const valid = companionIds.has(companionId);
  const points = valid ? masteryPoints(readCompanionMastery(value),companionId) : 0;
  const tiers = COMPANION_MASTERY_TIERS.map(tier=>({...tier, available:valid&&points>=tier.points}));
  return {valid,points,tiers,next:valid?tiers.find(tier=>!tier.available)??null:null};
}

export function companionMasteryAllows(value, companionId, role) {
  return companionMasteryStatus(value,companionId).tiers.some(tier=>tier.role===role&&tier.available);
}

export function awardCompanionMastery(value, {companionId,trackId,goals,mode,human,bossWon=false}={}) {
  const unchanged={state:value??emptyCompanionMastery(),earned:0,opened:[]};
  if(value?.version!==undefined&&value.version!==COMPANION_MASTERY_VERSION)return unchanged;
  if(human!==true||!["campaign","coop"].includes(mode)||!companionIds.has(companionId)||
      typeof trackId!=="string"||!trackKey.test(trackId)||!Array.isArray(goals)||goals.length>16)return unchanged;

  const state=readCompanionMastery(value);
  const prior=state.dogs[companionId]??[];
  const seen=new Set(prior);
  for(const goal of goals){
    // "Clean hits" substitutes for "Long-note control" on charts with few holds.
    const group=category(goal);
    if(group&&seen.size<maxStamps)seen.add(trackId+":"+group);
  }
  const newFinale=bossWon===true&&trackId===bossTrackId&&!state.finale?.[companionId];
  if(seen.size===prior.length&&!newFinale)return unchanged;
  const before=masteryPoints(state,companionId);
  if(seen.size!==prior.length)state.dogs[companionId]=[...seen];
  if(newFinale)(state.finale??={})[companionId]=true;
  const after=masteryPoints(state,companionId);
  return {state,saved:true,earned:after-before,opened:openedTiers(before,after)};
}

const PRACTICE_RANKS=Object.freeze(["A","S","SS","SSS"]);
const openedTiers=(before,after)=>COMPANION_MASTERY_TIERS.filter(tier=>tier.points>before&&tier.points<=after).map(tier=>tier.role);

export function awardFreePlayMastery(value, {companionId,trackId,rank,eligible}={}) {
  const unchanged={state:value??emptyCompanionMastery(),earned:0,medalPoints:0,opened:[]};
  const reached=PRACTICE_RANKS.indexOf(rank)+1;
  if(!reached||eligible!==true||!companionIds.has(companionId)||typeof trackId!=="string"||!trackKey.test(trackId)||
      value?.version!==undefined&&value.version!==COMPANION_MASTERY_VERSION)return unchanged;
  const state=readCompanionMastery(value);
  const dog=(state.practice??={})[companionId]??={};
  const prior=Object.hasOwn(dog,trackId)?dog[trackId]:0;
  if(reached<=prior||!prior&&Object.keys(dog).length>=maxStamps)return unchanged;
  const before=masteryPoints(state,companionId);
  Object.defineProperty(dog,trackId,{value:reached,enumerable:true,configurable:true,writable:true});
  const after=masteryPoints(state,companionId);
  return {state,saved:true,earned:after-before,medalPoints:(reached-prior)*2,opened:openedTiers(before,after)};
}
