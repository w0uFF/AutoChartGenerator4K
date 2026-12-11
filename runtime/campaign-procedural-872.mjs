import {classifyPracticePatterns} from "../beta/group/match/practice-patterns.mjs?v=billie-shields";
export const BOSS_TRACK = "cat-boss-finale";
export const CAMPAIGN_LENGTHS = Object.freeze(["3", "5", "7", "all"]);
export const routeLength = id => CAMPAIGN_LENGTHS.find(length => id === "route-" + length) ?? null;
export const routeTitle = length => length === "all" ? "All tracks" : length + " tracks";
const difficultyLevels=["easy","normal","hard","expert"];

export function describeCampaignChart(chart) {
  if (!chart?.notes?.length || !(chart.duration > 0)) return null;
  let left=0, peak=0, sustained=0;
  for(let right=0;right<chart.notes.length;right++){
    const note=chart.notes[right];
    while(note.t-chart.notes[left].t>=4)left++;
    peak=Math.max(peak,(right-left+1)/4);
    if(note.end>note.t)sustained++;
  }
  const patterns=Object.create(null);
  for(const tags of classifyPracticePatterns(chart.notes,chart.bpm).values())
    for(const tag of tags)patterns[tag]=(patterns[tag]??0)+1;
  for(const tag of Object.keys(patterns))patterns[tag]/=chart.notes.length;
  return {density:chart.notes.length/chart.duration,peak,bpm:chart.bpm??120,holdsOutOf:sustained/chart.notes.length,...(Object.keys(patterns).length?{patterns}:{})};
}

function seededRandom(seed) {
  let state=2166136261;
  for(const char of String(seed))state=Math.imul(state^char.codePointAt(0),16777619)>>>0;
  return ()=>{
    state=(state+0x6d2b79f5)>>>0;
    let x=Math.imul(state^(state>>>15),1|state);
    x^=x+Math.imul(x^(x>>>7),61|x);
    return ((x^(x>>>14))>>>0)/4294967296;
  };
}

export function selectCampaignRoute({length,tracks,trackInfo,difficulty,seed,previous=[]}) {
  if(!CAMPAIGN_LENGTHS.includes(length)||!difficultyLevels.includes(difficulty)||!Array.isArray(tracks)||!tracks.includes(BOSS_TRACK))return [];
  const bossLevel=difficultyLevels[Math.min(difficultyLevels.indexOf(difficulty)+1,difficultyLevels.length-1)];
  if(!trackInfo?.[BOSS_TRACK]?.levels?.[bossLevel])return [];
  const rng=seededRandom(seed+":"+difficulty+":"+length);
  const items=[...new Set(tracks)].sort().filter(id=>id!==BOSS_TRACK).flatMap(id=>{
    const row=trackInfo[id],stats=row?.levels?.[difficulty];
    if(!stats)return [];
    return [{id,chapter:row.chapter,stats,weight:stats.density*.58+stats.peak*.38+(stats.holdsOutOf??0)*.4,trick:rng()}];
  }).sort((a,b)=>a.weight-b.weight||a.id.localeCompare(b.id,"en"));
  const count=length==="all"?items.length:Number(length);
  if(!count||count>items.length)return [];
  items.forEach((v,i)=>{v.rank=i/Math.max(1,items.length-1);});
  const result=[];
  const weightOnRepeat=length==="all"?.16:.36;
  for(let pos=0;pos<count;pos++){
    const prev=result.at(-1), pending=result.at(-2);
    const target=length==="all"?(pos+.5)/count:.18+.69*pos/Math.max(1,count-1);
    const band=Math.floor(pos/5)*5;
    const minRank=length==="all"?band/Math.max(1,count-1):Math.max(0,target-.36);
    const ceiling=length==="all"?Math.min(1,(band+4)/Math.max(1,count-1)):Math.min(1,target+.33);
    const local=items.filter(v=>v.rank>=minRank&&v.rank<=ceiling);
    const candidates=local.length?local:items;
    const weighted=candidates.map(v=>{
      const repeated=prev?.chapter===v.chapter?(pending?.chapter===v.chapter? .22:.12):0;
      const jumped=prev?Math.max(0,Math.abs(v.rank-prev.rank)-.36)*.38:0;
      const sameStyle=prev&&Math.abs(v.stats.bpm-prev.stats.bpm)<8?.035:0;
      const rerun=previous[pos]===v.id?weightOnRepeat:previous.includes(v.id)&&length!=="all"?.07:0;
      return {v,cost:Math.abs(v.rank-target)*.62+repeated+jumped+sameStyle+rerun+v.trick*.32+rng()*.30};
    }).sort((a,b)=>a.cost-b.cost);
    const chosen=weighted[0].v;
    result.push(chosen);
    items.splice(items.indexOf(chosen),1);
  }
  return [...result.map(v=>v.id),BOSS_TRACK];
}
