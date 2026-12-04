import {inspectWuffBeatSkin,materializeWuffBeatSkin} from './wuffbeat-skin.js';
import {listSkinZip,normalizedSkinPath} from './zip-skin.js';
const MAX_SPRITE=8*1024*1024,MAX_TOTAL=24*1024*1024,MAX_INI=128*1024;
const MAX_DIMENSION=8192,MAX_PIXELS=18*1024*1024,MAX_TOTAL_PIXELS=48*1024*1024;
const MAX_HOLD_STRIP_HEIGHT=32768,MAX_HOLD_STRIP_WIDTH=1024;
const LEGACY_DIMENSION=4096,LEGACY_PIXELS=8*1024*1024,RESIZED_DIMENSION=768;
const LANES=[1,2,2,1], COLORS=['#77ddf7','#a59bff','#a59bff','#77ddf7'];
const JUDGMENTS={Marvelous:'300g',Perfect:'300',Great:'200',Good:'100',Bad:'50',Miss:'0'};
const cache=new Map();
const labels={...JUDGMENTS,combo:'Combo',score:'Score'};
const DB_NAME='pulse-four-skins-v1:'+new URL('../',import.meta.url).pathname;
export const isLocalSkinId=id=>typeof id==='string'&&/^(?:osu|wb)-[0-9a-f]{32}$/.test(id);
let cacheUpdates;
if(typeof window!=='undefined'&&typeof BroadcastChannel==='function'){
 try{
  cacheUpdates=new BroadcastChannel(DB_NAME+':cache');
  cacheUpdates.onmessage=({data})=>{
   if(data?.kind==='removed'&&Array.isArray(data.ids))for(const id of data.ids)if(isLocalSkinId(id))cache.delete(id);
  };
 }catch{}
}
const beforeSlash=(s)=>s.replace(/\s+\/\/.*$/,'').trim().replace(/^"(.*)"$/,'$1');
const encoder=new TextEncoder();
const utf8=new TextDecoder();

export function parseManiaConfig(data){
 const ini=typeof data==='string'?data:new TextDecoder(data[0]===255&&data[1]===254?'utf-16le':data[0]===254&&data[1]===255?'utf-16be':'utf-8').decode(data);
 const mania=[],general=new Map();
 let section=null;
 for(const raw of ini.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const line=raw.trim();
  if(!line||line.startsWith('//')||line.startsWith(';'))continue;
  const header=line.match(/^\[([^\]]+)\]/);
  if(header){
   const h=header[1].trim().toLowerCase();
   if(h==='mania'){section=new Map();mania.push(section);}
   else section=h==='general'?general:null;
   continue;
  }
  const i=line.indexOf(':');
  if(i>=0&&section)section.set(line.slice(0,i).trim().toLowerCase(),beforeSlash(line.slice(i+1)));
 }
 return {general,mania:mania.find(section=>Number(section.get('keys'))===4)??new Map()};
}

function folderEntries(input){
 const files=new Map();
 for(const file of input){
  const path=normalizedSkinPath(file.webkitRelativePath||file.name);
  if(!path||!/\.(?:png|ini)$/i.test(path))continue;
  if(files.size>=12000)throw Error('The skin folder contains too many files.');
  if(files.has(path))throw Error('Duplicate file name in skin folder: '+path);
  files.set(path,{size:file.size,read:async limit=>{
   if(file.size>limit)throw Error('A skin asset is too large.');
   return new Uint8Array(await file.arrayBuffer());
  }});
 }
 return files;
}

function assetCandidates(name){
 if(!name)return [];
 const stem=normalizedSkinPath(name);
 if(!stem||!stem.trim())return [];
 const path=stem.replace(/\.png$/,'');
 return [...new Set([path+'@2x.png',path+'.png',path+'-0@2x.png',path+'-0.png'])];
}
function maybeColor(value,fallback){
 const n=value?.split(',').slice(0,3).map(v=>Number(v.trim()));
 return n?.length===3&&n.every(v=>Number.isInteger(v)&&v>=0&&v<=255)?'#'+n.map(v=>v.toString(16).padStart(2,'0')).join(''):fallback;
}
class SkinImageSizeError extends Error {}
function pngDimensions(data,path,holdBody=false){
 const h=new DataView(data.buffer,data.byteOffset,data.byteLength);
 if(data.length<24||h.getUint32(0)!==0x89504e47||h.getUint32(4)!==0x0d0a1a0a||h.getUint32(8)!==13||h.getUint32(12)!==0x49484452)throw Error(`The skin asset “${path}” is not a valid PNG.`);
 const width=h.getUint32(16),height=h.getUint32(20);
 const longStrip=holdBody&&height>MAX_DIMENSION&&height<=MAX_HOLD_STRIP_HEIGHT&&width<=MAX_HOLD_STRIP_WIDTH&&height>=width*8;
 if(!width||!height||width>MAX_DIMENSION||height>MAX_DIMENSION&&!longStrip||width*height>MAX_PIXELS)
  throw new SkinImageSizeError(`The skin asset “${path}” (${width} × ${height}) exceeds the maximum supported dimensions: 8,192 px per side and 18 Mi pixels per image.`);
 return {width,height,longStrip};
}
async function compactSkinSprite(bytes,dimensions,path){
 const blob=new Blob([bytes],{type:'image/png'});
 const {width,height,longStrip}=dimensions;
 if(Math.max(width,height)<=LEGACY_DIMENSION&&width*height<=LEGACY_PIXELS)return {blob,dimensions:{width,height}};
 const scale=RESIZED_DIMENSION/Math.max(width,height);
 const w=longStrip?Math.min(width,192):Math.max(1,Math.round(width*scale));
 const h=longStrip?w*2:Math.max(1,Math.round(height*scale));
 let img;
 try{
  img=await createImageBitmap(blob,{resizeWidth:w,resizeHeight:h,resizeQuality:'high'});
  const c=canvas(w,h),ctx=c.getContext('2d');
  if(img.width!==w||img.height!==h)throw Error('Unexpected image dimensions after resizing');
  ctx.drawImage(img,0,0);
  const baked=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
  if(!baked)throw Error('Image encoding failed');
  return {blob:baked,dimensions:{width:w,height:h}};
 }catch{
  throw Error(`Could not resize the skin asset “${path}” (${width} × ${height}). Try a smaller PNG.`);
 }finally{img?.close();}
}
function bytesHex(bytes){return Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');}
const sha=async data=>bytesHex(new Uint8Array(await crypto.subtle.digest('SHA-256',data)));
const archiveName=file=>String(file.name||'').replace(/\.(?:osk|zip)$/i,'');
const cleanName=s=>String(s||'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,96);

export async function inspectManiaSkin(input){
 const directBlob=input && typeof input.arrayBuffer==='function';
 const list=directBlob?[input]:Array.from(input??[]);
 if(!list.length)throw Error('Choose an .osk or .zip file, or an extracted skin folder.');
 const archive=list.length===1&&/\.(?:osk|zip)$/i.test(list[0].name||'');
 const files=archive?await listSkinZip(list[0]):folderEntries(list);
 const candidates=[...files.keys()].filter(p=>p.split('/').at(-1)==='skin.ini')
  .sort((a,b)=>a.split('/').length-b.split('/').length||a.localeCompare(b));
 if(candidates.length>1&&candidates[0].split('/').length===candidates[1].split('/').length)
  throw Error('This package contains more than one skin folder. Import one skin at a time.');
 const ini=candidates[0],root=ini?ini.slice(0,-8):'';
 const {general,mania}=ini?parseManiaConfig(await files.get(ini).read(MAX_INI)):parseManiaConfig('');
 let defaultRoot=root;
 if(!ini){
  const fallback=[...files.keys()].find(p=>/(?:^|\/)mania-note[12](?:-0)?(?:@2x)?\.png$/i.test(p));
  if(fallback)defaultRoot=fallback.slice(0,fallback.lastIndexOf('/')+1);
 }
 const name=cleanName(general.get('name'))||cleanName(archive?archiveName(list[0]):String(list[0].webkitRelativePath||'').split('/')[0])||'Imported osu!mania skin';
 const colors=LANES.map((_,lane)=>maybeColor(mania.get('colourlight'+(lane+1)),maybeColor(mania.get('colour'+(lane+1)),COLORS[lane])));
 let total=0,pixels=0;
 const images={}, hashes=[];
 const spriteIds={tap:[],idle:[],pressed:[],splash:[],hold:{head:[],body:[],tail:[]},judgments:{}};
 const loaded=new Map(), rejectedSizes=new Map();
 const choose=async(id,...options)=>{
  const holdBody=/^body[0-3]$/.test(id);
  const candidates=options.flatMap(assetCandidates).map(path=>defaultRoot+path);
  let sizeError;
  for(const path of candidates){
   if(!files.has(path))continue;
   const assetKey=holdBody?path+':hold-body':path;
   if(rejectedSizes.has(assetKey)){sizeError??=rejectedSizes.get(assetKey);continue;}
   if(!loaded.has(assetKey)){
    const entry=files.get(path);
    if(entry.size>MAX_SPRITE){
     const error=new SkinImageSizeError(`The skin asset “${path}” exceeds the 8 MiB file limit.`);
     rejectedSizes.set(assetKey,error);sizeError??=error;
     continue;
    }
    const bytes=await entry.read(MAX_SPRITE);
    let dimensions;
    try{dimensions=pngDimensions(bytes,path,holdBody);}
    catch(e){
     if(!(e instanceof SkinImageSizeError))throw e;
     rejectedSizes.set(assetKey,e);sizeError??=e;
     continue;
    }
    total+=entry.size;
    if(total>MAX_TOTAL)throw Error('Selected osu! skin images exceed 24 MiB.');
    pixels+=dimensions.width*dimensions.height;
    if(pixels>MAX_TOTAL_PIXELS)throw Error(`The selected skin images exceed the total pixel limit at “${path}”. Try smaller PNGs.`);
    loaded.set(assetKey,{...await compactSkinSprite(bytes,dimensions,path),hash:await sha(bytes)});
   }
   const entry=loaded.get(assetKey);
   images[id]={blob:entry.blob,dimensions:entry.dimensions};
   hashes.push(id+':'+entry.hash);
   return true;
  }
  if(sizeError)throw sizeError;
  return false;
 };
 let tapCount=0;
 for(let lane=0;lane<4;lane++){
  const n=LANES[lane];
  for(const [which,config,defaults] of [
   ['tap','noteimage'+lane,'mania-note'+n],
   ['idle','keyimage'+lane,'mania-key'+n],
   ['pressed','keyimage'+lane+'d','mania-key'+n+'d'],
   ['splash','lightingn','lightingN'],
   ['head','noteimage'+lane+'h','mania-note'+n+'h'],
   ['body','noteimage'+lane+'l','mania-note'+n+'l'],
   ['tail','noteimage'+lane+'t','mania-note'+n+'t']
  ]){
   const id=which+lane;
   if(await choose(id,mania.get(config),defaults)&&which==='tap')tapCount++;
   (spriteIds.hold[which]||spriteIds[which]).push(id);
  }
 }
 if(!tapCount)throw Error('No 4K osu!mania note PNGs were found. Use an osu!mania skin that includes 4K or the default mania-note1/2 images.');
 let judgmentCount=0;
 for(const [judgment,num] of Object.entries(JUDGMENTS)){
  const id='judge'+judgment;
  if(await choose(id,mania.get('hit'+num),'mania-hit'+num))judgmentCount++;
  spriteIds.judgments[judgment]=id;
 }
 const hasHud=judgmentCount>0, hud={combo:'hudCombo',score:'hudScore'};
 const id='osu-'+(await sha(encoder.encode(JSON.stringify([name,colors,hashes])))).slice(0,32);
 return {id,name,local:true,hasHud,colors,...spriteIds,hud,images};
}

function canvas(width,height){
 const c=document.createElement('canvas');
 c.width=width;c.height=height;
 return c;
}
function fit(source,width,height){
 const c=canvas(width,height), ctx=c.getContext('2d');
 const scale=Math.min(width/source.width,height/source.height);
 const w=source.width*scale,h=source.height*scale;
 ctx.drawImage(source,(width-w)/2,(height-h)/2,w,h);
 return c;
}
function mockSprite(role,colour,width,height){
 const c=canvas(width,height),cx=c.getContext('2d');
 cx.fillStyle=colour;cx.strokeStyle=colour;cx.lineWidth=Math.max(2,height*.09);
 if(role==='body')cx.fillRect(width*.12,0,width*.76,height);
 else if(role==='idle')cx.strokeRect(width*.1,height*.25,width*.8,height*.5);
 else if(role==='splash'){
  const g=cx.createRadialGradient(width*.5,height*.5,0,width*.5,height*.5,Math.min(width,height)*.5);
  g.addColorStop(0,colour);g.addColorStop(1,'#0000');cx.fillStyle=g;cx.fillRect(0,0,width,height);
 }else cx.fillRect(width*.08,height*.23,width*.84,height*.54);
 return c;
}
function mockLabel(label){
 const c=canvas(256,72),cx=c.getContext('2d');
 cx.font='bold 27px system-ui';cx.textAlign='center';cx.textBaseline='middle';
 cx.shadowColor='#080c18';cx.shadowBlur=8;cx.fillStyle='#e6edff';cx.fillText(label,128,36);
 return c;
}
async function bitmap(file){
 const img=await createImageBitmap(file.blob);
 if(img.width!==file.dimensions.width||img.height!==file.dimensions.height){img.close();throw Error('Unexpected image dimensions in skin.');}
 return img;
}
export async function materializeManiaSkin(record){
 const sprites={}, bitmaps=new Map();
 const get=async id=>{
  const file=record.images[id];
  if(!file)return null;
  if(!bitmaps.has(file.blob))bitmaps.set(file.blob,await bitmap(file));
  return bitmaps.get(file.blob);
 };
 const ratios=record.tap.map(id=>record.images[id]?.dimensions).filter(d=>d&&d.width>1&&d.height>1).map(d=>d.height/d.width).sort((a,b)=>a-b);
 const tapH=Math.round(192*Math.min(1.45,Math.max(.18,ratios[Math.floor(ratios.length/2)]||.72)));
 try{
  for(let lane=0;lane<4;lane++){
   const {tap,idle,pressed,splash,hold}=record, color=record.colors[lane];
   const tapId=tap[lane], keyId=idle[lane], pressedId=pressed[lane], headId=hold.head[lane];
   const tapImg=await get(tapId), keyImg=await get(keyId), pressedImg=await get(pressedId);
   sprites[tapId]=tapImg?fit(tapImg,192,tapH):mockSprite('tap',color,192,tapH);
   sprites[keyId]=keyImg?fit(keyImg,192,tapH):mockSprite('idle',color,192,tapH);
   sprites[pressedId]=pressedImg?fit(pressedImg,192,tapH):sprites[tapId];
   const light=await get(splash[lane]);sprites[splash[lane]]=light?fit(light,192,tapH):mockSprite('splash',color,192,tapH);
   const head=await get(headId);sprites[headId]=head?fit(head,192,tapH):sprites[tapId];
   const bodyId=hold.body[lane],tailId=hold.tail[lane],body=await get(bodyId),tail=await get(tailId);
   if(body){
    const tileH=Math.max(1,Math.round(96*Math.min(2,body.height/body.width)));
    const c=canvas(96,Math.max(18,tileH));
    const cx=c.getContext('2d');
    for(let top=0;top<c.height;top+=tileH)cx.drawImage(body,0,top,96,tileH);
    sprites[bodyId]=c;
   }else sprites[bodyId]=mockSprite('body',color,96,24);
   sprites[tailId]=tail?fit(tail,192,tapH):sprites[headId];
  }
  for(const [judgment,id] of Object.entries(record.judgments)){
   const img=await get(id);
   sprites[id]=img?fit(img,288,80):mockLabel(judgment);
  }
  for(const [role,id] of Object.entries(record.hud))sprites[id]=mockLabel(labels[role]);
  const {images,...rest}=record;
  return {...rest,sprites,native:false,noteScale:.88,noteAspect:192/tapH};
 }finally{for(const image of bitmaps.values())image.close();}
}
let connection;
function database(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>{
   request.result.createObjectStore('meta',{keyPath:'id'});
   request.result.createObjectStore('skins',{keyPath:'id'});
  };
  request.onsuccess=()=>{
   const db=request.result;
   db.onversionchange=()=>{db.close();connection=null;};
   resolve(db);
  };
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Close other PulseFour tabs before importing a skin.'));
 }).catch(e=>{connection=null;throw e;});
 return connection;
}
async function transaction(tables,mode,operation){
 const db=await database();
 return new Promise((resolve,reject)=>{
  const txn=db.transaction(tables,mode),request=operation(txn);
  txn.oncomplete=()=>resolve(request.result);
  txn.onabort=()=>reject(txn.error??request.error??Error('Could not access locally stored skins.'));
 });
}
export async function importManiaSkin(input){
 const nativePackage=input&&typeof input.arrayBuffer==='function'&&/\.wbskin$/i.test(input.name);
 const record=nativePackage?await inspectWuffBeatSkin(input):await inspectManiaSkin(input);
 const skin=await materializeSavedSkin(record);
 const {id,name,local,hasHud}=record, meta={id,name,local,hasHud};
 await transaction(['meta','skins'],'readwrite',txn=>{
  txn.objectStore('skins').put(record);
  return txn.objectStore('meta').put(meta);
 });
 keep(id,Promise.resolve(skin));
 return meta;
}
const materializeSavedSkin=record=>record.id.startsWith('wb-')?materializeWuffBeatSkin(record):materializeManiaSkin(record);
function keep(id,promise){
 if(cache.has(id))cache.delete(id);
 if(cache.size>=6)cache.delete(cache.keys().next().value);
 cache.set(id,promise);
 return promise;
}
export async function listManiaSkins(){
 const result=await transaction('meta','readonly',txn=>txn.objectStore('meta').getAll());
 return result.sort((a,b)=>a.name.localeCompare(b.name));
}
export function loadManiaSkin(id){
 const cached=cache.get(id);if(cached)return cached;
 const pending=transaction('skins','readonly',txn=>txn.objectStore('skins').get(id)).then(record=>{
  if(!record)throw Error('The imported skin is no longer in this browser.');
  return materializeSavedSkin(record);
 }).catch(e=>{if(cache.get(id)===pending)cache.delete(id);throw e;});
 return keep(id,pending);
}
export async function removeManiaSkins(ids){
 const requested=[...new Set(Array.isArray(ids)?ids.filter(isLocalSkinId):[])];
 if(!requested.length)return [];
 const db=await database();
 const removed=await new Promise((resolve,reject)=>{
  const txn=db.transaction(['meta','skins'],'readwrite');
  const meta=txn.objectStore('meta'),skins=txn.objectStore('skins'),deleted=[];
  for(const id of requested){
   const header=meta.get(id),record=skins.get(id);
   record.onsuccess=()=>{
    if(header.result?.id===id&&header.result.local===true&&record.result?.id===id&&record.result.local===true){
     meta.delete(id);skins.delete(id);deleted.push(id);
    }
   };
  }
  txn.oncomplete=()=>resolve(deleted);
  txn.onabort=()=>reject(txn.error??Error('Could not remove locally stored skins.'));
 });
 for(const id of removed)cache.delete(id);
 if(removed.length)try{cacheUpdates?.postMessage({kind:'removed',ids:removed});}catch{}
 return removed;
}
export async function removeManiaSkin(id){return (await removeManiaSkins([id])).length===1;}
