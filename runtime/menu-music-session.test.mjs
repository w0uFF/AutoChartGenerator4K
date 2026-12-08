import {test} from "node:test";
import assert from "node:assert/strict";
import {MENU_MUSIC_SESSION_MS,readMenuMusicSession,saveMenuMusicSession,menuMusicSessionTrack} from "./menu-music-session.mjs";

test("the last reader track survives a new document for less than 30 minutes",()=>{
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const at=3000000,key="reader:/";
 saveMenuMusicSession(storage,key,"custom-favourite",at);
 assert.equal(readMenuMusicSession(storage,key,at+MENU_MUSIC_SESSION_MS-1),"custom-favourite");
 assert.equal(readMenuMusicSession(storage,key,at+MENU_MUSIC_SESSION_MS),null);
 assert.equal(readMenuMusicSession(storage,key,at-1),null);
 assert.equal(readMenuMusicSession(storage,"reader:/beta/",at+1),null);
});
test("blocked storage, missing tracks and invalid history are harmless",()=>{
 const blocked={getItem(){throw Error("blocked");},setItem(){throw Error("blocked");}};
 assert.equal(readMenuMusicSession(blocked,"reader"),null);
 assert.doesNotThrow(()=>saveMenuMusicSession(blocked,"reader","track"));
 assert.equal(readMenuMusicSession({getItem:()=>"{not JSON"},"reader"),null);
 const song={id:"dog-force"};
 assert.equal(menuMusicSessionTrack([song],"dog-force"),song);
 assert.equal(menuMusicSessionTrack([song],"removed"),null);
 assert.equal(menuMusicSessionTrack([{id:"partial",previewUnavailable:true}],"partial"),null);
});
