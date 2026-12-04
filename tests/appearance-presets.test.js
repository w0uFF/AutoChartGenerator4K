import test from 'node:test';
import assert from 'node:assert/strict';
import {APPEARANCE_PRESETS,appearancePreset,matchAppearancePreset,initialSkinSettings} from '../src/appearance-presets.js';
import {HIGHWAY_SKINS} from '../src/highway-skin.js';
test('every starter appearance has a matching existing highway and separate visual slots',()=>{
 assert.ok(APPEARANCE_PRESETS.length>=4);
 for(const row of APPEARANCE_PRESETS){
  assert.ok(HIGHWAY_SKINS[row.highway]);assert.equal(appearancePreset(row.id),row);
  assert.equal(matchAppearancePreset(row),row.id);
  assert.equal(matchAppearancePreset({...row,hud:'original'}),'');
  assert.equal(matchAppearancePreset({...row,notes:'osu-custom'}),'');
  assert.equal(matchAppearancePreset({...row,background:'manual-other'}),'');
  assert.equal(matchAppearancePreset({...row,highway:'classic-copper'}),'');
 }
 assert.equal(appearancePreset('invalid'),null);
});

test('new profiles use the entire Prism starter preset but existing choices keep their previous values',()=>{
 assert.deepEqual(initialSkinSettings(undefined),{skinId:'ethereal-prism',hudId:'ethereal-prism',highwaySkin:'graphite-foundry',gameplayBackgroundSkin:'ethereal-prism'});
 assert.deepEqual(initialSkinSettings({},true),{skinId:'arrow-neon',hudId:'arrow-neon',highwaySkin:'graphite-copper',gameplayBackgroundSkin:'default'});
 assert.deepEqual(initialSkinSettings({skinId:'ember-glyph'},true),{skinId:'ember-glyph',hudId:'ember-glyph',highwaySkin:'graphite-copper',gameplayBackgroundSkin:'default'});
 assert.deepEqual(initialSkinSettings({skinId:'ember-glyph',hudId:'glass-circuit',highwaySkin:'velvet-deco'},true),
  {skinId:'ember-glyph',hudId:'glass-circuit',highwaySkin:'velvet-deco',gameplayBackgroundSkin:'default'});
});
