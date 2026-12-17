import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source=readFileSync(process.env.WUFFBEAT_SKIN_RUNTIME ?? new URL("./game-exp6-81.js",import.meta.url),"utf8");
const manifestSource=source.slice(source.indexOf('var MANIFEST = "wuffbeat-skin.json";'),source.indexOf("function pngDimensions"));
const hooksSource=source.slice(source.indexOf("function shareableLookPart("),source.indexOf("function mountSkinPanel("));
const payload={format:"wuffbeat-4k-skin",schema:1,name:"Fixture",hasHud:true,colors:Array(4).fill("#112233"),noteScale:.5,noteAspect:1};
const base={
  BUILTIN_HIGHWAY_SKINS:{"classic-copper":{}, "velvet-deco":{}}, rewardIds:new Set(["reward"]), BOSS_NOTES:"boss",
  DEFAULT_BACKGROUND:"default", MAX_BACKGROUND_BYTES:4096, location:{origin:"https://wuffbeat.org",href:"https://wuffbeat.org/"},
  normalizeGameplayBackground: async x=>x,
};
function setup() {
  let archived;
  const inputs={...base,storeZip: entries=>{archived=new Map(entries);return new Uint8Array([0]);},
    document:{createElement:()=>({
      getContext:()=>({drawImage(source){this.sprite=source.marker;},fillRect(){},strokeRect(){}}),
      toBlob(done){done(new Blob(["encoded-sprite"],{type:"image/png"}));}
    })}};
  const api=new Function(...Object.keys(inputs), manifestSource+hooksSource+"\nreturn {normalizedManifest, shareableLookPart, resolveLookBackground, exportWuffBeatSkin};")(...Object.values(inputs));
  return {...api,archive:()=>archived};
}
test("legacy schemas keep the original normalized manifest shape",()=>{
  const {normalizedManifest}=setup();
  assert.deepEqual(normalizedManifest(payload),payload);
  assert.deepEqual(normalizedManifest({...payload,schema:2,background:"gameplay-background.webp"}),{...payload,schema:2,background:"gameplay-background.webp"});
  assert.throws(()=>normalizedManifest({...payload,background:"gameplay-background.webp"}));
  assert.throws(()=>normalizedManifest({...payload,schema:2}));
});
test("combined look whitelists shipped highways and accepts optional packaged background",()=>{
  const {normalizedManifest,shareableLookPart}=setup();
  assert.equal(normalizedManifest({...payload,schema:3,highway:"velvet-deco"}).highway,"velvet-deco");
  assert.equal(normalizedManifest({...payload,schema:3,highway:"velvet-deco",background:"gameplay-background.jpg"}).background,"gameplay-background.jpg");
  for(const highway of [undefined,"reward","__proto__","https://bad.invalid/art.png","../../art"]) {
    assert.throws(()=>normalizedManifest({...payload,schema:3,highway}));
  }
  assert.equal(shareableLookPart("reward","background",()=>true),false);
  assert.equal(shareableLookPart("boss","notes",()=>true),false);
  assert.equal(shareableLookPart("classic-copper","highway",()=>false),false);
});
test("a complete look packages its chosen HUD, not the notes skin's HUD and background",async()=>{
  const {exportWuffBeatSkin,archive}=setup();
  const sprite={width:64,height:64};
  const notes={...payload,hasHud:false,tap:Array(4).fill("a"),idle:Array(4).fill("a"),pressed:Array(4).fill("a"),sprites:{a:sprite},
    gameplayBackground:new Blob(["wrong background"],{type:"image/webp"})};
  const hud={...payload,sprites:{b:sprite},hud:{combo:"b",score:"b"},judgments:Object.fromEntries(["Marvelous","Perfect","Great","Good","Bad","Miss"].map(x=>[x,"b"]))};
  const {filename}=await exportWuffBeatSkin(notes,{flatLook:{highway:"classic-copper",hud}});
  assert.match(filename,/\.wbskin$/);
  let entries=archive();
  let manifest=JSON.parse(new TextDecoder().decode(entries.get("wuffbeat-skin.json")));
  assert.equal(manifest.hasHud,true);
  assert.equal(manifest.schema,3);
  assert.equal(entries.has("gameplay-background.webp"),false);
  assert.ok(entries.has("hud-combo.png") && entries.has("hud-score.png") && entries.has("judge-perfect.png"));
  const bg=new Blob(["correct background"],{type:"image/webp"});
  await exportWuffBeatSkin(notes,{gameplayBackground:bg,flatLook:{highway:"classic-copper",hud:{native:true}}});
  entries=archive();
  manifest=JSON.parse(new TextDecoder().decode(entries.get("wuffbeat-skin.json")));
  assert.equal(manifest.hasHud,false);
  assert.equal(entries.has("hud-combo.png"),false);
  assert.equal(new TextDecoder().decode(entries.get("gameplay-background.webp")),"correct background");
  await exportWuffBeatSkin(notes);
  manifest=JSON.parse(new TextDecoder().decode(archive().get("wuffbeat-skin.json")));
  assert.equal(manifest.schema,2);
});
test("current selected custom background takes priority; missing art fails clearly",async()=>{
  const {resolveLookBackground}=setup();
  const checked=new Blob(["selected"]);
  const state={skin:"some-skin",overrides:{"some-skin":"stored-id"}};
  assert.equal(await resolveLookBackground(state,async id=>{assert.equal(id,"some-skin");return checked;},()=>assert.fail("Do not load fallback skin")),checked);
  await assert.rejects(resolveLookBackground(state,async()=>null,()=>null),/custom background is missing/i);
  assert.equal(await resolveLookBackground({skin:"default",overrides:{}},()=>null,()=>assert.fail("Default follows song")),null);
  await assert.rejects(resolveLookBackground({skin:"untrusted",overrides:{}},()=>null,async()=>({background:"https://bad.invalid/background.jpg"}),()=>assert.fail("Do not fetch cross-origin art")),/cannot be packaged/i);
});