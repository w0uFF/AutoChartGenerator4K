import test from 'node:test';
import assert from 'node:assert/strict';
import {LIBRARY_PAGE_SIZE,LIBRARY_PAGE_SIZES,libraryPage,normalizeLibraryPageSize} from '../runtime/free-library-pages.mjs';

test('song lists offer four sizes and retain 30 as the default',()=>{
  assert.equal(LIBRARY_PAGE_SIZE,30);
  assert.deepEqual(LIBRARY_PAGE_SIZES,[10,30,50,90]);
  for(const size of LIBRARY_PAGE_SIZES)assert.equal(normalizeLibraryPageSize(String(size)),size);
  for(const size of [undefined,null,"",9,91,50.5])assert.equal(normalizeLibraryPageSize(size),30);
});

test('changing page size can preserve the first song from the old page',()=>{
  const rows=Array.from({length:128},(_,id)=>({track:{id}}));
  const before=libraryPage(rows,3,null,30);
  const after=libraryPage(rows,3,before.rows[0].track.id,10);
  assert.equal(before.start,60);
  assert.equal(after.page,7);
  assert.equal(after.rows[0],before.rows[0]);
  assert.equal(libraryPage(rows,99,null,90).rows.length,38);
});
