export const SCROLL_MIN_LEAD = .15;
export const SCROLL_MAX_LEAD = 3;
const SCROLL_SCALE = 9.3;
export const SCROLL_DEFAULT_LEAD = SCROLL_SCALE / 12;
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
const round = value => Number(value.toFixed(2));
export const SCROLL_VALUE_MIN = round(SCROLL_SCALE / SCROLL_MAX_LEAD);
export const SCROLL_VALUE_MAX = round(SCROLL_SCALE / SCROLL_MIN_LEAD);
export const scrollSpeedLabel = seconds => round(SCROLL_SCALE / clamp(Number(seconds)||SCROLL_DEFAULT_LEAD,SCROLL_MIN_LEAD,SCROLL_MAX_LEAD));
export function scrollSpeedSeconds(value){
  if(value>=SCROLL_VALUE_MAX)return SCROLL_MIN_LEAD;
  if(value<=SCROLL_VALUE_MIN)return SCROLL_MAX_LEAD;
  return SCROLL_SCALE/value;
}
