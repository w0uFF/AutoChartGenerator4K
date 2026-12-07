export const RIVAL_LEVELS=Object.freeze(["easy","normal","hard","expert"]);
export const RIVAL_STAGES=Object.freeze([
  Object.freeze({track:"mon-petit",dogs:Object.freeze(["aussie"])}),
  Object.freeze({track:"quel-luxe-original",dogs:Object.freeze(["beagle"])}),
  Object.freeze({track:"quel-luxe-final",dogs:Object.freeze(["husky","collie"])}),
]);
export function rivalProgress(value){
  const cleared=Object.fromEntries(RIVAL_LEVELS.map(level=>[level,
    Number.isInteger(value?.cleared?.[level])?Math.max(0,Math.min(RIVAL_STAGES.length,value.cleared[level])):0]));
  return {level:RIVAL_LEVELS.includes(value?.level)?value.level:"normal",cleared};
}
export function rivalSeed(track,dog,level){
  return [..."wuffbeat-rivals-v1:"+track+":"+dog+":"+level].reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0),0)>>>0;
}
export function rivalFinish(value,level,index,score,bots){
  const next=rivalProgress(value);
  const stage=RIVAL_STAGES[index];
  if(!stage||!RIVAL_LEVELS.includes(level)||index>next.cleared[level]||
    typeof score!=="number"||!Number.isFinite(score)||!Array.isArray(bots)||bots.length!==stage.dogs.length||
    bots.some(x=>!Number.isFinite(x)||x<0))return {won:false,next};
  const won=bots.every(x=>score>x);
  if(won)next.cleared[level]=Math.max(next.cleared[level],index+1);
  next.level=level;
  return {won,next};
}
