import {test} from "node:test";
import assert from "node:assert/strict";
import {access} from "node:fs/promises";
import {COLLECTION_PLAYFIELDS,collectionPlayfield} from "./collection-playfields.mjs";

test("the four official collections use distinct playable artwork",async()=>{
  assert.equal(COLLECTION_PLAYFIELDS.length,4);
  assert.equal(new Set(COLLECTION_PLAYFIELDS.map(({url})=>url)).size,4);
  for(const entry of COLLECTION_PLAYFIELDS){
    await access(new URL(entry.url));
    assert.equal(collectionPlayfield({official:true,chapter:entry.chapter}),entry);
  }
  for(const chapter of ["boss-finale","unknown",undefined]){
    assert.equal(collectionPlayfield({official:true,chapter}),null);
  }
});

test("reconstructed replays can find official art, but imported tracks stay on stock art",()=>{
  const song={id:"dog-force",official:true,chapter:"dog-campaign"};
  assert.equal(collectionPlayfield({id:song.id},[song])?.chapter,song.chapter);
  assert.equal(collectionPlayfield({id:song.id,official:false},[song]),null);
  assert.equal(collectionPlayfield({id:"my-track",chapter:song.chapter},[song]),null);
});
