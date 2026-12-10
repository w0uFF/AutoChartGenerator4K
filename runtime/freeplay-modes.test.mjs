import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FREE_PLAY_MODES,readFreePlayMode,saveFreePlayMode,freePlayMode} from './freeplay-modes.mjs';

test('all selectable modes round-trip in the same session, without leaking to another session',()=>{
  const make=()=>{const entries=new Map();return {getItem:key=>entries.get(key),setItem:(key,value)=>entries.set(key,value)}};
  const first=make(),second=make();
  for(const mode of FREE_PLAY_MODES){
    assert.equal(saveFreePlayMode(first,mode.id),mode.id);
    assert.equal(readFreePlayMode(first),mode.id);
    assert.equal(readFreePlayMode(second),'pulsefour');
  }
});
test('unknown modes and storage denial fall back without blocking navigation',()=>{
  const blocked={getItem(){throw Error()},setItem(){throw Error()}};
  assert.equal(freePlayMode('wuffmania5k'),'pulsefour');
  assert.equal(readFreePlayMode(blocked),'pulsefour');
  assert.equal(saveFreePlayMode(blocked,'wuffhero'),'wuffhero');
});

test('campaign only reuses modes with a campaign build, and fresh tabs have no explicit selection',async()=>{
  const { entryAcceptsMode,readRememberedGameMode }=await import('./freeplay-modes.mjs');
  assert.equal(readRememberedGameMode({getItem:()=>null}),null);
  assert.equal(entryAcceptsMode('free',null),false);
  assert.equal(entryAcceptsMode('free','wuffhero'),true);
  assert.equal(entryAcceptsMode('campaign','wuffhero'),true);
  assert.equal(entryAcceptsMode('campaign','kibble-run'),true);
  assert.equal(entryAcceptsMode('campaign-collections','kibble-run'),true);
  assert.equal(entryAcceptsMode('campaign-rivals','kibble-run'),false);
  assert.equal(entryAcceptsMode('campaign-rivals','pulsefour'),true);
  assert.equal(entryAcceptsMode('campaign-rivals','wuffhero'),true);
  assert.equal(entryAcceptsMode('unknown','pulsefour'),false);
  assert.equal(entryAcceptsMode('campaign','pulsefour'),true);
});
