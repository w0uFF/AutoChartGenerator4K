import {APPEARANCE_PRESETS,DEFAULT_APPEARANCE_PRESET,appearancePreset,matchAppearancePreset} from './appearance-presets.js';
import {HIGHWAY_SKINS,normalizeHighwaySkin,preloadHighwayArt} from './highway-skin.js';
import {paintHighwayPreview} from './highway-preview.js';
import {refreshSelectMenus} from './select-menu.js';
import {listSkins,loadSkin,drawPreview,skinSpriteURL} from './skins.js';
import {listManiaSkins,importManiaSkin,removeManiaSkins} from './mania-skin.js';
import {exportManiaSkin,MANIA_EXPORT_TARGETS} from './mania-skin-export.js';
import {exportWuffBeatSkin} from './wuffbeat-skin.js';
import {CAMPAIGN_REWARDS} from './campaign-rewards.js';
import {customSkinManagerMarkup,mountCustomSkinManager} from './custom-skin-manager.js';
import {gameplayBackgroundMarkup,mountGameplayBackgroundPanel} from './gameplay-background-panel.js';

const rewardIds=new Set(CAMPAIGN_REWARDS.map(reward=>reward.id));
export const skinPanelMarkup=`
 <div class="skin-studio">
  <div class="skin-studio-preset">
   <div><label for="appearancePreset">Appearance preset</label><p>Start with a matched set, then mix any part below.</p></div>
   <select id="appearancePreset"><option value="">Custom mix</option>${APPEARANCE_PRESETS.map(p=>`<option value="${p.id}">${p.label}</option>`).join('')}</select>
  </div>
  <div class="skin-config-grid" role="group" aria-label="Skin configuration">
   <div class="skin-config-column">
    <section class="skin-config-card" aria-labelledby="notesSkinLabel">
     <header><label id="notesSkinLabel" for="skinSelect">Notes &amp; receptors</label><select id="skinSelect"><option>Loading…</option></select></header>
     <div id="skinPreview" class="skin-preview" aria-label="Note skin preview"></div>
    </section>
    <section class="skin-config-card" aria-labelledby="hudSkinLabel">
     <header><label id="hudSkinLabel" for="hudSelect">HUD &amp; judgments</label><select id="hudSelect"><option>Loading…</option></select></header>
     <div id="hudPreview" class="hud-preview" aria-label="HUD preview"></div>
    </section>
    <p id="skinNotice" role="status"></p>
   </div>
   <div class="skin-config-column">
    <section class="skin-config-card" aria-labelledby="highwaySkinLabel">
     <header><label id="highwaySkinLabel" for="highwaySkin">Highway skin</label><select id="highwaySkin">${Object.entries(HIGHWAY_SKINS).map(([id,item])=>`<option value="${id}">${item.label}</option>`).join('')}</select></header>
     <div class="skin-preview skin-highway-sample"><canvas id="highwayPreview" width="320" height="144" role="img" aria-label="Highway preview"></canvas></div>
     <p id="highwayHint"></p>
    </section>
    ${gameplayBackgroundMarkup}
   </div>
  </div>
 </div>
 <p class="skin-files-heading">Skin files</p>
 <details class="skin-tools" open><summary>Import a skin</summary>
   <p>Import a WuffBeat .wbskin, an osu!mania 4K .osk/.zip, or an extracted osu! skin folder. Files stay in this browser.</p>
   <label>Skin package <input type="file" id="skinArchive" accept=".wbskin,.osk,.zip" aria-label="Skin package"></label>
   <label>Extracted osu! skin folder <input type="file" id="skinFolder" webkitdirectory multiple aria-label="Extracted osu! skin folder"></label>
 </details>
 ${customSkinManagerMarkup}
 <section class="skin-tools skin-sharing" aria-labelledby="shareSkinHeading">
   <h4 id="shareSkinHeading">Share a skin</h4>
   <label for="existingSkin">Existing skin</label><select id="existingSkin"><option>Loading…</option></select>
   <label for="maniaExportTarget">osu!mania export client</label>
   <select id="maniaExportTarget">${Object.entries(MANIA_EXPORT_TARGETS).map(([id,{label}])=>`<option value="${id}">${label}</option>`).join('')}</select>
   <div class="skin-share-actions">
    <button class="secondary" id="exportWuffBeatSkin" type="button">Export WuffBeat (.wbskin)</button>
    <button class="secondary" id="exportOsuManiaSkin" type="button">Export osu!mania (.osk)</button>
   </div>
   <p>WuffBeat packages preserve this skin’s 4K sprites, including holds, supported HUD art and optional custom gameplay backgrounds. osu!mania export supports static 4K sprites, not layouts or animations. Campaign reward skins aren’t shareable here.</p>
 </section>
 <p id="skinActionStatus" role="status"></p>`;

export function mountSkinPanel({el,saveButton,notes,hud,highwaySkin,gameplayBackground,skinAllowed=()=>true,onRemoved=()=>{}}){
 const selectors={notes:el('skinSelect'),hud:el('hudSelect')};
 const sharing=el('existingSkin'),maniaTarget=el('maniaExportTarget');
 const status=el('skinActionStatus'), notice=el('skinNotice'), sprites=el('skinPreview'), feedback=el('hudPreview');
 let choices={notes,hud}, models={}, token=0, busy=false;
 const highway=el('highwaySkin'),highwayPreview=el('highwayPreview'),presetChoice=el('appearancePreset');
 let choicesReady=false;
 function syncPreset(){
  presetChoice.value=matchAppearancePreset({notes:selectors.notes.value,hud:selectors.hud.value,highway:highway.value,background:el('gameplayBackgroundSkin').value});
  refreshSelectMenus(presetChoice);
 }
 function updateHighway(){
  const id=normalizeHighwaySkin(highway.value);
  paintHighwayPreview(highwayPreview,id,models.notes);
  if(HIGHWAY_SKINS[id].art)void preloadHighwayArt(id,highwayPreview.ownerDocument).then(()=>{
   if(highwayPreview.isConnected&&normalizeHighwaySkin(highway.value)===id)
    paintHighwayPreview(highwayPreview,id,models.notes);
  });
  el('highwayHint').textContent=HIGHWAY_SKINS[id].hint;syncPreset();
 }
 highway.value=normalizeHighwaySkin(highwaySkin);
 highway.onchange=updateHighway;updateHighway();
 let shareable=[],backgroundBusy=false;
 const background=mountGameplayBackgroundPanel({el,initial:gameplayBackground,loadSkin,onChange:syncPreset,onBusy(value){backgroundBusy=value;enable();}});
 const connected=()=>selectors.hud.isConnected;
 const manager=mountCustomSkinManager({el,onRemove:async ids=>{
  if(busy||backgroundBusy)throw Error('Wait for the current skin operation to finish.');
  busy=true;enable();
  try{
   const removed=await removeManiaSkins(ids);
   if(removed.length)onRemoved(removed);
   if(!connected())return;
   const deleted=new Set(removed);
   await refresh({notes:deleted.has(choices.notes)?'arrow-neon':choices.notes,hud:deleted.has(choices.hud)?'arrow-neon':choices.hud});
   status.textContent=removed.length===1?'Removed 1 custom skin.':removed.length?`Removed ${removed.length} custom skins.`:'No matching custom skins remain in this browser.';
  }finally{busy=false;if(connected())enable();}
 }});
 function enable(){
  const ring=Object.values(models).length<2||busy||backgroundBusy;
  saveButton.disabled=ring;
  for(const id of ['skinArchive','skinFolder'])el(id).disabled=busy;
  presetChoice.disabled=!choicesReady||busy;refreshSelectMenus(presetChoice);
  el('manageCustomSkins').disabled=busy||backgroundBusy;
  sharing.disabled=maniaTarget.disabled=busy||!shareable.length;
  for(const id of ['exportWuffBeatSkin','exportOsuManiaSkin'])el(id).disabled=busy||!shareable.some(skin=>skin.id===sharing.value);
 }
 async function previews(){
  const nonce=++token;
  models={};updateHighway();enable();
  notice.textContent='Loading skin previews…';
  let failed=false;
  try{
   const use=async id=>await loadSkin(id).catch(async ()=>{failed=true;return loadSkin('arrow-neon');});
   const [noteSkin,hudSkin]=await Promise.all([use(selectors.notes.value),use(selectors.hud.value)]);
   if(!connected()||nonce!==token)return;
   models={notes:noteSkin,hud:hudSkin};
   choices={notes:noteSkin.id,hud:hudSkin.id};
   selectors.notes.value=choices.notes;selectors.hud.value=choices.hud;refreshSelectMenus(el('skinSelect').closest('dialog'));
   drawPreview(sprites,noteSkin);updateHighway();
   feedback.replaceChildren();
   if(hudSkin.native){
    const sample=document.createElement('span');sample.textContent='PERFECT · 0000000';feedback.append(sample);
   }else{
    for(const [alt,id] of [['Perfect',hudSkin.judgments.Perfect],['Score',hudSkin.hud.score]]){
     const sample=new Image();sample.alt=alt;sample.src=skinSpriteURL(hudSkin,id);feedback.append(sample);
    }
   }
   notice.textContent=failed?'A skin could not be loaded. Arrow Neon is selected.':
    'Notes and HUD can be combined independently.';
  }catch(e){if(connected()&&nonce===token)notice.textContent=e.message;}
  finally{if(connected()&&nonce===token)enable();}
 }
 async function refresh(next=choices,shareId=sharing.value){
  const [base,local]=await Promise.all([listSkins(),listManiaSkins().catch(()=>[])]);
  if(!connected())return;
  manager.populate(local);
  for(const role of ['notes','hud']){
   const items=[...base,...local.filter(item=>role==='notes'||item.hasHud)].filter(item=>skinAllowed(item.id,role));
   const select=selectors[role];
   select.replaceChildren(...items.map(item=>new Option(item.native?'Minimal (legacy)':item.name+(item.local?' · local':''),item.id)));
   select.value=items.some(item=>item.id===next[role])?next[role]:'arrow-neon';
  }
  choicesReady=true;
  for(const option of presetChoice.options){
   const set=appearancePreset(option.value);
   option.disabled=Boolean(set&&(![...selectors.notes.options].some(o=>o.value===set.notes)||![...selectors.hud.options].some(o=>o.value===set.hud)));
  }
  background.populate([...base,...local].filter(item=>skinAllowed(item.id,'notes')));
  shareable=[...base,...local].filter(item=>!item.native&&!rewardIds.has(item.id)&&skinAllowed(item.id,'notes'));
  sharing.replaceChildren(...shareable.map(item=>new Option(item.name+(item.local?' · local':''),item.id)));
  sharing.value=shareable.find(item=>item.id===shareId)?.id??shareable.find(item=>item.id===next.notes)?.id??shareable[0]?.id??'';
  await previews();
 }
 function reset(){
  if(!connected())return;
  const {notes,hud}=DEFAULT_APPEARANCE_PRESET;
  if(selectors.notes.options.length===1){choices={notes,hud};return;}
  selectors.notes.value=notes;selectors.hud.value=hud;refreshSelectMenus(el('skinSelect').closest('dialog'));void previews();
 }
 async function run(action){
  if(busy)return;
  busy=true;status.textContent='Working…';enable();
  try{const msg=await action();if(connected())status.textContent=msg;}
  catch(e){if(connected())status.textContent=e.message||String(e);}
  finally{busy=false;if(connected())enable();}
 }
 const importing=input=>run(async()=>{
  const skin=await importManiaSkin(input);
  await refresh({notes:skin.id,hud:choices.hud},skin.id);
  return 'Skin saved locally. Save settings to use it in a run.';
 });
 presetChoice.onchange=()=>{
  const set=appearancePreset(presetChoice.value);
  if(!set||!choicesReady){syncPreset();return;}
  selectors.notes.value=set.notes;selectors.hud.value=set.hud;highway.value=set.highway;background.choose(set.background);
  refreshSelectMenus(presetChoice.closest('dialog'));void previews();
 };
 selectors.notes.onchange=selectors.hud.onchange=()=>void previews();
 el('skinArchive').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)void importing(file);};
 el('skinFolder').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';if(files.length)void importing(files);};
 sharing.onchange=enable;
 const download=native=>run(async()=>{
  const item=shareable.find(skin=>skin.id===sharing.value);
  if(!item)throw Error('Choose an existing skin to export.');
  const target=maniaTarget.value;
  const skin=await loadSkin(item.id);
  const {blob,filename}=native?await exportWuffBeatSkin(skin,{gameplayBackground:await background.backgroundFor(item.id)}):await exportManiaSkin(skin,{hudSkin:skin.hasHud===false?null:skin,target});
  if(!connected())return '';
  const href=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=href;a.download=filename;a.click();
  setTimeout(()=>URL.revokeObjectURL(href),3000);
  return native?'Exported a WuffBeat skin package. Import the .wbskin to use it in another browser.':
   `Exported a static 4K skin for ${MANIA_EXPORT_TARGETS[target].label}. Open the .osk in that client.`;
 });
 el('exportWuffBeatSkin').onclick=()=>download(true);
 el('exportOsuManiaSkin').onclick=()=>download(false);
 enable();
 refresh().catch(e=>{if(connected()){notice.textContent=e.message;saveButton.disabled=false;}});
 return {reset,back:manager.back,selected:()=>choices,gameplayBackground:background.read,resetBackground:()=>background.reset(DEFAULT_APPEARANCE_PRESET.background),highwaySkin:()=>normalizeHighwaySkin(highway.value),resetHighway(){highway.value=DEFAULT_APPEARANCE_PRESET.highway;updateHighway();refreshSelectMenus(el('skinSelect').closest('dialog'));}};
}
