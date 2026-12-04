import {CHART_MODES,DEFAULT_CHART_MODE,chartMode} from './engine-modes.js';

export function chartModeFields(id,engine=DEFAULT_CHART_MODE){
 return `<fieldset id="${id}" class="chart-mode"><legend>Chart mode</legend>
  <div class="chart-mode-options">${Object.entries(CHART_MODES).map(([key,{label,description}])=>{
   const [tier,name]=label.split(' · ');
   return `<label class="chart-mode-card"><input type="radio" name="${id}" value="${key}"${key===engine?' checked':''}>
    <span class="chart-mode-copy"><span><small>${tier}</small><strong>${name}</strong></span>
    <span class="chart-mode-description">${description}</span></span></label>`;
  }).join('')}</div>
  <p class="muted chart-mode-help">Applies to new charts only.</p></fieldset>`;
}
export const readChartMode=fieldset=>chartMode(fieldset.querySelector('input:checked')?.value);
export function createSongImportMenu({modal,show,close,chooseFile,chooseYouTube,chooseOsu,chooseOsuFolder}){
 const el=id=>modal.querySelector('#'+id);
 function open(_stem=null,_cover=null,intent='auto',initialFlow='generate',_trim=false,engine=DEFAULT_CHART_MODE){
  let flow=initialFlow;
  const options={...(intent==='manual'?{manual:true}:{}),engine:chartMode(engine)};
  show(`<span class="eyebrow">FREE PLAY · LOCAL LIBRARY</span><h2 id="importTitle" data-dialog-title><span data-wordmark="import-generate"><span class="word-copy">Import or generate</span></span></h2>
   <div class="import-flow" role="group" aria-label="What do you want to do?">
    <button id="pickSongGenerate" type="button" class="secondary" aria-pressed="false"><span data-wordmark="generate-audio"><span class="word-copy">Generate from audio</span></span></button>
    <button id="pickMapImport" type="button" class="secondary" aria-pressed="false"><span data-wordmark="import-map"><span class="word-copy">Import a map</span></span></button>
   </div>
   <p id="importFlowHelp"></p>
   <h3 id="importSourceHeading" class="import-source-heading">Choose a source</h3>
   <div class="song-import-sources" role="group" aria-labelledby="importSourceHeading">
    <button id="importYouTube" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v14H4z M10 9l5 3-5 3z"/></svg></span><span><strong>Import from YouTube or SoundCloud</strong><small>Paste a link to a public track or video from a supported platform.</small></span><span aria-hidden="true">→</span></button>
    <button id="chooseImportFile" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h7l2 2h9v10H3z M3 7V5h7l2 2h7v2"/></svg></span><span><strong id="importLocalLabel">Import files</strong><small id="importLocalHelp"></small></span><span aria-hidden="true">→</span></button>
    <button id="chooseOsuPackage" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 5h14v14H5z M9 5v14 M12 5v14 M15 5v14"/></svg></span><span><strong>Choose map files</strong><small>PulseFour (.pfmap), osu!mania 4K (.osz), or one .osu with its original audio.</small></span><span aria-hidden="true">→</span></button>
    <button id="chooseOsuFolder" class="song-import-choice secondary" type="button"><span class="song-import-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 7h7l2 2h9v10H3z M9 13l3 3 3-3 M12 11v5"/></svg></span><span><strong>Choose osu! Songs folder</strong><small>Find existing 4K osu!mania maps in a folder you select.</small></span><span aria-hidden="true">→</span></button>
   </div>
   <div class="modal-actions"><button type="button" class="secondary" id="cancelSongImport"><span data-wordmark="cancel"><span class="word-copy">Cancel</span></span></button></div>`,{
   chooseImportFile:()=>chooseFile(options),
   chooseOsuPackage:chooseOsu,
   chooseOsuFolder,
   pickMapImport:()=>{flow='import';sync();},
   pickSongGenerate:()=>{flow='generate';sync();},
   importYouTube:()=>chooseYouTube(options,()=>open(null,null,intent,flow,false,options.engine)),
   cancelSongImport:close
  });
  function sync(){
   const generate=flow==='generate';
   el('pickMapImport').setAttribute('aria-pressed',String(!generate));
   el('pickSongGenerate').setAttribute('aria-pressed',String(generate));
   el('importFlowHelp').textContent=generate?'Choose your audio first. You can adjust optional settings after it is ready.':'Add existing charts to your local library without changing their notes.';
   for(const id of ['chooseImportFile','importYouTube'])el(id).hidden=!generate;
   for(const id of ['chooseOsuPackage','chooseOsuFolder'])el(id).hidden=generate;
   el('importLocalLabel').textContent=options.manual?'Choose an audio file':'Choose audio files';
   el('importLocalHelp').textContent=options.manual?'Choose one song for Chart Studio.':'Choose one or more songs from this device.';
  }
  sync();el(flow==='generate'?'pickSongGenerate':'pickMapImport').focus({preventScroll:true});
 }
 return open;
}
