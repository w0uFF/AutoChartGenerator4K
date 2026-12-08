import test from "node:test";
import assert from "node:assert/strict";
import {openingTrack, menuMusicNeighbor} from "./menu-music-order.mjs";

const [a,b,c,dead,dog]=["a","b","c","dead","dog-force"].map(id=>({id,previewUnavailable:id==="dead"}));
const library=[a,b,c,dead,dog];
test("Dog Force always opens a fresh session",()=>{
  assert.equal(openingTrack(library),dog);
  assert.equal(openingTrack([dead,c]),c);
});
test("before Free Play, random skips the current and unplayable tracks",()=>{
  const state={current:dog,direction:1,library,freeVisited:false};
  assert.equal(menuMusicNeighbor({...state,random:()=>0}),a);
  assert.equal(menuMusicNeighbor({...state,random:()=>.99}),c);
});
test("after the first Free Play visit, follow its filtered order and wrap",()=>{
  const state={direction:1,library,ordered:[c,a,b],freeVisited:true};
  assert.equal(menuMusicNeighbor({...state,current:c}),a);
  assert.equal(menuMusicNeighbor({...state,current:b}),c);
  assert.equal(menuMusicNeighbor({...state,current:c,direction:-1}),b);
  assert.equal(menuMusicNeighbor({...state,current:dog}),c);
});
test("repeat a one-song list, but skip unplayable songs",()=>{
  assert.equal(menuMusicNeighbor({current:a,direction:1,library,ordered:[a,dead],freeVisited:true,repeatSingle:true}),a);
  assert.equal(menuMusicNeighbor({current:a,direction:1,library,ordered:[a,dead],freeVisited:true}),null);
});
