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
  return clean;
}

export function companionMasteryStatus(value, companionId) {
  const valid = companionIds.has(companionId);
  const points = valid ? (readCompanionMastery(value).dogs[companionId]?.length??0) : 0;
  const tiers = COMPANION_MASTERY_TIERS.map(tier=>({...tier, available:valid&&points>=tier.points}));
  return {valid,points,tiers,next:valid?tiers.find(tier=>!tier.available)??null:null};
}

export function companionMasteryAllows(value, companionId, role) {
  return companionMasteryStatus(value,companionId).tiers.some(tier=>tier.role===role&&tier.available);
}

export function awardCompanionMastery(value, {companionId,trackId,goals,mode,human}={}) {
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
  const earned=seen.size-prior.length;
  if(!earned)return unchanged;
  state.dogs[companionId]=[...seen];
  return {state,earned,opened:COMPANION_MASTERY_TIERS.filter(tier=>tier.points>prior.length&&tier.points<=seen.size).map(tier=>tier.role)};
}
