import {ROGUE_LEVELS,emptyRogueBucket,rogueKey} from "./campaign-roguelike-860.mjs";

export const EMPIRE_FIRST="empire-gaming-i";
export const EMPIRE_SECOND="empire-gaming-ii";
export const EMPIRE_PROLOGUE_COUNT=7;
export const BOSS_CHAPTER="boss-finale";
export const BOSS_RIVAL="cat-boss";
export const BOSS_NAME="Purrgath";
export const BOSS_TITLE="Devourer of Kibble";
export const EXPERT_BOSS_WINDOW=.8;
export function bossChallenge(level) {
  const index=ROGUE_LEVELS.indexOf(level);
  if(index<0)return null;
  return {difficulty:ROGUE_LEVELS[Math.min(index+1,ROGUE_LEVELS.length-1)],
    rivalLevel:level,rivalBlend:level==="expert"?0:1/3,
    modifier:level==="expert"?"boss-timing":"standard",window:level==="expert"?EXPERT_BOSS_WINDOW:1};
}
export function coopBossRivalSkill(dogId,chartLevel,bossBaseLevel) {
  const boss=dogId===BOSS_RIVAL?bossChallenge(bossBaseLevel):null;
  return boss && boss.difficulty===chartLevel
    ? {difficulty:boss.rivalLevel,levelBlend:boss.rivalBlend}
    : {difficulty:chartLevel,levelBlend:0};
}
export function splitEmpireProgress(progress, ids) {
  const legacyCleared=new Set(progress.legacyCleared);
  const buckets={...progress.buckets};
  const courses=[ids.slice(0,EMPIRE_PROLOGUE_COUNT),ids.slice(EMPIRE_PROLOGUE_COUNT)];
  for(const level of ROGUE_LEVELS){
    const legacy=buckets[rogueKey("empire-gaming",level)];
    if(!legacy)continue;
    if(legacy.records.some(r=>r.stages===ids.length)) for(const id of ids)legacyCleared.add(id);
    for(const [index,chapter] of [EMPIRE_FIRST,EMPIRE_SECOND].entries()){
      const key=rogueKey(chapter,level);
      if(Object.hasOwn(buckets,key))continue;
      const tracks=courses[index], start=index?EMPIRE_PROLOGUE_COUNT:0;
      const wins=(legacy.run?.wins??[]).slice(start,start+tracks.length);
      if(wins.length&&wins.every((w,i)=>w.track===tracks[i])){
        if(wins.length===tracks.length)for(const id of tracks)legacyCleared.add(id);
        buckets[key]={...emptyRogueBucket(),seed:legacy.seed,
          run:{id:"split-"+level+"-"+(index+1),tracks,attempts:wins.length,wins}};
      }else buckets[key]=emptyRogueBucket();
    }
  }
  return {...progress,buckets,legacyCleared:[...legacyCleared]};
}
