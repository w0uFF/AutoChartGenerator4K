import test from 'node:test';
import assert from 'node:assert/strict';
import {APPEARANCE_PRESETS,appearancePreset,matchAppearancePreset} from '../src/appearance-presets.js';
import {HIGHWAY_SKINS} from '../src/highway-skin.js';
test('every starter appearance has a matching existing highway and separate visual slots',()=>{
 assert.ok(APPEARANCE_PRESETS.length>=4);
 for(const row of APPEARANCE_PRESETS){
  assert.ok(HIGHWAY_SKINS[row.highway]);assert.equal(appearancePreset(row.id),row);
  assert.equal(matchAppearancePreset(row),row.id);
  assert.equal(matchAppearancePreset({...row,hud:'original'}),'');
  assert.equal(matchAppearancePreset({...row,notes:'osu-custom'}),'');
  assert.equal(matchAppearancePreset({...row,highway:'classic-copper'}),'');
 }
 assert.equal(appearancePreset('invalid'),null);
});
