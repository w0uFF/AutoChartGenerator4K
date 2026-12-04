import test from 'node:test';
import assert from 'node:assert/strict';
import {MEDAL_WALLET_KEY,medalWallet,spendCampaignMedals} from '../src/campaign-medal-wallet.js';
import {campaignSkinSelectable,updateCampaignRewards} from '../src/campaign-rewards.js';
import {hardResetCampaign} from '../src/campaign-hard-reset.js';

function setup(medals){
 const state={campaignRewards:{medals,unlocked:[]}};
 const storage=new Map();
 storage.getItem=key=>storage.get(key)??null;
 storage.setItem=storage.set.bind(storage);
 let job=Promise.resolve();
 const locks={request(_name,callback){const next=job.then(callback);job=next.catch(()=>{});return next;}};
 const buy=id=>spendCampaignMedals(id,{readStore:()=>state,storage,locks});
 return {state,storage,buy};
}
const two=[['one','combo','classic'],['one','precision','classic']];

test('counts distinct track objectives, spends separately and prevents purchasing a reward twice',async()=>{
 const {state,storage,buy}=setup([...two,['one','combo','classic'],['one','invalid','classic']]);
 const before=structuredClone(state);
 assert.deepEqual(medalWallet(state,storage),{earned:2,spent:0,balance:2,purchased:[],readable:true});
 assert.deepEqual(await Promise.all([buy('classic-bars'),buy('classic-bars'),buy('copper-signal')]),
  [{ok:true},{ok:false,reason:'owned'},{ok:false,reason:'balance'}]);
 assert.deepEqual(medalWallet(structuredClone(state),storage),{earned:2,spent:2,balance:0,purchased:['classic-bars'],readable:true});
 assert.deepEqual(state,before);
});

test('purchased skin is usable in its role while automatic unlocks still work independently',async()=>{
 const {state,storage,buy}=setup(two);
 await buy('classic-bars');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:storage});
 try{
  assert.equal(campaignSkinSelectable(state,'classic-bars','notes'),true);
  assert.equal(campaignSkinSelectable(state,'classic-bars','hud'),false);
  state.campaignSaves={slots:[{medals:{'one/easy':['holds'],'two/normal':['combo']}}]};
  updateCampaignRewards(state,[{id:'one',official:true},{id:'two',official:true}]);
  assert.equal(campaignSkinSelectable(state,'copper-signal','notes'),true);
  assert.deepEqual(await buy('copper-signal'),{ok:false,reason:'owned'});
  assert.equal(medalWallet(state,storage).balance,2);
  assert.ok(state.campaignRewards.medals.length===4);
 }finally{delete globalThis.localStorage;}
});

test('explicit hard reset starts a new wallet while a failed reset keeps existing purchases',async()=>{
 const {state,storage,buy}=setup(two);
 await buy('classic-bars');
 assert.throws(()=>hardResetCampaign(state,()=>false));
 assert.equal(medalWallet(state,storage).spent,2);
 hardResetCampaign(state,()=>true);
 assert.equal(medalWallet(state,storage).spent,0);
 assert.equal(medalWallet(state,storage).earned,0);
 state.campaignRewards.medals=two;
 assert.deepEqual(await buy('classic-bars'),{ok:true});
});

test('no concurrency support, failed storage, malformed data or unknown bonuses cannot debit',async()=>{
 const {state,storage,buy}=setup(two);
 assert.deepEqual(await buy('constructor'),{ok:false,reason:'unknown'});
 assert.deepEqual(await spendCampaignMedals('classic-bars',{readStore:()=>state,storage,locks:{}}),{ok:false,reason:'unavailable'});
 storage.setItem=()=>{throw new Error('full');};
 assert.deepEqual(await buy('classic-bars'),{ok:false,reason:'unavailable'});
 assert.equal(medalWallet(state,storage).spent,0);
 storage.set(MEDAL_WALLET_KEY,'{broken');
 assert.equal(medalWallet(state,storage).readable,false);
 assert.deepEqual(await buy('classic-bars'),{ok:false,reason:'unavailable'});
});
