import {medalWallet} from './campaign-medal-wallet.js';
import {CLASSIC_CHAPTER,EMPIRE_CHAPTER,EMPIRE_TRACK_IDS} from './campaign-chapters.js';

export const STARTER_REWARD_TRACKS=Object.freeze(['mon-petit','quel-luxe-original','quel-luxe-final','the-funeral']);
export const CAMPAIGN_REWARDS=Object.freeze([
 Object.freeze({id:'classic-bars',name:'Classic Bars',role:'notes',kind:'Notes & receptors',target:STARTER_REWARD_TRACKS.length,chapter:CLASSIC_CHAPTER,scope:'Starter Playlist',objective:'clears'}),
 Object.freeze({id:'copper-signal',name:'Classic Circles',role:'notes',kind:'Notes & receptors',target:4,chapter:CLASSIC_CHAPTER,scope:'Starter Playlist'}),
 Object.freeze({id:'vinyl-gold',name:'Vinyl Gold',role:'hud',kind:'HUD & judgments',target:10,scope:'all Campaign chapters'})
]);
const goalIds=new Set(['precision','combo','holds']);
const rewardsById=new Map(CAMPAIGN_REWARDS.map(reward=>[reward.id,reward]));

export function campaignRewardProgress(store){
 const ledger=Array.isArray(store.campaignRewards?.medals)?store.campaignRewards.medals:[];
 const unlocked=Array.isArray(store.campaignRewards?.unlocked)?store.campaignRewards.unlocked:[];
 return CAMPAIGN_REWARDS.map(reward=>({
  ...reward,count:reward.objective==='clears'?(store.campaignRewards?.starterClears??0):
   ledger.filter(entry=>!reward.chapter||entry?.[2]===reward.chapter).length,unlocked:unlocked.includes(reward.id)
 }));
}

export function updateCampaignRewards(store,tracks){
 const catalog=new Map(EMPIRE_TRACK_IDS.map(id=>[id,EMPIRE_CHAPTER]));
 for(const track of tracks)if(track.official)catalog.set(track.id,track.chapter??CLASSIC_CHAPTER);
 const before=store.campaignRewards;
 const ledger=new Map();
 function add(track,goal,chapter){if(typeof track==='string'&&track&&goalIds.has(goal)&&typeof chapter==='string'&&chapter)ledger.set(JSON.stringify([track,goal]),[track,goal,chapter]);}
 if(Array.isArray(before?.medals))for(const item of before.medals){
  if(Array.isArray(item))add(item[0],item[1],catalog.get(item[0])??item[2]);
 }
 const slots=Array.isArray(store.campaignSaves?.slots)?store.campaignSaves.slots:[];
 for(const progress of [store.campaignExp58,...slots]){
  for(const [key,goals] of Object.entries(progress?.medals??{})){
   const split=key.lastIndexOf('/');
   if(split<1||split===key.length-1||!Array.isArray(goals))continue;
   const track=key.slice(0,split),chapter=catalog.get(track);
   for(const goal of goals)add(track,goal,chapter);
  }
 }
 const medals=[...ledger.values()];
 const starterClears=Math.max(0,...[store.campaignExp58,...slots].map(progress=>{
  const cleared=new Set(Array.isArray(progress?.cleared)?progress.cleared:[]);
  return STARTER_REWARD_TRACKS.filter(id=>cleared.has(id)).length;
 }));
 const oldUnlocked=new Set(Array.isArray(before?.unlocked)?before.unlocked:[]);
 const unlocked=CAMPAIGN_REWARDS.filter(reward=>oldUnlocked.has(reward.id)||
  (reward.objective==='clears'?starterClears:medals.filter(entry=>!reward.chapter||entry[2]===reward.chapter).length)>=reward.target).map(reward=>reward.id);
 const next={medals,unlocked,starterClears};
 const changed=JSON.stringify(before)!==JSON.stringify(next);
 if(changed)store.campaignRewards=next;
 return {changed,unlocked:unlocked.filter(id=>!oldUnlocked.has(id)).map(id=>rewardsById.get(id))};
}

export function campaignSkinSelectable(store,id,role){
 const reward=rewardsById.get(id);
 if(!reward)return true;
 return reward.role===role&&((Array.isArray(store.campaignRewards?.unlocked)&&store.campaignRewards.unlocked.includes(id))||medalWallet(store).purchased.includes(id));
}
