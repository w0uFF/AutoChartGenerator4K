import {test} from 'node:test';
import assert from 'node:assert/strict';
import {highwayThemes,themeId,laneBoundaries,stageHighwayTheme,DEFAULT_THEME} from './highway-themes.mjs';
import {BUILTIN_HIGHWAY_SKINS} from '../runtime/stage-highway-catalog.mjs';

test('WuffHero lists the same six always-available Wuffmania4K surface presets',()=>{
  assert.equal(highwayThemes.length,6);
  assert.deepEqual(highwayThemes.map(x=>x.id),Object.keys(BUILTIN_HIGHWAY_SKINS));
  assert.equal(themeId('starter-signal'),DEFAULT_THEME);
  assert.equal(themeId('__proto__'),DEFAULT_THEME);
});
test('five-lane geometry places its four divisions at fifths, not fourths',()=>{
  assert.deepEqual(laneBoundaries(5),[0,.2,.4,.6,.8,1]);
  assert.deepEqual(laneBoundaries(4),[0,.25,.5,.75,1]);
});
test('Grid and Deco generate distinct native five-lane textures and never load the four-lane image',()=>{
  const canvasFields={createLinearGradient:()=>({addColorStop(){}}),beginPath(){},moveTo(){},lineTo(){},stroke(){}};
  const doc={createElement(){
    const fills=[];
    const canvas={fills,getContext:()=>({...canvasFields,fillRect:(...args)=>fills.push(args)})};
    return canvas;
  }};
  for(const id of ['signal-grid','velvet-deco']){
    const {deck}=stageHighwayTheme(id,5,doc);
    assert.deepEqual(deck.fills.filter(([x,y,width,h])=>x>20&&x<480&&y===0&&width===2&&h===768).map(([x])=>x+1),[100,200,300,400]);
    assert.equal(stageHighwayTheme(id,5,doc).deck,deck);
  }
  assert.notEqual(stageHighwayTheme('signal-grid',5,doc).deck,stageHighwayTheme('velvet-deco',5,doc).deck);
});
