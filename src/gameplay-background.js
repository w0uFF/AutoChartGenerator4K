import {inspectBoundedRasterArtwork} from './track-art.js';

export const DEFAULT_BACKGROUND='default';
const imageId=/^[a-f0-9]{64}$/;
export const validBackgroundId=value=>typeof value==='string'&&imageId.test(value);
export const normalizeBackgroundSkin=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(value)&&!['constructor','prototype'].includes(value.toLowerCase())?value:DEFAULT_BACKGROUND;
export function normalizeBackgroundOverrides(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 return Object.fromEntries(Object.entries(value).filter(([id,ref])=>normalizeBackgroundSkin(id)===id&&validBackgroundId(ref)).slice(0,128));
}
export const MAX_BACKGROUND_BYTES=1024*1024;
const MAX_INPUT=8*MAX_BACKGROUND_BYTES,WIDTH=1280,HEIGHT=960;
export function inspectGameplayBackground(bytes){
 const info=inspectBoundedRasterArtwork(bytes);
 return info&&['image/webp','image/jpeg','image/png'].includes(info.mime)?info:null;
}
export async function normalizeGameplayBackground(file){
 if(!file?.size||file.size>MAX_INPUT)throw Error('Choose a JPEG, PNG or WebP under 8 MiB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),info=inspectGameplayBackground(bytes);
 if(!info)throw Error('Choose a valid JPEG, PNG or WebP within the image size limits.');
 let bitmap;
 try{
  bitmap=await createImageBitmap(new Blob([bytes],{type:info.mime}));
  const canvas=document.createElement('canvas'),scale=Math.min(1,WIDTH/bitmap.width,HEIGHT/bitmap.height);
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#11191b';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const encode=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
  let blob=await encode('image/webp',.82);
  if(blob?.type!=='image/webp'||blob.size>MAX_BACKGROUND_BYTES)blob=await encode('image/jpeg',.72);
  if(!blob?.size||blob.size>MAX_BACKGROUND_BYTES)throw Error();
  return blob;
 }catch{throw Error('Could not decode or prepare this gameplay image.');}
 finally{bitmap?.close();}
}

const databaseName='wuffbeat-gameplay-background:'+new URL('../',import.meta.url).pathname;
let connection;
function database(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  const request=indexedDB.open(databaseName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('images');
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();connection=null;};resolve(db);};
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Close other WuffBeat tabs and retry.'));
 }).catch(e=>{connection=null;throw e;});
 return connection;
}
async function query(mode,run){
 const db=await database();
 return new Promise((resolve,reject)=>{
  const txn=db.transaction('images',mode),request=run(txn.objectStore('images'));
  txn.oncomplete=()=>resolve(request.result);
  txn.onabort=()=>reject(txn.error??request.error??Error('Could not store the image in this browser.'));
 });
}
export async function saveGameplayBackground(blob){
 if(!blob?.size||blob.size>MAX_BACKGROUND_BYTES)throw Error('Gameplay image is too large.');
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
 const id=Array.from(hash,n=>n.toString(16).padStart(2,'0')).join('');
 await query('readwrite',images=>images.put(blob,id));
 return id;
}
export async function readGameplayBackground(id){
 return validBackgroundId(id)?(await query('readonly',images=>images.get(id)))??null:null;
}
export async function resolveGameplayBackground(appearance,loadSkin){
 const stock={url:null,revoke(){}};
 if(!appearance||appearance.hallway==='off')return stock;
 let blob=await readGameplayBackground(appearance.backgroundId).catch(()=>null);
 let url=null;
 if(!blob&&normalizeBackgroundSkin(appearance.backgroundSkin)!==DEFAULT_BACKGROUND){
  const skin=await loadSkin(appearance.backgroundSkin).catch(()=>null);
  blob=skin?.gameplayBackground??null;
  url=skin?.background??null;
 }
 if(!blob)return url?{...stock,url}:stock;
 url=URL.createObjectURL(blob);
 return {url,uploaded:true,revoke(){URL.revokeObjectURL(url);}};
}
