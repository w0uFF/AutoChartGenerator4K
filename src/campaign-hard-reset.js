import {CLASSIC_CHAPTER} from './campaign-chapters.js';

const list=value=>Array.isArray(value)?value:[];
const anyKeys=value=>Boolean(value&&typeof value==='object'&&Object.keys(value).length);
const markedCampaign=row=>row?.mode==='campaign';
const hasCampaignScores=map=>Object.values(map??{}).some(rows=>list(rows).some(markedCampaign));

export function hasCampaignProgress(store){
 const old=store.campaignExp58,rewards=store.campaignRewards;
 return Boolean(list(store.cleared).length||list(old?.cleared).length||anyKeys(old?.medals)||
  list(store.campaignSaves?.slots).some(slot=>list(slot?.cleared).length||anyKeys(slot?.medals)||anyKeys(slot?.scores)||slot?.lastChapter&&slot.lastChapter!==CLASSIC_CHAPTER)||
  list(rewards?.medals).length||list(rewards?.unlocked).length||rewards?.starterClears||
  hasCampaignScores(store.leaderboardExp58)||hasCampaignScores(store.scores));
}

function withoutCampaignScores(map){
 return Object.fromEntries(Object.entries(map??{}).flatMap(([key,rows])=>{
  if(!Array.isArray(rows)||!rows.some(markedCampaign))return [[key,rows]];
  const remaining=rows.filter(row=>!markedCampaign(row));
  return remaining.length?[[key,remaining]]:[];
 }));
}

export function hardResetCampaign(store,persist){
 const previous=store.campaignSaves??{slots:[],activeId:null,nextId:1};
 const slots=list(previous.slots).map(slot=>({...slot,cleared:[],medals:{},scores:{},lastChapter:CLASSIC_CHAPTER}));
 const activeId=slots.some(slot=>slot.id===previous.activeId)?previous.activeId:null;
 // Legacy untagged scores can include Free Play. Keep them out of scope but never remigrate them.
 const patch={
  campaignRewardEpoch:globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2)+Date.now().toString(36),
  campaignSaves:{...previous,slots,activeId},campaignRewards:{medals:[],unlocked:[],starterClears:0},
  campaignExp58:{cleared:[],medals:{}},cleared:[],
  leaderboardExp58:withoutCampaignScores(store.leaderboardExp58),scores:withoutCampaignScores(store.scores)
 };
 if(!persist({...store,...patch}))throw Error('Could not save the reset. Campaign progress was not changed.');
 Object.assign(store,patch);
}
