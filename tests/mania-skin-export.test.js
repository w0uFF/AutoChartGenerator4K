import {test} from 'node:test';
import assert from 'node:assert/strict';
import {composeManiaSkin,exportManiaSkin,maniaSpriteGeometry,storeZip} from '../src/mania-skin-export.js';

function localFiles(bytes){
 const result=new Map(),d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const str=new TextDecoder();
 let p=0;
 while(d.getUint32(p,true)===0x04034b50){
  assert.equal(d.getUint16(p+8,true),0);
  const size=d.getUint32(p+18,true),nameLength=d.getUint16(p+26,true),end=p+30+nameLength+d.getUint16(p+28,true);
  result.set(str.decode(bytes.subarray(p+30,p+30+nameLength)),bytes.subarray(end,end+size));p=end+size;
 }
 assert.equal(d.getUint32(p,true),0x02014b50);
 const end=bytes.length-22;
 assert.equal(d.getUint32(end,true),0x06054b50);
 assert.equal(d.getUint16(end+10,true),result.size);
 assert.equal(d.getUint32(end+16,true),p);
 return result;
}
const pngData=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAIAAAUAAen63NgAAAAASUVORK5CYII=','base64'));
function fakeCanvas(){
 const c={width:4,height:4,convertToBlob:async()=>new Blob([pngData],{type:'image/png'})};
 c.getContext=()=>({drawImage(...args){c.drawn=args[0]},scale(){},translate(){},fillRect(){},getImageData(){return {data:new Uint8ClampedArray([255,25,100,255,255,255,255,255])}},putImageData(img){c.tint=img.data}});
 return c;
}
function skin(){
 const s={name:'Arrow Neon',colors:['#ff39ba','#22c8ff','#85ef31','#ffad25'],sprites:{},judgments:{Marvelous:'top',Miss:'zero'},hold:{}};
 for(const role of ['tap','head','body','tail','idle','pressed','splash']){
  const where=['head','body','tail'].includes(role)?s.hold:s;
  where[role]=[0,1,2,3].map(i=>{const key=role+i;s.sprites[key]=fakeCanvas();return key});
 }
 s.sprites.top=fakeCanvas();s.sprites.zero=fakeCanvas();return s;
}
test('zip writes matching CRC32, local entries and a checked central directory',()=>{
 const bytes=storeZip([['test.txt',new TextEncoder().encode('123456789')]]);
 assert.equal(new DataView(bytes.buffer).getUint32(14,true),0xcbf43926);
 assert.equal(new TextDecoder().decode(localFiles(bytes).get('test.txt')),'123456789');
 assert.throws(()=>storeZip([['../bad',pngData]]),/Invalid ZIP entry/);
 assert.throws(()=>storeZip([['same',pngData],['SAME',pngData]]),/Duplicate/);
});
test('OSK keeps each lane identity, maps hold pieces and can use independent judgements',async()=>{
 const shape=skin();
 const hud={judgments:{Good:'other'},sprites:{other:fakeCanvas()}};
 const doc=globalThis.document;globalThis.document={createElement:()=>fakeCanvas()};
 try{
 const {blob,filename}=await exportManiaSkin(shape,{name:'Circuit / ZIP\nKeys: 8',author:'A\n[Mania]',hudSkin:hud});
 assert.equal(filename,'Circuit-ZIP-Keys-8.osk');
 const files=localFiles(new Uint8Array(await blob.arrayBuffer()));
 const ini=new TextDecoder().decode(files.get('skin.ini'));
 assert.equal(ini.match(/^\[Mania\]$/gm).length,1);
 assert.match(ini,/^Keys: 4\r?$/m);
 assert.match(ini,/^NoteBodyStyle: 0\r?$/m);
 assert.match(ini,/^WidthForNoteHeightScale: 44\r?$/m);
 assert.doesNotMatch(ini,/^Keys: 8/m);
 for(let i=0;i<4;i++)for(const [field,role] of [['NoteImage','tap'],['NoteImage:H','head'],['NoteImage:L','body'],['NoteImage:T','tail'],['KeyImage','idle'],['KeyImage:D','pressed']]){
  const [key,suffix='']=field.split(':');
  assert.match(ini,new RegExp(`^${key}${i}${suffix}: pulsefour-${role}-${i}\\r?$`,'m'));
  for(const scale of ['', '@2x'])assert.deepEqual(files.get(`pulsefour-${role}-${i}${scale}.png`),pngData);
 }
 assert.match(ini,/^Hit100: mania-hit100\r?$/m);
 assert.deepEqual(files.get('mania-hit100.png'),pngData);
 assert.equal(files.has('mania-hit300g.png'),false);
 assert.equal(files.size,55);
 }finally{if(doc===undefined)delete globalThis.document;else globalThis.document=doc;}
});
test('template recolors a lane without mutating the base and replaces one explicit sprite',()=>{
 const doc=globalThis.document;globalThis.document={createElement:()=>fakeCanvas()};
 try{
  const base=skin(),replacement=fakeCanvas();
  const result=composeManiaSkin(base,{colors:['#22ff22','#22c8ff','#85ef31','#ffad25'],assets:{tail:[null,replacement]}});
  assert.equal(result.colors[0],'#22ff22');
  assert.equal(base.colors[0],'#ff39ba');
  const tinted=result.sprites[result.tap[0]];
  assert.deepEqual([...tinted.tint.slice(0,4)],[56,255,56,255]);
  assert.deepEqual([...tinted.tint.slice(4)],[255,255,255,255]);
  assert.equal(result.sprites[result.hold.tail[1]].drawn,replacement);
  assert.equal(result.sprites[result.tap[1]],base.sprites[base.tap[1]]);
  assert.notEqual(result.hold,base.hold);
 }finally{if(doc===undefined)delete globalThis.document;else globalThis.document=doc;}
});

test('mania geometry anchors actual sized receptors at hit and preserves hold widths',()=>{
 const shape={noteScale:.92,noteAspect:1};
 const lane={width:147,height:148};
 const tap=maniaSpriteGeometry(shape,'tap',lane);
 const idle=maniaSpriteGeometry(shape,'idle',lane);
 const body=maniaSpriteGeometry(shape,'body',{width:121,height:64});
 const tail=maniaSpriteGeometry(shape,'tail',{width:142,height:98});
 assert.deepEqual(tap,{width:40,height:40,x:2,y:0,canvasWidth:44,canvasHeight:40});
 assert.equal(idle.height,tap.height);
 assert.equal(480-idle.canvasHeight+idle.y+idle.height,402);
 assert.equal(idle.canvasWidth,tap.canvasWidth);
 assert.equal(body.width,21);
 assert.equal(tail.width,24);
 assert.equal(tail.height,17);
 assert.equal(tail.flip,true);
 const judgment=maniaSpriteGeometry(shape,'judge',{width:427,height:96});
 assert.deepEqual([judgment.width,judgment.height],[108,24]);
 const bar=maniaSpriteGeometry({noteScale:.84,noteAspect:4},'tap',{width:192,height:48});
 assert.deepEqual([bar.width,bar.height],[37,9]);
});

test('lazer scales intrinsic key height and judgment textures, not width-fitted notes',()=>{
 const shape={noteScale:.92,noteAspect:1},key={width:147,height:148};
 assert.deepEqual(maniaSpriteGeometry(shape,'tap',key,'lazer'),maniaSpriteGeometry(shape,'tap',key));
 const idle=maniaSpriteGeometry(shape,'idle',key,'lazer');
 assert.deepEqual([idle.canvasWidth,idle.canvasHeight,idle.width,idle.height],[44,189,40,64]);
 assert.ok(Math.abs((768-idle.canvasHeight+idle.height)-402*1.6)<=.5);
 const judge=maniaSpriteGeometry(shape,'judge',{width:427,height:96},'lazer');
 assert.deepEqual([judge.width,judge.height],[173,39]);
 assert.throws(()=>maniaSpriteGeometry(shape,'tap',key,'other'),/Choose osu/);
});
test('explicit client names distinguish imports; default API keeps its filename',async()=>{
 const doc=globalThis.document;globalThis.document={createElement:()=>fakeCanvas()};
 try{
  for(const [target,filename,label] of [['stable','Arrow-Neon-stable.osk','osu!stable'],['lazer','Arrow-Neon-lazer.osk','osu!lazer']]){
   const result=await exportManiaSkin(skin(),{target});
   assert.equal(result.filename,filename);
   const ini=new TextDecoder().decode(localFiles(new Uint8Array(await result.blob.arrayBuffer())).get('skin.ini'));
   assert.ok(ini.includes(`Name: Arrow Neon (${label})\r\n`));
  }
  assert.equal((await exportManiaSkin(skin())).filename,'Arrow-Neon.osk');
 }finally{if(doc===undefined)delete globalThis.document;else globalThis.document=doc;}
});
