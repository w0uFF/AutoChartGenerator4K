const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="2.7"/><path d="M3.5 18v-1a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v1M15.5 5.4A2.7 2.7 0 0 1 15.5 11M17 13.1a4 4 0 0 1 3.5 3.9v1"/></svg>';
let panelSerial=0;
const markup=id=>`
 <button class="party-indicator-toggle" type="button" aria-expanded="false" aria-controls="${id}" data-party-toggle>
  ${icon}<span class="party-indicator-toggle-label">Party</span><strong data-party-trigger-name></strong><span class="party-indicator-offer-dot" aria-hidden="true"></span><span class="party-indicator-chevron" aria-hidden="true"></span>
 </button>
 <div id="${id}" class="party-indicator" role="group" aria-label="Party" hidden>
  <div class="party-indicator-status" role="status" aria-live="polite">
   <span class="party-indicator-icon" aria-hidden="true">${icon}</span>
   <div class="party-indicator-copy"><strong data-party-name>Party</strong><span data-party-detail></span></div>
  </div>
  <div class="party-indicator-actions">
   <button type="button" data-party-open aria-label="Open party room">Room</button>
   <button type="button" class="party-indicator-campaign" data-party-campaign>Campaign Co-op</button>
   <button type="button" data-party-leave>Leave party</button>
  </div>
 </div>`;
const statusText=(role,platform)=>{
 const title=role==='host'?'Host':role==='guest'?'Guest':'Connected';
 return platform?`${title} · ${platform}`:title;
};
function safeLabel(value,fallback=''){
 return typeof value==='string'?value.trim().slice(0,100)||fallback:fallback;
}
export function mountPartyIndicator(host,{onOpen=()=>{},onLeave=()=>{},onCampaign=()=>{}}={}){
 if(!host)throw new TypeError('Party indicator host is missing.');
 host.classList.add('party-indicator-host');host.innerHTML=markup('partyIndicatorPanel-'+(++panelSerial));
 const item=name=>host.querySelector('[data-party-'+name+']');
 const peer=item('name'),detail=item('detail'),open=item('open'),leave=item('leave'),campaign=item('campaign'),trigger=item('toggle'),triggerName=item('trigger-name');
 const doc=host.ownerDocument,body=doc.body,panel=host.querySelector('.party-indicator');
 function outside(event){
  if(!host.contains(event.target))setOpen(false);
 }
 function escape(event){
  if(event.key!=='Escape'||event.defaultPrevented||event.isComposing)return;
  if(!trigger.getClientRects().length){setOpen(false);return;}
  event.preventDefault();event.stopPropagation();
  if(!event.repeat)setOpen(false,{restoreFocus:true});
 }
 function setOpen(next,{restoreFocus=false}={}){
  const show=next&&!host.hidden;
  if(panel.hidden===!show)return;
  panel.hidden=!show;
  trigger.setAttribute('aria-expanded',String(show));
  if(show){
   doc.addEventListener('pointerdown',outside,true);
   doc.addEventListener('keydown',escape,true);
  }else{
   doc.removeEventListener('pointerdown',outside,true);
   doc.removeEventListener('keydown',escape,true);
   if(restoreFocus&&!host.hidden)trigger.focus({preventScroll:true});
  }
 }
 trigger.addEventListener('click',()=>setOpen(panel.hidden));
 trigger.addEventListener('keydown',event=>{
  if(event.key!=='ArrowDown')return;
  event.preventDefault();
  setOpen(true);panel.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
 });
 host.addEventListener('focusout',event=>{
  if(event.relatedTarget&&!host.contains(event.relatedTarget))setOpen(false);
 });
 for(const [button,action] of [[open,onOpen],[leave,onLeave],[campaign,onCampaign]]){
  button.addEventListener('click',event=>{setOpen(false,{restoreFocus:true});action(event);});
 }
 function replaceText(node,text){if(node.textContent!==text)node.textContent=text;}
 function update(info){
  const connected=Boolean(info);
  host.hidden=!connected;
  body?.toggleAttribute('data-party-connected',connected);
  if(!connected){setOpen(false);return;}
  const name=safeLabel(info.name,'Party connected');
  const offer=safeLabel(info.offeredTitle),coop=info.kind==='coop';
  const description=offer?(coop?'Co-op stage: ':'Song offered: ')+offer:statusText(info.role==='host'?'guest':info.role==='guest'?'host':info.role,safeLabel(info.platform));
  replaceText(peer,name);peer.title=name;replaceText(detail,description);detail.title=description;
  replaceText(triggerName,name);trigger.title=name;trigger.toggleAttribute('data-offer',Boolean(offer));
  trigger.setAttribute('aria-label',`Party · ${name}${offer?' · '+description:''}`);
  open.disabled=Boolean(info.busy&&!offer);campaign.disabled=Boolean(info.busy);
  replaceText(open,offer?'View song':'Room');open.setAttribute('aria-label',offer?'View song':'Open party room');
 }
 update(null);
 return {update};
}
