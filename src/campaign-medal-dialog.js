import {campaignRewardProgress,campaignSkinSelectable} from './campaign-rewards.js';
import {MEDAL_BONUS_COST,MEDAL_WALLET_KEY,medalWallet,spendCampaignMedals} from './campaign-medal-wallet.js';

export function mountCampaignMedalDialog(host,{store,readStore,trackTitle,onPurchase}){
 const doc=host.ownerDocument,win=doc.defaultView;
 host.removeAttribute('aria-labelledby');
 host.innerHTML='<button type="button" class="primary campaign-rewards-trigger" aria-haspopup="dialog" aria-controls="campaignMedalDialog">Medal Rewards <span aria-hidden="true">→</span></button>';
 const trigger=host.firstElementChild,dialog=doc.createElement('dialog');
 dialog.id='campaignMedalDialog';
 dialog.setAttribute('aria-labelledby','campaignMedalTitle');
 dialog.innerHTML=`
 <header class="campaign-medal-head">
  <div><h2 id="campaignMedalTitle">Medal Rewards</h2><p>Earn medals from Campaign objectives. Spend them to unlock cosmetic bonuses early, or unlock the same rewards for free through Campaign progress.</p></div>
  <button type="button" class="medal-close" aria-label="Close Medal Rewards" autofocus>×</button>
 </header>
 <div class="campaign-medal-content">
  <div class="campaign-medal-wallet">
   <div><small>Earned</small><strong data-medal-earned></strong></div>
   <div><small>Spent</small><strong data-medal-spent></strong></div>
   <div><small>Available</small><strong data-medal-balance></strong></div>
  </div>
  <p class="campaign-medal-scope">Medals count once per track objective across Campaign profiles and difficulties. Purchases stay in this browser.</p>
  <section class="campaign-medal-confirm" hidden aria-labelledby="campaignMedalConfirmTitle">
   <h3 id="campaignMedalConfirmTitle">Confirm purchase</h3><p></p><div><button type="button" data-medal-cancel>Cancel</button><button type="button" class="primary" data-medal-buy></button></div>
  </section>
  <p class="campaign-medal-status-live" role="status" hidden></p>
  <ul class="campaign-medal-list" aria-label="Cosmetic rewards"></ul>
  <details class="campaign-medal-achievements"><summary>Earned medals</summary><ul aria-label="Earned medals by track"></ul></details>
 </div>`;
 doc.body.append(dialog);
 const find=selector=>dialog.querySelector(selector);
 const close=find('.medal-close'),list=find('.campaign-medal-list'),confirm=find('.campaign-medal-confirm');
 const cancel=find('[data-medal-cancel]'),buy=find('[data-medal-buy]'),status=find('[role=status]'),content=find('.campaign-medal-content');
 let pending=null,submitting=false;
 function message(value=''){
  status.hidden=!value;status.textContent=value;
 }
 function render(){
  const wallet=medalWallet(store);
  find('[data-medal-earned]').textContent=wallet.earned;
  find('[data-medal-spent]').textContent=wallet.readable?wallet.spent:'—';
  find('[data-medal-balance]').textContent=wallet.readable?wallet.balance:'—';
  const achievementList=find('.campaign-medal-achievements ul');
  const groups=new Map();
  const names={precision:'Precision',combo:'Combo',holds:'Holds'};
  const achievements=store.campaignRewards?.medals;
  if(Array.isArray(achievements))for(const item of achievements){
   if(!Array.isArray(item)||!Object.hasOwn(names,item[1])||typeof item[0]!=='string'||!item[0])continue;
   if(!groups.has(item[0]))groups.set(item[0],new Set());
   groups.get(item[0]).add(names[item[1]]);
  }
  achievementList.replaceChildren();
  if(!groups.size){const row=doc.createElement('li');row.textContent='No Campaign medals yet.';achievementList.append(row);}
  for(const [id,medals] of groups){
   const row=doc.createElement('li'),labels=doc.createElement('span');
   row.textContent=trackTitle?.(id)||id;labels.textContent=[...medals].join(' · ');
   row.append(labels);achievementList.append(row);
  }
  list.replaceChildren(...campaignRewardProgress(store).map(reward=>{
   const item=doc.createElement('li'),preview=doc.createElement('img'),info=doc.createElement('div'),heading=doc.createElement('h3');
   const kind=doc.createElement('small'),badge=doc.createElement('span'),progress=doc.createElement('progress'),summary=doc.createElement('p'),action=doc.createElement('button');
   const purchased=wallet.purchased.includes(reward.id),owned=campaignSkinSelectable(store,reward.id,reward.role),cost=MEDAL_BONUS_COST[reward.id];
   item.dataset.reward=reward.id;item.dataset.unlocked=String(owned);
   preview.className='reward-preview';preview.src=`assets/skins/${reward.id}/reward-preview.webp`;preview.alt='';preview.width=288;preview.height=140;preview.decoding='async';
   info.className='reward-info';heading.textContent=reward.name;kind.textContent=reward.kind;
   badge.className='reward-state';badge.textContent=purchased?'Purchased':owned?'Earned':'Locked';
   progress.max=reward.target;progress.value=Math.min(reward.count,reward.target);
   progress.setAttribute('aria-label',`${reward.name} automatic unlock progress`);
   summary.className='reward-requirement';
   summary.textContent=owned?'Equip in Options → Skins':reward.objective==='clears'?
    `Free unlock: ${progress.value} / ${reward.target} Starter tracks cleared in one save`:
    `Free unlock: ${progress.value} / ${reward.target} distinct medals in ${reward.scope}`;
   action.type='button';action.dataset.medalReward=reward.id;action.disabled=!wallet.readable||wallet.balance<cost||submitting||!win.navigator.locks?.request;
   action.textContent=wallet.balance<cost?`Costs ${cost} medals`:`Unlock for ${cost} medals`;
   action.setAttribute('aria-label',`Unlock ${reward.name} for ${cost} medals`);
   action.onclick=()=>{
    if(submitting)return;
    pending=reward.id;message();confirm.hidden=false;
    confirm.querySelector('p').textContent=`Spend ${cost} medals to unlock ${reward.name}? Your earned medals remain visible, but these ${cost} medals can’t be spent again.`;
    buy.textContent=`Spend ${cost} medals`;buy.disabled=false;
    confirm.scrollIntoView({block:'nearest'});cancel.focus({preventScroll:true});
   };
   info.append(heading,kind,...(owned?[]:[progress]),summary,...(owned?[]:[action]));
   item.append(preview,info,badge);return item;
  }));
 }
 function cancelPurchase(){
  const id=pending;pending=null;confirm.hidden=true;
  (list.querySelector(`[data-medal-reward="${id}"]:not(:disabled)`)??close).focus({preventScroll:true});
 }
 cancel.onclick=()=>{if(!submitting)cancelPurchase();};
 buy.onclick=async()=>{
  if(submitting||!pending)return;
  submitting=true;buy.disabled=cancel.disabled=true;
  const id=pending,result=await spendCampaignMedals(id,{readStore});
  submitting=false;buy.disabled=cancel.disabled=false;
  if(result.ok)onPurchase?.();
  if(!dialog.open)return;
  render();cancelPurchase();
  message(result.ok?'Cosmetic unlocked. Equip it in Options → Skins.':({
   owned:'This cosmetic is already unlocked. No medals were spent.',
   balance:'Not enough medals are available. No medals were spent.',
   unavailable:'The medal wallet could not be saved in this browser. No medals were spent.'
  })[result.reason]??'This reward could not be purchased.');
 };
 trigger.onclick=()=>{
  message();render();if(!dialog.open)dialog.showModal();
  content.scrollTop=0;close.focus({preventScroll:true});
  if(!win.navigator.locks?.request||!medalWallet(store).readable)message('Medal purchases are unavailable in this browser. You can still unlock rewards by playing Campaign.');
 };
 close.onclick=()=>dialog.close();
 dialog.addEventListener('keydown',event=>event.stopPropagation());
 dialog.addEventListener('cancel',event=>{
  if(pending&&!submitting){event.preventDefault();cancelPurchase();}
 });
 dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
 dialog.addEventListener('close',()=>{pending=null;confirm.hidden=true;if(!host.hidden)trigger.focus({preventScroll:true});});
 win.addEventListener('storage',event=>{if(event.key===MEDAL_WALLET_KEY&&dialog.open&&!pending)render();});
 return {close:()=>{if(dialog.open)dialog.close();}};
}
