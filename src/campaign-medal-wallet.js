export const MEDAL_BONUS_COST=Object.freeze({'classic-bars':2,'copper-signal':2,'vinyl-gold':5});
export const MEDAL_WALLET_KEY='wuffbeat-campaign-medal-wallet-v1';
const lockName='wuffbeat-campaign-medal-purchase';
const costFor=id=>Object.hasOwn(MEDAL_BONUS_COST,id)?MEDAL_BONUS_COST[id]:0;
const epochFor=store=>store?.campaignRewardEpoch??'legacy';
const goals=new Set(['precision','combo','holds']);

function readPurchases(storage,store){
 const item=JSON.parse(storage.getItem(MEDAL_WALLET_KEY)??'null');
 if(item===null||item.epoch!==epochFor(store))return [];
 if(!Array.isArray(item.purchases)||item.purchases.length>Object.keys(MEDAL_BONUS_COST).length||
  item.purchases.some(id=>typeof id!=='string'||!costFor(id))||new Set(item.purchases).size!==item.purchases.length)
  throw new Error('The saved medal wallet could not be read.');
 return item.purchases;
}

export function medalWallet(store,storage){
 const medals=new Set();
 const entries=store?.campaignRewards?.medals;
 if(Array.isArray(entries))for(const item of entries){
  if(Array.isArray(item)&&typeof item[0]==='string'&&item[0]&&goals.has(item[1]))medals.add(JSON.stringify([item[0],item[1]]));
 }
 let purchased=[],readable=true;
 try{purchased=readPurchases(storage??globalThis.localStorage,store);}catch{readable=false;}
 const spent=purchased.reduce((sum,id)=>sum+costFor(id),0);
 return {earned:medals.size,spent,balance:Math.max(0,medals.size-spent),purchased,readable};
}

export async function spendCampaignMedals(id,{readStore,storage,locks=globalThis.navigator?.locks}={}){
 const cost=costFor(id);
 if(!cost)return {ok:false,reason:'unknown'};
 if(!locks?.request)return {ok:false,reason:'unavailable'};
 try{
  return await locks.request(lockName,()=>{
   storage??=globalThis.localStorage;
   const store=readStore();
   const wallet=medalWallet(store,storage);
   if(!wallet.readable)return {ok:false,reason:'unavailable'};
   if(wallet.purchased.includes(id)||store?.campaignRewards?.unlocked?.includes(id))return {ok:false,reason:'owned'};
   if(wallet.balance<cost)return {ok:false,reason:'balance'};
   storage.setItem(MEDAL_WALLET_KEY,JSON.stringify({epoch:epochFor(store),purchases:[...wallet.purchased,id]}));
   return {ok:true};
  });
 }catch{return {ok:false,reason:'unavailable'};}
}
