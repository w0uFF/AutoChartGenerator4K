import assert from "node:assert/strict";
import { File } from "node:buffer";
import { readFileSync } from "node:fs";
import test from "node:test";

const src=readFileSync(process.env.WUFFBEAT_DROP_RUNTIME??new URL("./game-exp6-81.js",import.meta.url),"utf8");
const hooks=src.slice(src.indexOf("const isDroppedMap ="),src.indexOf('$("backToSongs").onclick',src.indexOf("const isDroppedMap =")));
const menuFixture=(extra={})=>{
  const events={}, calls=[], settingsModal={open:false};
  const globals={
    File,menuNavigationRevision:1,busy:false,game:null,wuffheroRun:null,wuffheroStarting:false,wuffRunFrame:null,guitarRoomActive:false,
    tab:"home",settingsModal,SETTINGS_SECTION:{CUSTOMIZATION:6},
    document:{documentElement:{dataset:{}},querySelectorAll:()=>[],addEventListener:(name,fn)=>{events[name]=fn;}},
    window:{addEventListener(){}},
    listSkinZip:async()=>new Map(),MANIFEST:"wuffbeat-skin.json",MAX_INI:1024,decoder2:new TextDecoder(),
    normalizedManifest:x=>{if(x.schema!==3)throw Error("bad package");},parseManiaConfig:()=>({mania:new Map()}),assetCandidates:()=>[],
    toast:x=>calls.push(["toast",x]),openSettings:x=>{calls.push(["settings",x]);settingsModal.open=true;},
    settingsNav:{importDroppedSkin:file=>calls.push(["skin",file.name])},
    pickDroppedSongDirectory:()=>null,mapImportView:()=>false,tabTo:name=>calls.push(["nav",name]),
    songPreview:{pause(){}},showAudioImportOptions:files=>calls.push(["audio",files.map(x=>x.name)]),
    openPickedMapFiles:(maps,audio)=>calls.push(["maps",maps.map(x=>x.name),audio?.name]),
    $:()=>({}),setTimeout,CustomEvent, ...extra
  };
  const expose=new Function(...Object.keys(globals),hooks+"\nreturn {recognizeDroppedSkin};")(...Object.values(globals));
  const drop=(files)=>{
    let prevented=false;
    events.drop({target:{closest:()=>false},dataTransfer:{types:["Files"],items:[],files},preventDefault(){prevented=true;}});
    assert.ok(prevented);
  };
  return {...expose,drop,calls};
};
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const f=(name,type="")=>new File([],name,{type});
test("menu drop opens Skin Library and calls existing skin import; options otherwise remain untouched",async()=>{
  for(const name of ["look.WBSKIN","mania.osk"]){
    const fixture=menuFixture();
    fixture.drop([f(name)]);
    await tick();
    assert.deepEqual(fixture.calls,[["settings",{section:6,customization:2}],["skin",name]]);
  }
  const editing=menuFixture({settingsModal:{open:true}});
  editing.drop([f("look.wbskin")]);await tick();
  assert.deepEqual(editing.calls,[["skin","look.wbskin"]]);
});
test("generic ZIP needs positive skin markers and refuses map archives", async()=>{
  const {recognizeDroppedSkin}=menuFixture();
  const native=f("look.zip"), osu=f("osu-look.zip");
  const mapFrom=(...keys)=>new Map(keys.map(k=>[k,{}]));
  const parsed=await recognizeDroppedSkin(native,async (_,{includeMapMarkers})=>{
    assert.equal(includeMapMarkers,true);
    return new Map([["wuffbeat-skin.json",{read:async()=>new TextEncoder().encode('{"schema":3}')} ]]);
  });
  assert.equal(parsed.name,"look.wbskin");
  assert.equal(await recognizeDroppedSkin(osu,async()=>mapFrom("folder/mania-note1@2x.png")),osu);
  assert.equal(await recognizeDroppedSkin(osu,async()=>mapFrom("map.osu","mania-note1.png")),null);
  assert.equal(await recognizeDroppedSkin(osu,async()=>mapFrom("cover.png","song.mp3","skin.ini")),null);
});
test("live drops do not import skins; song and paired map routing stay intact",async()=>{
  const active=menuFixture({wuffheroRun:{}});
  active.drop([f("skin.wbskin")]);await tick();
  assert.equal(active.calls[0][0],"toast");
  assert.equal(active.calls.length,1);
  const local=menuFixture();
  local.drop([f("song.mp3","audio/mpeg")]);
  local.drop([f("chart.osu"),f("original.ogg","audio/ogg")]);
  assert.deepEqual(local.calls,[["nav","free"],["audio",["song.mp3"]],["nav","free"],["maps",["chart.osu"],"original.ogg"]]);
});
test("a second drop invalidates an in-flight ZIP classification",async()=>{
  let scanned;
  const fixture=menuFixture({listSkinZip:()=>new Promise(r=>{scanned=r;})});
  fixture.drop([f("skin.zip")]);
  fixture.drop([f("song.mp3","audio/mpeg")]);
  scanned(new Map([["mania-note1.png",{}]]));
  await tick();
  assert.deepEqual(fixture.calls,[["nav","free"],["audio",["song.mp3"]]]);
});
test("skin drop chooses WuffMania scope in Options and does not become a lobby upload",()=>{
  assert.match(src,/importDroppedSkin\(file\) \{\s*modeSettings\.select\("mania", "customization"\);\s*activate/);
  const roomDrop=src.slice(src.indexOf('dropSection.addEventListener("drop"'),src.indexOf('titleField.oninput',src.indexOf('dropSection.addEventListener("drop"')));
  assert.ok(roomDrop.indexOf(".some(hasSkinDropExtension)") >= 0);
  assert.ok(roomDrop.indexOf(".some(hasSkinDropExtension)") < roomDrop.indexOf("event.stopPropagation()"));
});