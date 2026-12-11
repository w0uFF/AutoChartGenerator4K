import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FREE_PLAY_MODES, entryAcceptsMode, saveFreePlayMode,readRememberedGameMode } from "../runtime/freeplay-modes.mjs";
import { wuffRunTrackSupported, loadWuffRunCharts, readyWuffRunCharts,wuffRunFrameURL } from "../runtime/wuffrun-host.mjs";

test("WuffRun mode can be remembered in Free Play but is not accepted anywhere in Campaign",()=>{
  assert.equal(FREE_PLAY_MODES.find(mode=>mode.id==="wuffrun")?.name,"WuffRun");
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  assert.equal(saveFreePlayMode(storage,"wuffrun"),"wuffrun");
  assert.equal(readRememberedGameMode(storage),"wuffrun");
  assert.equal(entryAcceptsMode("free","wuffrun"),true);
  for(const entry of ["campaign","campaign-collections","campaign-rivals"])assert.equal(entryAcceptsMode(entry,"wuffrun"),false);
});

test("WuffRun library requires dedicated official or generated charts",async ()=>{
  const official={official:true,id:"dog-force"};
  assert.equal(wuffRunTrackSupported(official),true);
  assert.equal(wuffRunTrackSupported({official:true,id:"not-a-wuffrun-song"}),false);
  assert.equal(wuffRunTrackSupported({chartTarget:"wuffhero",charts:{normal:{notes:[{}]}}}),false);
  assert.equal(wuffRunTrackSupported({chartTarget:"wuffrun",charts:{normal:{notes:[{}]}}}),false);
  await assert.rejects(loadWuffRunCharts({chartTarget:"wuffrun",charts:{normal:{notes:[{}]}}}));
  const load=(url)=>Promise.resolve({ok:true,json:async()=>JSON.parse(await readFile(url,"utf8"))});
  const charts=await loadWuffRunCharts(official,load);
  assert.equal(readyWuffRunCharts(official),charts);
  assert.equal(charts.normal.difficulty,"normal");
  const generated={id:"local-run",chartTarget:"wuffrun",runCharts:charts,charts:{}};
  assert.equal(wuffRunTrackSupported(generated),true);
  const ready=await loadWuffRunCharts(generated,()=>{throw Error("Generated charts must not reload.");});
  assert.deepEqual(ready,charts);
  assert.equal(readyWuffRunCharts(generated),ready);
  const embedded=wuffRunFrameURL({track:official,difficulty:"hard"});
  assert.equal(embedded.searchParams.get("track"),official.id);
  assert.equal(embedded.searchParams.get("difficulty"),"hard");
  assert.equal(embedded.searchParams.get("embed"),"1");
  assert.equal(wuffRunFrameURL({controls:true}).searchParams.get("embed"),"controls");
});
