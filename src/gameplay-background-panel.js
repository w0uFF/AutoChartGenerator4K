import {refreshSelectMenus} from './select-menu.js';
import {DEFAULT_BACKGROUND,normalizeBackgroundSkin,normalizeBackgroundOverrides,normalizeGameplayBackground,saveGameplayBackground,readGameplayBackground,resolveGameplayBackground} from './gameplay-background.js';

export const gameplayBackgroundMarkup=`
 <section class="skin-tools gameplay-background-panel" aria-labelledby="gameplayBackgroundHeading">
  <h4 id="gameplayBackgroundHeading">Gameplay background</h4>
  <p>Choose the art behind the lanes separately from notes and judgments. Changes apply next run. Menu artwork stays unchanged. Mobile gameplay shows uploaded images only when Mobile Lite is off.</p>
  <label for="gameplayBackgroundSkin">Background skin</label>
  <select id="gameplayBackgroundSkin"><option value="default">Default playfield</option></select>
  <img id="gameplayBackgroundPreview" class="gameplay-background-preview" alt="Selected gameplay background" hidden>
  <label>Replace with an image <input id="gameplayBackgroundFile" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"></label>
  <button type="button" class="secondary" id="gameplayBackgroundRestore" hidden>Restore original art</button>
  <p id="gameplayBackgroundStatus" role="status">Display’s hallway setting still controls whether the art appears.</p>
 </section>`;

export function mountGameplayBackgroundPanel({el,initial,loadSkin,onBusy,onChange=()=>{}}){
 const select=el('gameplayBackgroundSkin'),preview=el('gameplayBackgroundPreview'),file=el('gameplayBackgroundFile'),
  restore=el('gameplayBackgroundRestore'),status=el('gameplayBackgroundStatus'),dialog=select.closest('dialog');
 let skin=normalizeBackgroundSkin(initial?.skin),overrides=normalizeBackgroundOverrides(initial?.overrides),request=0,art=null;
 let busy=false;
 function setBusy(value){busy=value;file.disabled=value;select.disabled=value;restore.disabled=value;refreshSelectMenus(select);onBusy(value);}
 function dispose(){request++;art?.revoke();art=null;}
 function refreshStatus(error=''){
  restore.hidden=!Object.hasOwn(overrides,skin);
  status.textContent=error||(overrides[skin]?'Custom image ready. Save settings to use it.':
   'Original art is selected. Hallway Off and Mobile Lite may hide it.');
 }
 async function paint(){
  dispose();const token=request;
  preview.hidden=true;preview.removeAttribute('src');refreshStatus();
  const next=await resolveGameplayBackground({backgroundSkin:skin,backgroundId:overrides[skin]},loadSkin);
  if(token!==request||!select.isConnected||!dialog?.open){next.revoke();return;}
  art=next;
  preview.hidden=!art.url;
  if(art.url)preview.src=art.url;
 }
 function choose(value){
  const next=normalizeBackgroundSkin(value);
  skin=[...select.options].some(option=>option.value===next)?next:DEFAULT_BACKGROUND;
  select.value=skin;refreshSelectMenus(select);void paint();onChange();
 }
 select.onchange=()=>choose(select.value);
 file.onchange=async()=>{
  const picked=file.files[0];file.value='';
  if(!picked||busy)return;
  setBusy(true);status.textContent='Checking and saving image locally…';
  let error='';
  try{
   const id=await saveGameplayBackground(await normalizeGameplayBackground(picked));
   if(select.isConnected&&dialog?.open){overrides={...overrides,[skin]:id};await paint();}
  }catch(e){error=e.message||'Could not save this image.';}
  finally{if(select.isConnected&&dialog?.open){setBusy(false);if(error)refreshStatus(error);}}
 };
 restore.onclick=()=>{if(!busy){delete overrides[skin];void paint();}};
 dialog?.addEventListener('close',dispose,{once:true});
 return {
  populate(items){
   select.replaceChildren(new Option('Default playfield',DEFAULT_BACKGROUND),
    ...items.filter(item=>!item.native).map(item=>new Option(item.name,item.id)));
   choose(skin);
  },
  choose,
  reset(value=DEFAULT_BACKGROUND){overrides={};choose(value);},
  read:()=>({skin,overrides:{...overrides}}),
  backgroundFor:id=>readGameplayBackground(overrides[id]).catch(()=>null)
 };
}
