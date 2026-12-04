import {storeZip} from './mania-skin-export.js';
import {listSkinZip} from './zip-skin.js';
import {inspectGameplayBackground,MAX_BACKGROUND_BYTES} from './gameplay-background.js';

const MANIFEST='wuffbeat-skin.json';
const FORMAT='wuffbeat-4k-skin';
const MAX_ARCHIVE=24*1024*1024,MAX_SPRITE=2*1024*1024,MAX_SIDE=512;
const LANES=[0,1,2,3],LANE_ROLES=['tap','idle','pressed','splash'],HOLD_ROLES=['head','body','tail'];
const JUDGMENTS=['Marvelous','Perfect','Great','Good','Bad','Miss'];
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const nameOf=s=>String(s??'').replace(/[\x00-\x1f\x7f-\x9f]/g,'').trim().slice(0,96);
const roleIds=role=>LANES.map(lane=>role+lane);

function normalizedManifest({format,schema,name,hasHud,colors,noteScale,noteAspect,background}={}){
 if(format!==FORMAT||![1,2].includes(schema)||
    (schema===2?!['gameplay-background.webp','gameplay-background.jpg'].includes(background):background!==undefined)||typeof name!=='string'||!nameOf(name)||typeof hasHud!=='boolean'||
    !Array.isArray(colors)||colors.length!==4||!colors.every(color=>typeof color==='string'&&/^#[a-f0-9]{6}$/i.test(color))||
    !Number.isFinite(noteScale)||noteScale<=0||noteScale>1||!Number.isFinite(noteAspect)||noteAspect<1/16||noteAspect>16){
  throw Error('This WuffBeat skin manifest is invalid or unsupported.');
 }
 return {format,schema,name:nameOf(name),hasHud,colors:colors.map(color=>color.toLowerCase()),noteScale,noteAspect,...(schema===2?{background}:{})};
}
function spritePlan(hasHud){
 return [
  ...LANE_ROLES.flatMap(role=>LANES.map(lane=>({role,lane,id:role+lane}))),
  ...HOLD_ROLES.flatMap(role=>LANES.map(lane=>({role,lane,id:role+lane}))),
  ...JUDGMENTS.map(judgment=>({judgment,id:'judge-'+judgment.toLowerCase(),optional:!hasHud})),
  ...['combo','score'].map(hud=>({hud,id:'hud-'+hud,optional:!hasHud}))
 ].filter(entry=>!entry.optional);
}
function rgb(hex){
 return typeof hex==='string'&&/^#[a-f0-9]{3}$/i.test(hex)?'#'+hex.slice(1).replace(/./g,x=>x+x):hex;
}
function roleSource(skin,{role,lane,judgment,hud}){
 const ref=judgment?skin.judgments?.[judgment]:hud?skin.hud?.[hud]:skin[role]?.[lane]??skin.hold?.[role]?.[lane];
 return skin.sprites?.[ref];
}
function placeholder(skin,entry){
 const canvas=document.createElement('canvas'),{role,lane}=entry;
 canvas.width=64;canvas.height=role==='body'?24:64;
 const cx=canvas.getContext('2d');
 cx.fillStyle=skin.colors[lane]||'#fff';
 if(role==='body')cx.fillRect(22,0,20,24);
 if(role==='idle')cx.strokeRect(4,20,56,24);
 return canvas;
}
async function encode(source){
 const w=source?.width,h=source?.height;
 if(!Number.isFinite(w)||w<1||!Number.isFinite(h)||h<1||Math.max(w,h)/Math.min(w,h)>128)throw Error('A skin sprite has invalid dimensions.');
 const factor=Math.min(1,MAX_SIDE/Math.max(w,h)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
 canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
 const blob=await new Promise((ok,fail)=>canvas.toBlob(result=>result?ok(result):fail(Error('Could not encode a WuffBeat skin sprite.')),'image/png'));
 if(blob.size>MAX_SPRITE)throw Error('A WuffBeat skin sprite exceeded 2 MiB.');
 return new Uint8Array(await blob.arrayBuffer());
}

export async function exportWuffBeatSkin(skin,{gameplayBackground=null}={}){
 if(!skin||skin.native||!skin.sprites)throw Error('Choose a sprite-based skin to export.');
 const image=gameplayBackground??skin.gameplayBackground??null;
 const background=image?(image.type==='image/webp'?'gameplay-background.webp':'gameplay-background.jpg'):undefined;
 if(image&&(!image.size||image.size>MAX_BACKGROUND_BYTES||!['image/webp','image/jpeg'].includes(image.type)))throw Error('Unsupported gameplay background.');
 const manifest=normalizedManifest({format:FORMAT,schema:background?2:1,background,name:skin.name,hasHud:skin.hasHud!==false,
  colors:skin.colors?.map(rgb),noteScale:skin.noteScale,noteAspect:skin.noteAspect});
 const files=[[MANIFEST,encoder.encode(JSON.stringify(manifest))]];
 if(image)files.push([background,new Uint8Array(await image.arrayBuffer())]);
 for(const entry of spritePlan(manifest.hasHud)){
  const {role,lane,id}=entry;
  let source=roleSource(skin,entry);
  if(!source&&(role==='tail'||role==='head'))source=roleSource(skin,{role:'tap',lane});
  if(!source&&['splash','body','idle'].includes(role))source=placeholder(skin,entry);
  if(!source)throw Error('Missing WuffBeat skin sprite: '+id);
  files.push([id+'.png',await encode(source)]);
 }
 const filename=manifest.name.normalize('NFKD').replace(/[^a-zA-Z\d._-]+/g,'-').replace(/^[.-]+|[.-]+$/g,'').slice(0,80)||'WuffBeat-4K';
 return {blob:new Blob([storeZip(files,{maxBytes:MAX_ARCHIVE,label:'WuffBeat skin'})],{type:'application/zip'}),filename:filename+'.wbskin'};
}
function pngDimensions(data){
 if(data.byteLength<24)throw Error('A WuffBeat skin sprite is not a valid PNG.');
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 if(view.getUint32(0)!==0x89504e47||view.getUint32(4)!==0x0d0a1a0a||view.getUint32(8)!==13||view.getUint32(12)!==0x49484452)throw Error('A WuffBeat skin sprite is not a valid PNG.');
 const width=view.getUint32(16),height=view.getUint32(20);
 if(!width||!height||width>MAX_SIDE||height>MAX_SIDE||Math.max(width,height)/Math.min(width,height)>128)throw Error('WuffBeat skin sprites must fit within 512 × 512 pixels.');
 return {width,height};
}
export async function inspectWuffBeatSkin(file){
 if(!file||file.size>MAX_ARCHIVE)throw Error('WuffBeat skin archives must be 24 MiB or smaller.');
 const files=await listSkinZip(file,{includeWuffBeatManifest:true});
 if(!files.has(MANIFEST))throw Error('This package does not contain a WuffBeat skin manifest.');
 const manifestBytes=await files.get(MANIFEST).read(4096);
 let source;
 try{source=JSON.parse(decoder.decode(manifestBytes));}
 catch{throw Error('This WuffBeat skin manifest could not be read.');}
 if(!source||typeof source!=='object'||Array.isArray(source))throw Error('This WuffBeat skin manifest is invalid.');
 const manifest=normalizedManifest(source),plan=spritePlan(manifest.hasHud);
 if(files.size!==plan.length+1+Number(Boolean(manifest.background))||plan.some(({id})=>!files.has(id+'.png'))||manifest.background&&!files.has(manifest.background))throw Error('The WuffBeat skin package has missing or unexpected sprite files.');
 let total=0;
 const images={},identity=[encoder.encode(JSON.stringify(manifest))];
 for(const {id} of plan){
  const entry=files.get(id+'.png');
  total+=entry.size;
  if(total>MAX_ARCHIVE)throw Error('The selected WuffBeat sprites exceed 24 MiB.');
  const bytes=await entry.read(MAX_SPRITE),dimensions=pngDimensions(bytes);
  images[id]={blob:new Blob([bytes],{type:'image/png'}),dimensions};identity.push(bytes);
 }
 let gameplayBackground;
 if(manifest.background){
  const bytes=await files.get(manifest.background).read(MAX_BACKGROUND_BYTES);
  const info=inspectGameplayBackground(bytes),mime=manifest.background.endsWith('.webp')?'image/webp':'image/jpeg';
  if(!info||info.mime!==mime||info.width>1280||info.height>960)throw Error('The gameplay background in this package is invalid or too large.');
  identity.push(bytes);gameplayBackground=new Blob([bytes],{type:mime});
 }
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',await new Blob(identity).arrayBuffer()));
 const id='wb-'+Array.from(hash.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
 const judgments=manifest.hasHud?Object.fromEntries(JUDGMENTS.map(j=>[j,'judge-'+j.toLowerCase()])):{};
 const hud=manifest.hasHud?{combo:'hud-combo',score:'hud-score'}:{};
 return {...manifest,id,local:true,judgments,hud,images,...(gameplayBackground?{gameplayBackground}:{}),...Object.fromEntries(LANE_ROLES.map(role=>[role,roleIds(role)])),
  hold:Object.fromEntries(HOLD_ROLES.map(role=>[role,roleIds(role)]))};
}
export async function materializeWuffBeatSkin({images,...record}){
 const sprites={};
 for(const [id,{blob,dimensions}] of Object.entries(images)){
  let bitmap;
  try{
   bitmap=await createImageBitmap(blob);
   if(bitmap.width!==dimensions.width||bitmap.height!==dimensions.height)throw Error('Unexpected image dimensions');
   const canvas=document.createElement('canvas');
   canvas.width=bitmap.width;canvas.height=bitmap.height;
   canvas.getContext('2d').drawImage(bitmap,0,0);sprites[id]=canvas;
  }catch{throw Error('Could not read the PNG for WuffBeat skin sprite '+id+'.');}
  finally{bitmap?.close();}
 }
 if(record.gameplayBackground){
  try{const bitmap=await createImageBitmap(record.gameplayBackground);bitmap.close();}
  catch{throw Error('Could not decode the gameplay background in this skin.');}
 }
 const {background,...skin}=record;
 return {...skin,sprites,native:false};
}
