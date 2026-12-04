const markup=`
 <div class="party-indicator">
  <div class="party-indicator-status" role="status" aria-live="polite">
   <span class="party-indicator-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="2.7"/><path d="M3.5 18v-1a4 4 0 0 1 4-4h3a4 4 0 0 1 4 4v1M15.5 5.4A2.7 2.7 0 0 1 15.5 11M17 13.1a4 4 0 0 1 3.5 3.9v1"/></svg></span>
   <div class="party-indicator-copy"><strong data-party-name>Party</strong><span data-party-detail></span></div>
  </div>
  <div class="party-indicator-actions">
   <button type="button" class="party-indicator-campaign" data-party-campaign>Campaign Co-op</button>
   <button type="button" data-party-open aria-label="Open party room">Room</button>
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
 host.classList.add('party-indicator-host');host.innerHTML=markup;
 const item=name=>host.querySelector('[data-party-'+name+']');
 const peer=item('name'),detail=item('detail'),open=item('open'),leave=item('leave'),campaign=item('campaign');
 const body=host.ownerDocument.body;
 open.addEventListener('click',onOpen);
 leave.addEventListener('click',onLeave);
 campaign.addEventListener('click',onCampaign);
 function replaceText(node,text){if(node.textContent!==text)node.textContent=text;}
 function update(info){
  const connected=Boolean(info);
  host.hidden=!connected;
  body?.toggleAttribute('data-party-connected',connected);
  if(!connected)return;
  const name=safeLabel(info.name,'Party connected');
  const offer=safeLabel(info.offeredTitle),coop=info.kind==='coop';
  const description=offer?(coop?'Co-op stage: ':'Song offered: ')+offer:statusText(info.role==='host'?'guest':info.role==='guest'?'host':info.role,safeLabel(info.platform));
  replaceText(peer,name);peer.title=name;replaceText(detail,description);detail.title=description;
  open.disabled=Boolean(info.busy&&!offer);campaign.disabled=Boolean(info.busy);
  replaceText(open,offer?'View song':'Room');
 }
 update(null);
 return {update};
}
