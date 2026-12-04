import {MAX_CAMPAIGN_BACKUP_BYTES} from './campaign-backup.js';
import {MAX_NICKNAME_LENGTH,playerName} from './player-profile.js';

export function mountCampaignProfilePage(before,{read,load,create,rename,remove,back,exportBackup,importBackup,resetCampaign}){
 const page=document.createElement('section');
 page.id='campaignProfilesView';page.className='campaign-profiles';page.hidden=true;
 page.setAttribute('aria-labelledby','campaignProfileTitle');
 page.innerHTML=`
  <header class="campaign-profile-hero">
   <div class="page-banner" data-page-banner="campaign-profiles">
    <div class="page-banner-art"><h1 id="campaignProfileTitle" tabindex="-1">Campaign profiles</h1><img data-page-banner-image src="assets/wuffbeat/page-banners/campaign-profiles.webp" alt="" width="1440" height="480" loading="lazy"></div>
   </div>
   <div class="page-banner-context"><div><span class="eyebrow">PULSEFOUR · CAMPAIGN</span>
    <p>Pick up where you left off or start a new campaign. Progress and medals are saved in this browser.</p>
   </div><button id="leaveCampaignProfiles" class="secondary" type="button"></button></div>
  </header>
  <div class="campaign-profile-grid">
   <section class="campaign-profile-panel" aria-labelledby="campaignSaveListTitle">
    <div class="campaign-profile-panel-heading"><h2 id="campaignSaveListTitle">Saved profiles</h2><span id="campaignSaveCount"></span></div>
    <ul id="campaignSaveList" class="campaign-profile-list"></ul>
    <p id="campaignEmptyProfiles" class="campaign-profile-empty" hidden>No profiles yet. Create one to play the first stage.</p>
    <p id="campaignProfileStatus" role="status"></p>
   </section>
   <div class="campaign-profile-side">
    <section class="campaign-profile-panel campaign-profile-edit" aria-labelledby="campaignProfileActionTitle">
     <div id="campaignProfileAction"></div>
    </section>
    <section class="campaign-profile-panel campaign-backup-panel" aria-labelledby="campaignBackupTitle">
     <h2 id="campaignBackupTitle">Campaign backup</h2>
     <p>Your progress saves automatically in this browser. Download a JSON backup to recover it or move it to another browser.</p>
     <p class="campaign-backup-scope">Includes profiles, stage clears, medals, best scores and automatically unlocked rewards. Medal purchases stay in this browser. Excludes music, run history, replays and Free Play. Import adds copies and skips identical profiles.</p>
     <div class="campaign-profile-actions">
      <button type="button" class="secondary" id="campaignBackupExport">Export backup</button>
      <button type="button" class="secondary" id="campaignBackupImport">Import backup</button>
      <input id="campaignBackupFile" type="file" accept=".json,application/json" hidden>
     </div>
     <p id="campaignBackupStatus" role="status"></p>
     <div class="campaign-hard-reset">
      <button type="button" class="secondary campaign-profile-danger" id="openCampaignHardReset" aria-expanded="false" aria-controls="campaignResetConfirm">Reset all Campaign progress</button>
      <section id="campaignResetConfirm" aria-labelledby="campaignResetTitle" hidden>
       <h3 id="campaignResetTitle">Reset every Campaign profile?</h3>
       <p>Clears, medals, Campaign best scores and Campaign skins earned or bought with medals will be removed from this browser. Profile names and selected profile stay. Songs, settings, Free Play history and recordings are not reset.</p>
       <p>This cannot be undone. Export a backup first if you might want your progress back.</p>
       <div class="campaign-profile-actions">
        <button id="cancelCampaignHardReset" type="button" class="secondary">Cancel</button>
        <button id="confirmCampaignHardReset" type="button" class="secondary campaign-profile-danger">Reset all progress</button>
       </div>
       <p id="campaignResetStatus" role="status"></p>
      </section>
     </div>
    </section>
   </div>
  </div>`;
 before.before(page);
 const el=id=>page.querySelector('#'+id);
 el('leaveCampaignProfiles').onclick=back;
 const list=el('campaignSaveList'),action=el('campaignProfileAction');
 let mode='default',returnFocus=null,rows,importing=false;
 const backupInput=el('campaignBackupFile');
 const backupStatus=text=>{el('campaignBackupStatus').textContent=text;};
 const resetTrigger=el('openCampaignHardReset'),resetConfirm=el('campaignResetConfirm');
 const resetStatus=text=>{el('campaignResetStatus').textContent=text;};
 function updateBackupControls(){
  const data=read();
  el('campaignBackupExport').disabled=!data.canExportBackup||importing;
  el('campaignBackupImport').disabled=mode!=='default'||importing;
  resetTrigger.disabled=!data.canResetCampaign||importing||mode!=='default'&&mode!=='hard-reset';
 }
 function showReset(open){
  resetConfirm.hidden=!open;
  resetTrigger.setAttribute('aria-expanded',String(open));
  resetStatus('');
 }
 function cancelReset(){
  mode='default';showReset(false);updateBackupControls();resetTrigger.focus({preventScroll:true});
 }
 resetTrigger.onclick=()=>{
  if(mode==='hard-reset'){cancelReset();return;}
  if(mode!=='default'||importing||resetTrigger.disabled)return;
  mode='hard-reset';showReset(true);backupStatus('');status();updateBackupControls();
  el('cancelCampaignHardReset').focus();
 };
 el('cancelCampaignHardReset').onclick=cancelReset;
 el('confirmCampaignHardReset').onclick=()=>{
  if(mode!=='hard-reset'||importing||page.hidden)return;
  try{
   resetCampaign();
   render('Campaign progress and reward skins reset. Your profiles are still here.');
   (rows.values().next().value?.load??el('newCampaignSave')).focus({preventScroll:true});
  }catch(error){resetStatus(error.message||'Campaign progress was not changed.');}
 };
 el('campaignBackupExport').onclick=()=>{
  try{exportBackup();backupStatus('Backup download started. Keep the file somewhere safe.');}
  catch(error){backupStatus(error.message);}
 };
 el('campaignBackupImport').onclick=()=>{
  backupStatus('');backupInput.click();
 };
 backupInput.onchange=async()=>{
  const file=backupInput.files?.[0];backupInput.value='';
  if(!file||importing||page.hidden||mode!=='default')return;
  if(file.size>MAX_CAMPAIGN_BACKUP_BYTES){backupStatus('This backup is larger than 2 MB. No changes were made.');return;}
  importing=true;updateBackupControls();backupStatus('Reading backup…');
  try{
   const text=await file.text();
   if(page.hidden||mode!=='default'){backupStatus('Import canceled. No changes were made.');return;}
   const result=importBackup(text);
   render();
   const details=[
    result.added?`Imported ${result.added} profile${result.added===1?'':'s'}.`:'',
    result.skipped?`Skipped ${result.skipped} already present.`:'',
    result.rewardsChanged?'Merged campaign rewards.':''
   ].filter(Boolean).join(' ');
   backupStatus(result.changed?`${details} Existing profiles were not replaced.`:`${details} No changes were made.`.trim());
  }catch(error){backupStatus(error.message);}
  finally{importing=false;updateBackupControls();if(!page.hidden)el('campaignBackupImport').focus({preventScroll:true});}
 };
 const stagesCleared=(slot,{total,count})=>`${count?.(slot)??slot.cleared.length} / ${total} stages cleared`;
 const summarize=(slot,data)=>`${playerName(slot.nickname)} · ${stagesCleared(slot,data)}`;
 function button(label,handler,kind='secondary'){
  const control=document.createElement('button');
  control.type='button';control.className=kind;control.textContent=label;control.onclick=handler;
  return control;
 }
 function status(text=''){el('campaignProfileStatus').textContent=text;}
 function clearAction({focus=true}={}){
  const origin=returnFocus;
  render();
  if(focus){
   const element=origin?.id?rows.get(origin.id)?.[origin.kind]:el('newCampaignSave');
   (element??el('campaignProfileTitle')).focus({preventScroll:true});
  }
 }
 function edit(kind,slot){
  showReset(false);mode=kind;updateBackupControls();
  returnFocus=slot?{id:slot.id,kind}:null;status();
  if(kind==='remove'){
   action.innerHTML=`<h2 id="campaignProfileActionTitle">Delete this profile?</h2>
    <strong id="campaignDeleteSummary"></strong>
    <p>This permanently removes this profile’s progress, medals and campaign best scores. Other profiles, run history and Free Play stay unchanged.</p>
    <div class="campaign-profile-actions">
     <button id="cancelCampaignDeletion" type="button" class="secondary">Keep profile</button>
     <button id="confirmCampaignDeletion" class="secondary campaign-profile-danger" type="button">Delete profile</button>
    </div><p id="campaignDeleteStatus" role="status"></p>`;
   el('campaignDeleteSummary').textContent=summarize(slot,read());
   el('cancelCampaignDeletion').onclick=()=>clearAction();
   el('confirmCampaignDeletion').onclick=()=>{
    try{
     remove(slot.id);render(`Deleted ${playerName(slot.nickname)}.`);
     (el('newCampaignSave')??el('campaignProfileTitle')).focus({preventScroll:true});
    }catch(error){el('campaignDeleteStatus').textContent=error.message;}
   };
   el('cancelCampaignDeletion').focus();
   return;
  }
  const editing=kind==='rename';
  action.innerHTML=`<h2 id="campaignProfileActionTitle">${editing?'Rename profile':'New profile'}</h2>
   <p>${editing?'Only the name changes. Your campaign progress stays the same.':'Start at the first stage with your own independent campaign progress.'}</p>
   <form id="campaignNameForm">
    <label for="campaignNickname">Campaign nickname</label>
    <input id="campaignNickname" type="text" maxlength="${MAX_NICKNAME_LENGTH}" autocomplete="off" spellcheck="false" placeholder="Player">
    <div class="campaign-profile-actions">
     <button type="submit" class="primary" id="confirmCampaignNickname">${editing?'Save name':'Start campaign'}</button>
     <button type="button" class="secondary" id="backCampaignSaves">Cancel</button>
    </div><p id="campaignNameStatus" role="status"></p>
   </form>`;
  const input=el('campaignNickname');input.value=slot?.nickname??read().nickname;
  el('backCampaignSaves').onclick=()=>clearAction();
  el('campaignNameForm').onsubmit=e=>{
   e.preventDefault();
   try{
    if(editing){
     rename(slot.id,input.value);
     render('Profile name saved.');
     (rows.get(slot.id)?.load??el('campaignProfileTitle')).focus({preventScroll:true});
    }else create(input.value);
   }catch(error){el('campaignNameStatus').textContent=error.message;}
  };
  input.focus();
 }
 function render(text=''){
  mode='default';showReset(false);returnFocus=null;rows=new Map();
  const data=read(),{slots,activeId,limit,backLabel}=data;
  el('leaveCampaignProfiles').textContent=backLabel;
  el('campaignSaveCount').textContent=`${slots.length} / ${limit} used`;
  el('campaignEmptyProfiles').hidden=slots.length>0;
  list.replaceChildren();
  for(const slot of slots){
   const item=document.createElement('li'),identity=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('span'),controls=document.createElement('div');
   item.className='campaign-profile-row';identity.className='campaign-profile-identity';meta.className='campaign-profile-meta';controls.className='campaign-profile-actions';
   name.textContent=playerName(slot.nickname);
   meta.textContent=stagesCleared(slot,data);
   identity.append(name,meta);
   if(slot.id===activeId){
    const tag=document.createElement('span');tag.className='campaign-profile-tag';tag.textContent='Last used';identity.append(tag);
   }
   const loadButton=button('Load',()=>load(slot.id),'primary'),renameButton=button('Rename',()=>edit('rename',slot)),deleteButton=button('Delete',()=>edit('remove',slot));
   for(const [control,key] of [[loadButton,'load'],[renameButton,'rename'],[deleteButton,'delete']]){
    const label=control.textContent,art=document.createElement('span'),copy=document.createElement('span');
    art.dataset.wordmark=key;copy.className='word-copy';copy.textContent=label;
    art.append(copy);control.replaceChildren(art);
   }
   loadButton.setAttribute('aria-label','Load save: '+name.textContent);
   renameButton.setAttribute('aria-label','Rename: '+name.textContent);
   deleteButton.setAttribute('aria-label','Delete save: '+name.textContent);
   controls.append(loadButton,renameButton,deleteButton);item.append(identity,controls);list.append(item);
   rows.set(slot.id,{load:loadButton,rename:renameButton,remove:deleteButton,meta});
  }
  action.innerHTML=`<h2 id="campaignProfileActionTitle">Start a new campaign</h2>
   <p>Create a separate profile with its own progress, medals and best scores.</p>
   <button type="button" class="primary" id="newCampaignSave"><span data-wordmark="new-profile"><span class="word-copy">New profile</span></span> <span aria-hidden="true">→</span></button>
   <p id="campaignSaveLimit" hidden>All profile slots are in use. Delete one to free a slot.</p>`;
  el('newCampaignSave').disabled=slots.length>=limit;
  el('campaignSaveLimit').hidden=slots.length<limit;
  el('newCampaignSave').onclick=()=>edit('new',null);
  status(text);updateBackupControls();
 }
 return {
  page,
  show(focus){page.hidden=false;backupStatus('');render();if(focus)el('campaignProfileTitle').focus({preventScroll:true});},
  hide(){page.hidden=true;mode='default';showReset(false);returnFocus=null;},
  refreshCounts(){
   if(page.hidden||!rows)return;
   const data=read();
   for(const slot of data.slots){
    const row=rows.get(slot.id);
    if(row)row.meta.textContent=stagesCleared(slot,data);
    if(mode==='remove'&&returnFocus?.id===slot.id)el('campaignDeleteSummary').textContent=summarize(slot,data);
   }
  },
  escape(){if(mode==='default')return false;if(mode==='hard-reset')cancelReset();else clearAction();return true;}
 };
}
