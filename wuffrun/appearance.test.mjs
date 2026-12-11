import test from "node:test";
import assert from "node:assert/strict";
import {access} from "node:fs/promises";
import {COMPANIONS,THEMES,pickRunPacks} from "./packs.mjs";

const lineup=Object.keys(COMPANIONS);
const worlds=Object.keys(THEMES);
const assets=(pack)=>Object.entries(pack).filter(([k])=>k!=="label").flatMap(([,v])=>typeof v==="string"?[v]:Object.values(v));
test("nine distinct dogs and worlds, all pack slots backed by distinct runtime art",async()=>{
  assert.equal(lineup.length,9);
  assert.equal(worlds.length,9);
  for(const [id,pack] of [...Object.entries(COMPANIONS),...Object.entries(THEMES)]){
    const files=assets(pack);
    assert.ok(files.length>=16,id);
    assert.equal(new Set(files).size,files.length,id);
    for(const name of files)await access(new URL("./art/"+name+".webp",import.meta.url));
  }
});

test("81 independent dog/world combinations, random does not repick the previous world",()=>{
  const keys=new Set();
  for(const theme of worlds)for(const companion of lineup){
    assert.deepEqual(pickRunPacks({theme,companion}),{theme,companion});
    keys.add(theme+"/"+companion);
    const picked=pickRunPacks({theme:"random",companion,previousTheme:theme},{random:()=>0});
    assert.notEqual(picked.theme,theme);
    assert.equal(picked.companion,companion);
  }
  assert.equal(keys.size,81);
});

