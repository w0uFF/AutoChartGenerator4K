import {normalizeTrackArtwork} from './track-art.js';
import {CHART_MODES,DEFAULT_CHART_MODE,chartMode} from './engine-modes.js';
import {chartModeFields,readChartMode} from './song-import-menu.js';

export function openSongImportOptions({modal,show,close,files,options={},onBack,onContinue}){
 if(!files?.length)return;
 const batch=files.length>1;
 let intent=!batch&&options.manual?'manual':'auto',engine=chartMode(options.engine??DEFAULT_CHART_MODE);
 let cover=options.artworkOverride?{name:'Custom cover',blob:options.artworkOverride}:null,stem=options.stem??null;
 let previewUrl='',revision=0;
 const el=id=>modal.querySelector('#'+id);
 const cancel=()=>{
  cleanup();
  if(onBack)onBack();else close();
 };
 show(`<span class="eyebrow">FREE PLAY · AUDIO READY</span><h2 id="importOptionsTitle" data-dialog-title>${batch?'Generate charts':'Finish importing audio'}</h2>
  <p><strong id="importOptionSource"></strong><br>All settings below are optional. Continue with the defaults or make changes first.</p>
  ${batch?'<p class="muted">Chart mode applies to all tracks. Import one track at a time to trim it or add a cover or hold guide.</p>':`
   <fieldset id="importIntent" class="chart-mode import-intent"><legend>Chart creation <small>(optional)</small></legend>
    <div class="import-intent-options">
     <label class="chart-mode-card"><input type="radio" name="importIntent" value="auto"${intent==='auto'?' checked':''}>
      <span class="chart-mode-copy"><strong>Auto</strong><span class="chart-mode-description">Generate playable charts.</span></span></label>
     <label class="chart-mode-card"><input type="radio" name="importIntent" value="manual"${intent==='manual'?' checked':''}>
      <span class="chart-mode-copy"><strong>Manual</strong><span class="chart-mode-description">Open a blank chart in Chart Studio.</span></span></label>
    </div>
   </fieldset>
   <label id="importTrimOption" class="import-trim-option"><input id="importTrimAudio" type="checkbox"${options.trim?' checked':''}><span><strong>Trim intro or outro (optional)</strong><small>Choose the part to keep before continuing. The original stays unchanged.</small></span></label>
   <details id="importCoverOptions" class="song-import-options"${cover?' open':''}>
    <summary>Cover image (optional)</summary>
    <div class="import-cover-row">
     <img id="importCoverPreview" alt="" hidden>
     <div><label for="importCoverFile">Cover image file</label><input id="importCoverFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif">
     <p id="importCoverStatus" role="status"></p>
     <button id="clearImportCover" type="button" class="secondary" hidden>Remove selected cover</button></div>
    </div>
   </details>`}
  <details id="importChartOptions" class="song-import-options"><summary>Chart mode (optional) <span id="importModeSummary"></span></summary>
   ${chartModeFields('importEngine',engine)}
  </details>
  ${batch?'':`<details id="holdGuide" class="song-import-options"${stem?' open':''}>
   <summary>Hold guide (optional)</summary>
   <div class="song-import-guide"><label>Guide audio file <input id="guideFile" type="file" accept="audio/*,.wav,.flac,.mp3,.ogg"></label>
   <small>Use an isolated part of the same song with the same start and length. Stable mode uses it to find sustained notes.</small>
   <div class="song-import-guide-row"><small id="guideNote" role="status"></small><button type="button" class="secondary" id="clearGuide">Clear guide</button></div></div>
  </details>`}
  <div class="modal-actions"><button type="button" class="primary" id="continueSongImport">Generate charts</button><button type="button" class="secondary" id="cancelSongOptions">${onBack?'Back':'Cancel'}</button></div>`,{
  continueSongImport:()=>{
   const trim=el('importTrimAudio')?.checked??false;
   const next={...options,engine,trim,manual:intent==='manual',stem:intent==='auto'&&CHART_MODES[engine].holds?stem:null,artworkOverride:cover?.blob};
   cleanup();void onContinue(next);
  },
  cancelSongOptions:cancel
 });
 el('importOptionSource').textContent=batch?`${files.length} audio files selected`:files[0].name;
 const title=el('importOptionsTitle');
 // A link import can reopen the same dialog before its previous close event arrives.
 const handleClose=()=>{if(!modal.open||!title.isConnected)cleanup();};
 const watcher=new MutationObserver(()=>{if(!title.isConnected)cleanup();});
 function cleanup(){
  revision++;
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl='';
  modal.removeEventListener('close',handleClose);
  watcher.disconnect();
 }
 modal.addEventListener('close',handleClose);
 watcher.observe(modal,{childList:true,subtree:true});
 function sync(){
  const auto=intent==='auto',mode=CHART_MODES[engine];
  el('importModeSummary').textContent=mode.label;
  el('importChartOptions').hidden=!auto;
  if(!batch){
   el('holdGuide').hidden=!auto||!mode.holds;
   el('guideFile').disabled=!auto||!mode.holds;
   el('clearGuide').hidden=!stem;
   el('guideNote').textContent=stem?`Selected: ${stem.name}`:'No guide selected.';
  }
  el('continueSongImport').textContent=el('importTrimAudio')?.checked?'Continue to trim':auto?'Generate charts':'Continue to Chart Studio';
 }
 el('importEngine').onchange=()=>{engine=readChartMode(el('importEngine'));sync();};
 if(!batch){
  el('importIntent').onchange=()=>{intent=el('importIntent').querySelector('input:checked')?.value??'auto';sync();};
  el('importTrimAudio').onchange=sync;
  el('guideFile').onchange=()=>{stem=el('guideFile').files[0]??null;sync();};
  el('clearGuide').onclick=()=>{stem=null;el('guideFile').value='';sync();};
  const picker=el('importCoverFile');
  const coverFallback=options.thumbnail?'If you skip this, we use the source thumbnail.':'If you skip this, we use any artwork embedded in the audio.';
  function showCover(error=''){
   const preview=el('importCoverPreview');
   if(previewUrl)URL.revokeObjectURL(previewUrl);
   previewUrl=cover?URL.createObjectURL(cover.blob):'';
   preview.hidden=!cover;
   if(cover)preview.src=previewUrl;else preview.removeAttribute('src');
   el('clearImportCover').hidden=!cover;
   el('continueSongImport').disabled=false;
   el('importCoverStatus').textContent=error||(cover?`Selected: ${cover.name}`:coverFallback);
  }
  el('clearImportCover').onclick=()=>{revision++;cover=null;picker.value='';showCover();};
  picker.onchange=async()=>{
   const image=picker.files[0];
   if(!image)return;
   const rev=++revision;
   el('continueSongImport').disabled=true;el('importCoverStatus').textContent='Checking cover image…';
   try{
    const blob=await normalizeTrackArtwork(image);
    if(rev!==revision||!title.isConnected||!modal.open)return;
    cover={blob,name:image.name};showCover();
   }catch(error){
    if(rev!==revision||!title.isConnected||!modal.open)return;
    picker.value='';showCover(error.message);
   }
  };
  showCover();
 }
 sync();el('continueSongImport').focus({preventScroll:true});
}
