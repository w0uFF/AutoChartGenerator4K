import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const src=readFileSync(process.env.WUFFBEAT_V5_UI_RUNTIME??new URL("./game-exp6-81.js",import.meta.url),"utf8");
const extract=(a,b)=>{const start=src.indexOf(a);assert.ok(start>=0,a);return src.slice(start,src.indexOf(b,start));};
const single=extract("function openSongImportOptions(","// src/custom-skin-manager.js");
const folder=extract("function openFolderGenerationSetup(","function openGeneratedFolderTrack(");
const regen=extract("function offerRegenerateCharts(","async function regenerateChartCopy(");
const fixture=(extra={})=>{
  const nodes=new Map();
  const el=id=>{
    if(!nodes.has(id)) nodes.set(id,{id,isConnected:true,files:[],focus(){},removeAttribute(){},addEventListener(){},removeEventListener(){},querySelector(){return {disabled:false};},querySelectorAll(){return [];}});
    return nodes.get(id);
  };
  const exposed={};
  const capture=(html,buttons)=>Object.assign(exposed,{html,buttons});
  const globals={
    VR_MODE:"kibble-run",WUFFRUN_MODE:"wuffrun",DEFAULT_CHART_MODE:"default-v5",
    chartTargets:x=>Array.isArray(x)?x:[x],readChartTargets:()=>["pulsefour"],
    defaultAudioImportTitle:f=>f.name,audioFilenameTitle:()=>true,chartTargetLabel:x=>x,chartTargetPicker:(id)=>'<fieldset id="'+id+'"></fieldset>',
    canEditChart:()=>true,cleanImportedSongTitle:x=>String(x??"").trim(),mountImportedTitleFields:(_root,titles)=>titles.map(value=>({value})),
    MutationObserver:class{observe(){}disconnect(){}},
    $:el,selected:{title:"Example"},activeGameMode:"pulsefour",busy:false, game:null,wuffheroRun:null,folderGeneration:null,tab:"free",
    songPreview:{pause(){}},modalOpen:capture,set:(id,value)=>{el(id).textContent=value;},closeModal(){},closeSettings(){},
    songLibraryReady:Promise.resolve(),modal:{open:true},songFolderNoticeKey:"fixture",localStorage:{getItem(){}},
    chartWorkMode:()=>"pulsefour",importedFolderName:()=>"folder",
    ...extra
  };
  const functions=new Function(...Object.keys(globals),single+folder+regen+"\nreturn {openSongImportOptions,openFolderGenerationSetup,offerRegenerateCharts};")(...Object.values(globals));
  const open=(target="pulsefour", manual=false)=>functions.openSongImportOptions({
    files:[{name:"song.ogg"}],modal:{open:true,querySelector:selector=>el(selector.slice(1)),addEventListener(){},removeEventListener(){}},
    show:capture,close(){},options:{chartTarget:target,engine:"exp3",stem:{name:"stem.ogg"},manual},
    onContinue:options=>{exposed.submitted=options;}
  });
  return {el,exposed,open,...functions};
};
test("audio chooser has one generator and retains hold guide, trim, cover and manual edit",async()=>{
  const {exposed,open,el}=fixture();
  open();
  assert.doesNotMatch(exposed.html,/importEngine|Stable|Tap only|Generator settings/i);
  assert.match(exposed.html,/id="importTrimAudio"/);
  assert.match(exposed.html,/id="importCoverFile"/);
  assert.match(exposed.html,/value="manual"/);
  assert.equal(el("holdGuide").hidden,false);
  await exposed.buttons.continueSongImport();
  assert.equal(exposed.submitted.engine,"default-v5");
  assert.equal(exposed.submitted.stem.name,"stem.ogg");
});
test("manual and unsupported targets hide the guide and don't send stems",async()=>{
  for(const [target,manual] of [["pulsefour",true],["kibble-run",false],["wuffrun",false]]){
    const {exposed,open,el}=fixture();
    open(target,manual);
    assert.equal(el("holdGuide").hidden,true);
    await exposed.buttons.continueSongImport();
    assert.equal(exposed.submitted.stem,null);
  }
});
test("folder queue has no generator control and uses the default",async()=>{
  let queued;
  const {exposed,openFolderGenerationSetup}=fixture({startChartQueue:(files,options)=>{queued={files,options};}});
  const inputs=[{name:"song.ogg"}];
  openFolderGenerationSetup(inputs);
  assert.doesNotMatch(exposed.html,/folderChartMode|Generator settings/i);
  await exposed.buttons.queueFolderGeneration();
  assert.deepEqual(queued.files,inputs);
  assert.equal(queued.options.engine,undefined);
  assert.deepEqual(queued.options.chartTargets,["pulsefour"]);
});
test("Regenerate uses the default and does not change the original warning",()=>{
  let args;
  const {exposed,offerRegenerateCharts}=fixture({regenerateChartCopy:(...items)=>{args=items;}});
  offerRegenerateCharts();
  assert.doesNotMatch(exposed.html,/generateEngine|chart-mode-card/i);
  assert.match(exposed.html,/original charts, scores and replays stay unchanged/);
  exposed.buttons.confirmGenerate();
  assert.equal(args[2],"default-v5");
});