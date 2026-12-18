import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(process.env.WUFFBEAT_REGEN_RUNTIME ?? new URL("./game-exp6-81.js",import.meta.url),"utf8");
const hooks = source.slice(source.indexOf("function regenerationCopyIdentity("),source.indexOf("async function studioSourceFile("));
const importSource = source.slice(source.indexOf("async function importFile("),source.indexOf("var pendingOsuMap"));
const modeConstants = {VR_MODE:"kibble-run",WUFFRUN_MODE:"wuffrun",WUFFHERO_MODE:"wuffhero"};
const fakeRandom = (number) => ({getRandomValues: target => target.fill(number)});
const createHooks = (env = {}) => {
  const values = {crypto:webcrypto,...modeConstants, IMPORTED_TITLE_LIMIT:120, cleanImportedSongTitle:text=>text?.trim(), ...env};
  return new Function(...Object.keys(values), hooks + "\nreturn {regenerationCopyIdentity,resolveRegenerationTrack,regenerateChartCopy};")(...Object.values(values));
};
test("regeneration creates a distinct ID for each attempt, with a durable title suffix",() => {
  const {regenerationCopyIdentity} = createHooks();
  const original = Object.freeze({id:"my-song",title:"A".repeat(150),charts:{normal:{notes:[0]}}});
  const first = regenerationCopyIdentity(original.title,"pulsefour",fakeRandom(1));
  const second = regenerationCopyIdentity(original.title,"pulsefour",fakeRandom(2));
  assert.notEqual(first.id,second.id);
  assert.notEqual(first.id,original.id);
  assert.equal(first.title.length,120);
  assert.ok(first.title.endsWith(" (Regenerated)"));
  assert.match(regenerationCopyIdentity("VR",modeConstants.VR_MODE,fakeRandom(0)).id,/^vr-local-[a-f0-9]{64}$/);
  assert.match(regenerationCopyIdentity("Run",modeConstants.WUFFRUN_MODE,fakeRandom(0)).id,/^run-local-/);
  assert.deepEqual(original.charts.normal.notes,[0]);
});
test("resolves current-mode source; VR reloads trusted catalog or local audio by ID",async () => {
  const audio = new Blob(["audio"]);
  const track = {id:"builtin",title:"Built-in"};
  const {resolveRegenerationTrack} = createHooks({
    savedVrTrack: async id => id==="vr-local-real" ? {id,file:audio} : null,
    loadVrCatalog: async () => ({groups:[{tracks:[track]}]})
  });
  assert.equal(await resolveRegenerationTrack(track,"pulsefour"),track);
  assert.equal(await resolveRegenerationTrack({id:"builtin",audio:"https://bad.invalid"},modeConstants.VR_MODE),track);
  assert.equal((await resolveRegenerationTrack({id:"vr-local-real"},modeConstants.VR_MODE)).sourceFile,audio);
  await assert.rejects(resolveRegenerationTrack({id:"vr-local-missing"},modeConstants.VR_MODE),/audio.*missing/i);
  await assert.rejects(resolveRegenerationTrack({id:"missing"},modeConstants.VR_MODE),/audio.*no longer available/i);
});
test("Free Play regeneration calls the existing generator and opens only the separately saved copy",async () => {
  const track = Object.freeze({id:"original",title:"Original",persisted:true,source:"osu"});
  const calls = [];
  let active = true;
  const {regenerateChartCopy} = createHooks({
    busy:false,game:null,wuffheroRun:null,folderGeneration:null,tab:"free",activeGameMode:"pulsefour",
    renderSelection(){},message(){},toast(){throw Error("Unexpected toast");},
    openSongWork:()=>({open:()=>active,done:()=>{active=false;},fail:error=>{throw error;}}),
    studioSourceFile:async source=>{assert.equal(source,track);return "audio";},
    importFile:async (file,options,batch)=>{assert.equal(file,"audio");assert.equal(batch.background,true);calls.push(options);return {track:{id:options.copyId,persisted:true}};},
    openGeneratedFolderTrack:id=>calls.push(id)
  });
  await regenerateChartCopy(track,"pulsefour","layered");
  assert.equal(calls[0].engine,"layered");
  assert.equal(calls[0].chartTarget,"pulsefour");
  assert.equal(calls[0].songTitle,"Original (Regenerated)");
  assert.match(calls[0].copyId,/^local-copy-[a-f0-9]{64}$/);
  assert.equal(calls[1],calls[0].copyId);
});
test("missing original audio fails before generation or writes",async () => {
  const failures = [];
  const {regenerateChartCopy} = createHooks({
    busy:false,game:null,wuffheroRun:null,folderGeneration:null,tab:"free",activeGameMode:"pulsefour",
    renderSelection(){},message(){},openSongWork:()=>({open:()=>false,done(){},fail:error=>failures.push(error.message)}),
    studioSourceFile:async()=>{throw Error("This song's audio is missing. Import it again.");},
    importFile:()=>assert.fail("Do not generate on missing source"),openGeneratedFolderTrack:()=>assert.fail("Do not navigate")
  });
  await regenerateChartCopy({id:"lost",title:"Lost"},"pulsefour","layered");
  assert.deepEqual(failures,["This song's audio is missing. Import it again."]);
});
test("copy IDs bypass the deduplication path for all targets", () => {
  assert.match(importSource,/copyId\?\?"run-local-"\+hash/);
  assert.match(importSource,/copyId\?\?"vr-local-"\+hash/);
  assert.match(importSource,/const id = copyId \?\? \(prefix/);
  assert.match(importSource,/VR_MODE&&!copyId\)\{const row=await savedVrTrack/);
  assert.match(importSource,/if\(!copyId&&batch\?\.background/);
});
test("returning from an experimental copy to a stable copy drops the stale label", () => {
  const {regenerationCopyIdentity}=createHooks();
  assert.equal(regenerationCopyIdentity("Song (Regenerated) · Experimental","pulsefour",fakeRandom(3)).title,"Song (Regenerated)");
});
