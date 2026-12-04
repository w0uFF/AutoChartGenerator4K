import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_BACKGROUND,normalizeBackgroundSkin,normalizeBackgroundOverrides,resolveGameplayBackground} from '../src/gameplay-background.js';
import {normalizeReplayAppearance} from '../src/replay-appearance.js';

test('background preference is independent of notes and HUD; replay stores safe art identity only',()=>{
 const id='a'.repeat(64),base={notes:'arrow-neon',hud:'classic-bars',hallway:'dim'};
 assert.equal(normalizeBackgroundSkin('<img src=x>'),DEFAULT_BACKGROUND);
 assert.deepEqual(normalizeBackgroundOverrides({default:id,'arrow-neon':id,trap:'blob:example'}),{default:id,'arrow-neon':id});
 const appearance=normalizeReplayAppearance({...base,backgroundSkin:'arrow-neon',backgroundId:id});
 assert.equal(appearance.hud,'classic-bars');assert.equal(appearance.backgroundId,id);assert.equal(appearance.backgroundSkin,'arrow-neon');
 assert.equal(normalizeReplayAppearance({...base,backgroundSkin:'default',backgroundId:'https://test/'}).backgroundId,undefined);
 assert.ok(!('backgroundId' in normalizeReplayAppearance(base)));
});

test('missing local art falls back safely; hallway off does not load an image',async()=>{
 let calls=0;
 const loader=async()=>{calls++;return {background:'https://example.test/stock.webp'};};
 assert.equal((await resolveGameplayBackground({hallway:'off',backgroundSkin:'arrow-neon'},loader)).url,null);
 assert.equal(calls,0);
 assert.equal((await resolveGameplayBackground({backgroundSkin:'arrow-neon',backgroundId:'a'.repeat(64)},loader)).url,'https://example.test/stock.webp');
 assert.equal((await resolveGameplayBackground({backgroundSkin:'arrow-neon'},async()=>{throw Error();})).url,null);
});
