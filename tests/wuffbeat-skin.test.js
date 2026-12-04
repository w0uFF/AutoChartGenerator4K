import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectWuffBeatSkin} from '../src/wuffbeat-skin.js';
import {storeZip} from '../src/mania-skin-export.js';

const manifest={format:'wuffbeat-4k-skin',schema:1,name:'Test skin',hasHud:false,colors:['#abcdef','#abcdef','#abcdef','#abcdef'],noteScale:.83,noteAspect:2.1};
const encoder=new TextEncoder();
const png=(width,height)=>{
 const data=new Uint8Array(24),view=new DataView(data.buffer);
 for(const [offset,value] of [[0,0x89504e47],[4,0x0d0a1a0a],[8,13],[12,0x49484452],[16,width],[20,height]])view.setUint32(offset,value);
 return data;
};
const defaultEntries=()=>{
 const prefix=['tap','idle','pressed','splash','head','body','tail'];
 return prefix.flatMap(role=>Array.from({length:4},(_,i)=>[role+i+'.png',png(10,20)]));
};
const pack=(m=manifest,entries=defaultEntries())=>new Blob([storeZip([['wuffbeat-skin.json',encoder.encode(JSON.stringify(m))],...entries])]);
test('normalized WuffBeat archive keeps metadata, notes and hold sprite roles',async()=>{
 const items=defaultEntries();
 const entry=['body0.png',png(160,512)];
 items[items.findIndex(v=>v[0]===entry[0])]=entry;
 const skin=await inspectWuffBeatSkin(pack(manifest,items));
 assert.match(skin.id,/^wb-[a-f0-9]{32}$/);
 assert.equal(skin.noteAspect,2.1);assert.equal(skin.noteScale,.83);
 assert.equal(skin.hasHud,false);assert.deepEqual(skin.hud,{});
 assert.deepEqual(skin.images[skin.hold.body[0]].dimensions,{width:160,height:512});
 assert.equal(skin.id,(await inspectWuffBeatSkin(pack(manifest,items))).id);
});
test('rejects altered schema, malformed colors, unexpected or missing graphics',async()=>{
 await assert.rejects(inspectWuffBeatSkin(pack({...manifest,schema:2})),/invalid or unsupported/);
 await assert.rejects(inspectWuffBeatSkin(pack({...manifest,colors:['transparent']})),/invalid or unsupported/);
 await assert.rejects(inspectWuffBeatSkin(pack(manifest,[...defaultEntries(),['another.png',png(2,2)]])),/missing or unexpected/);
 await assert.rejects(inspectWuffBeatSkin(pack(manifest,defaultEntries().slice(1))),/missing or unexpected/);
});
test('enforces input/header limits before decoding any sprite',async()=>{
 await assert.rejects(inspectWuffBeatSkin({size:25*1024*1024,arrayBuffer(){throw Error('must not read');}}),/24 MiB/);
 const images=defaultEntries();images[0][1]=png(900,20);
 await assert.rejects(inspectWuffBeatSkin(pack(manifest,images)),/512 × 512/);
 images[0][1]=new Uint8Array(24);
 await assert.rejects(inspectWuffBeatSkin(pack(manifest,images)),/valid PNG/);
});

test('v2 native skin carries an optional bounded background while v1 still parses',async()=>{
 const webp=(w,h)=>new Uint8Array([
  82,73,70,70, 22,0,0,0, 87,69,66,80, 86,80,56,88, 10,0,0,0,
  0,0,0,0, (w-1)&255,(w-1)>>8,0, (h-1)&255,(h-1)>>8,0
 ]);
 const background='gameplay-background.webp',m={...manifest,schema:2,background};
 const entries=[...defaultEntries(),[background,webp(1280,720)]];
 const parsed=await inspectWuffBeatSkin(pack(m,entries));
 assert.equal(parsed.gameplayBackground.type,'image/webp');
 assert.deepEqual(new Uint8Array(await parsed.gameplayBackground.arrayBuffer()),webp(1280,720));
 assert.equal((await inspectWuffBeatSkin(pack(manifest))).gameplayBackground,undefined);
 await assert.rejects(inspectWuffBeatSkin(pack(manifest,entries)),/missing or unexpected/);
 await assert.rejects(inspectWuffBeatSkin(pack(m,[...defaultEntries(),[background,webp(1281,720)]])),/invalid or too large/);
 await assert.rejects(inspectWuffBeatSkin(pack(m,[...defaultEntries(),[background,png(640,480)]])),/invalid or too large/);
});
