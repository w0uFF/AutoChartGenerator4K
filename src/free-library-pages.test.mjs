import { test } from "node:test";
import assert from "node:assert/strict";
import { libraryPage, libraryPageLabels, normalizeLibraryPageSize } from "../runtime/free-library-pages.mjs";
const songs = Array.from({length:2009},(_,i)=>({track:{id:"song-"+i}}));
test("large lists expose bounded views and keep input order",()=>{
 const third=libraryPage(songs,3);
 assert.deepEqual([third.page,third.count,third.start,third.rows.length],[3,67,60,30]);
 assert.equal(third.rows[0].track.id,"song-60");
 assert.equal(songs.length,2009);
});
test("last page clamps after deletion, filtered library shrink or no results",()=>{
 assert.equal(libraryPage(songs,89).rows.length,29);
 assert.equal(libraryPage(songs.slice(0,40),89).page,2);
 assert.equal(libraryPage([],2).page,1);
});
test("explicit reveal opens selected song page without clearing filters",()=>{
 assert.equal(libraryPage(songs,1,"song-603").page,21);
 assert.equal(libraryPage(songs.slice(0,4),1,"song-603").page,1);
});
test("controls remain bounded, with first, last and current reachable",()=>{
 for(let page=1;page<=67;page++){
  const labels=libraryPageLabels(page,67);
  assert.ok(labels.includes(1)&&labels.includes(page)&&labels.includes(67));
  assert.ok(labels.length<=7);
 }
 assert.deepEqual(libraryPageLabels(2,3),[1,2,3]);
});

test("changing from 30 to 50 can anchor the first old row and no All option exists",()=>{
 const old=libraryPage(songs,9);
 const next=libraryPage(songs,old.page,old.rows[0].track.id,normalizeLibraryPageSize("50"));
 assert.equal(next.page,5);
 assert.equal(next.rows.length,50);
 assert.ok(next.rows.includes(old.rows[0]));
 assert.equal(normalizeLibraryPageSize("all"),30);
});
