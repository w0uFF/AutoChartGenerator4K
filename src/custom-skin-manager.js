import {isLocalSkinId} from './mania-skin.js';

export const customSkinManagerMarkup=`
 <section class="skin-tools custom-skin-tools" aria-labelledby="customSkinsHeading">
  <h4 id="customSkinsHeading">Custom skins</h4>
  <p>Manage skins you imported or remixed in this browser.</p>
  <button type="button" class="secondary" id="manageCustomSkins" aria-haspopup="dialog">Manage custom skins</button>
 </section>
 <dialog id="customSkinManager" class="custom-skin-manager" aria-labelledby="customSkinTitle" aria-describedby="customSkinSubtitle">
  <div class="custom-skin-heading"><h3 id="customSkinTitle">Manage custom skins</h3><button type="button" class="secondary" id="closeCustomSkinManager" aria-label="Close custom skins">×</button></div>
  <p id="customSkinSubtitle">Only your imported skins are shown. Base and Campaign skins cannot be removed.</p>
  <fieldset id="customSkinPicking"><legend>Choose skins to remove</legend>
   <label id="customSkinSelectAllRow"><input type="checkbox" id="customSkinSelectAll"> Select all</label>
   <div id="customSkinRows"></div>
  </fieldset>
  <section id="customSkinConfirm" aria-labelledby="customSkinConfirmHeading" hidden>
   <h4 id="customSkinConfirmHeading"></h4>
   <ul id="customSkinConfirmNames"></ul>
   <p>This removes the local skin files. Replays and scores are kept. Removed notes and HUD skins fall back to Arrow Neon.</p>
  </section>
  <p id="customSkinManagerStatus" role="status"></p>
  <div class="custom-skin-actions">
   <button type="button" class="secondary" id="customSkinCancel">Cancel</button>
   <button type="button" class="primary" id="customSkinReview">Review removal</button>
   <button type="button" class="primary custom-skin-destructive" id="customSkinCommit" hidden>Remove selected skins</button>
  </div>
 </dialog>`;

export function removableSkinRows(items){
 return Array.from(new Map((Array.isArray(items)?items:[]).filter(row=>row?.local===true&&isLocalSkinId(row.id))
  .map(row=>[row.id,{id:row.id,name:typeof row.name==='string'&&row.name.trim()?row.name.slice(0,120):'Custom skin'}])).values());
}
export function fallbackRemovedSkinSettings(settings,ids){
 const removed=new Set(ids);let changed=false;
 for(const [field,fallback] of [['skinId','arrow-neon'],['hudId','arrow-neon'],['gameplayBackgroundSkin','default']]){
  if(removed.has(settings[field])){settings[field]=fallback;changed=true;}
 }
 return changed;
}

export function mountCustomSkinManager({el,onRemove}){
 const dialog=el('customSkinManager'),launch=el('manageCustomSkins'),parent=dialog.closest('.settings-shell');
 const scroll=parent?.querySelector('#settingsScroll'),settings=parent?.closest('dialog');
 const picking=el('customSkinPicking'),rows=el('customSkinRows'),confirm=el('customSkinConfirm'),names=el('customSkinConfirmNames');
 const all=el('customSkinSelectAll'),allRow=el('customSkinSelectAllRow'),review=el('customSkinReview'),
  commit=el('customSkinCommit'),cancel=el('customSkinCancel'),dismiss=el('closeCustomSkinManager'),status=el('customSkinManagerStatus');
 let items=[],selection=new Set(),reviewed=[],busy=false,position=0;
 const say=text=>{status.textContent=text;};
 function state(){
  const count=selection.size;
  all.checked=count>0&&count===items.length;all.indeterminate=count>0&&count<items.length;
  review.disabled=!count||busy;review.textContent=count?`Review removal (${count})`:'Review removal';
  cancel.disabled=dismiss.disabled=commit.disabled=busy;
 }
 function render(){
  const doc=rows.ownerDocument;
  allRow.hidden=!items.length;
  const nodes=items.map(({id,name})=>{
   const label=doc.createElement('label'),check=doc.createElement('input'),text=doc.createElement('span');
   check.type='checkbox';check.checked=selection.has(id);text.textContent=name;
   check.onchange=()=>{if(check.checked)selection.add(id);else selection.delete(id);state();};
   label.append(check,text);return label;
  });
  if(!nodes.length){const empty=doc.createElement('p');empty.textContent='No custom skins have been imported.';nodes.push(empty);}
  rows.replaceChildren(...nodes);state();
 }
 function step(reviewing){
  picking.hidden=review.hidden=reviewing;
  confirm.hidden=commit.hidden=!reviewing;
  cancel.textContent=reviewing?'Back':'Cancel';
  if(reviewing){
   const doc=names.ownerDocument;
   names.replaceChildren(...reviewed.map(({name})=>{const li=doc.createElement('li');li.textContent=name;return li;}));
   const label=reviewed.length===1?'1 custom skin':reviewed.length+' custom skins';
   el('customSkinConfirmHeading').textContent='Remove '+label+'?';commit.textContent='Remove '+label;
  }
 }
 function back(){
  if(!dialog.open)return false;
  if(!busy){
   if(!confirm.hidden){step(false);review.focus({preventScroll:true});}
   else dialog.close();
  }
  return true;
 }
 function open(){
  if(dialog.open)return;
  position=scroll?.scrollTop??0;selection=new Set();reviewed=[];say('');
  step(false);render();dialog.showModal();dismiss.focus({preventScroll:true});
 }
 launch.onclick=open;dismiss.onclick=()=>{if(!busy)dialog.close();};cancel.onclick=back;
 all.onchange=()=>{selection=new Set(all.checked?items.map(item=>item.id):[]);render();};
 review.onclick=()=>{
  reviewed=items.filter(item=>selection.has(item.id));
  if(reviewed.length){say('');step(true);cancel.focus({preventScroll:true});}
 };
 commit.onclick=async()=>{
  if(busy||!reviewed.length)return;
  busy=true;state();say('Removing local skin files…');
  try{await onRemove(reviewed.map(item=>item.id));if(dialog.open)dialog.close();}
  catch(error){say(error.message||'Could not remove the selected skins.');}
  finally{busy=false;state();}
 };
 dialog.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();back();}
 });
 dialog.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation();back();});
 dialog.addEventListener('close',event=>{
  event.stopPropagation();
  if(scroll)scroll.scrollTop=position;
  if(launch.isConnected&&settings?.open)launch.focus({preventScroll:true});
 });
 settings?.addEventListener('close',()=>{if(dialog.open)dialog.close();},{once:true});
 return {populate(local){items=removableSkinRows(local);selection=new Set([...selection].filter(id=>items.some(item=>item.id===id)));render();},back};
}
