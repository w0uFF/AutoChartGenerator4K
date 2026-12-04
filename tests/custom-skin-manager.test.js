import test from 'node:test';
import assert from 'node:assert/strict';
import {isLocalSkinId,removeManiaSkins,removeManiaSkin} from '../src/mania-skin.js';
import {fallbackRemovedSkinSettings,removableSkinRows} from '../src/custom-skin-manager.js';

const osu='osu-'+'a'.repeat(32),wb='wb-'+'b'.repeat(32),forged='wb-'+'f'.repeat(32);
test('managing local skins excludes built-ins, campaign rewards, malformed and nonlocal entries',()=>{
 assert.deepEqual(removableSkinRows([{id:osu,name:'A',local:true},{id:wb,name:'B',local:true},{id:'arrow-neon',name:'Base',local:true},
  {id:'copper-signal',name:'Campaign',local:true},{id:'wb-user',name:'Malformed',local:true},{id:forged,name:'Nonlocal',local:false}]),
 [{id:osu,name:'A'},{id:wb,name:'B'}]);
 assert.equal(isLocalSkinId(osu),true);assert.equal(isLocalSkinId('wb-'+'z'.repeat(32)),false);
});
test('unsafe deletion keys never even open storage',async()=>{
 assert.deepEqual(await removeManiaSkins(['arrow-neon','copper-signal','wb-nope']),[]);
 assert.equal(await removeManiaSkin('original'),false);
});
test('removal falls back only exact persisted role references, preserving unrelated data',()=>{
 const old={skinId:osu,hudId:'vinyl-gold',gameplayBackgroundSkin:wb,replay:{appearance:{notes:osu}},inputOverlay:true};
 assert.equal(fallbackRemovedSkinSettings(old,[osu,wb]),true);
 assert.deepEqual(old,{skinId:'arrow-neon',hudId:'vinyl-gold',gameplayBackgroundSkin:'default',replay:{appearance:{notes:osu}},inputOverlay:true});
 assert.equal(fallbackRemovedSkinSettings(old,[osu,wb]),false);
});
