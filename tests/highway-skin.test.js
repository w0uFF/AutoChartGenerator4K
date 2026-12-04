import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSIC_HIGHWAY,DEFAULT_HIGHWAY,FOUNDRY_HIGHWAY,HIGHWAY_SKINS,graphiteDeckArt,highwayDeckArt,highwayPalette,normalizeHighwaySkin,replayHighwaySkin,paintLaneSurface,paintLaneHit} from '../src/highway-skin.js';
import {normalizeReplayAppearance} from '../src/replay-appearance.js';

test('new defaults and old replay snapshots keep independent lane choices',()=>{
 assert.equal(normalizeHighwaySkin(undefined),DEFAULT_HIGHWAY);
 assert.equal(normalizeHighwaySkin('__proto__'),DEFAULT_HIGHWAY);
 assert.equal(replayHighwaySkin(normalizeReplayAppearance({notes:'arrow-neon',hud:'minimal'})),CLASSIC_HIGHWAY);
 const replay=normalizeReplayAppearance({notes:'arrow-neon',hud:'minimal',highwaySkin:'midnight-slate',backgroundSkin:'red-skin',backgroundId:'a'.repeat(64),hallway:'off'});
 assert.equal(replayHighwaySkin(replay),'midnight-slate');
 assert.equal(replay.backgroundSkin,'red-skin');
 assert.equal(replay.hallway,'off');
 assert.notEqual(highwayPalette(CLASSIC_HIGHWAY,{skinned:true}),highwayPalette(CLASSIC_HIGHWAY,{projected:true}));
});

test('native, skinned, and projected defaults share one distinct palette per highway',()=>{
 for(const id of Object.keys(HIGHWAY_SKINS)){
  const p=highwayPalette(id);
  assert.notEqual(p.surface[0],p.surface[1]);
  assert.notEqual(p.surface[0],p.hit);
  if(id!==CLASSIC_HIGHWAY)assert.equal(p,highwayPalette(id,{skinned:true,projected:true}));
 }
 const ops=[],ctx={fillRect(...box){ops.push([this.fillStyle,this.globalAlpha,...box]);}};
 const p=paintLaneSurface(ctx,{closest:()=>({dataset:{highwaySkin:DEFAULT_HIGHWAY}})},400,500,[false,false,true,false],['red','yellow','green','blue']);
 paintLaneHit(ctx,p,400,410);
 assert.deepEqual(ops.filter(row=>row[4]===100).map(row=>row[0]),[p.surface[0],p.surface[1],p.surface[2],p.surface[1]]);
 assert.deepEqual(ops.at(-1),[p.hit,p.hitAlpha,0,410,400,1]);
 assert.equal(ctx.globalAlpha,1);
});

test('Foundry generates one cached material per projection without touching alternate styles',()=>{
 const stamps=[];
 const gradient={addColorStop(){}};
 const ctx={createLinearGradient:()=>gradient,fillRect(...args){stamps.push(args);},beginPath(){},moveTo(){},lineTo(){},closePath(){},save(){},clip(){},restore(){}};
 const doc={createElement:()=>({getContext:()=>ctx})};
 const level=graphiteDeckArt(doc),draws=stamps.length;
 assert.equal(level.width,288);
 assert.equal(level.height,512);
 assert.ok(draws>100);
 assert.equal(graphiteDeckArt(doc),level);
 assert.equal(stamps.length,draws);
 assert.notEqual(graphiteDeckArt(doc,true),level);
 assert.equal(highwayDeckArt(FOUNDRY_HIGHWAY,doc),level);
 for(const legacy of [DEFAULT_HIGHWAY,CLASSIC_HIGHWAY,'midnight-slate'])assert.equal(highwayDeckArt(legacy,doc),null);
});
