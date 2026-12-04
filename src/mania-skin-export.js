const LANES=[0,1,2,3], ROLES=['tap','head','body','tail','idle','pressed'];
const HIT_NAMES={Marvelous:'300g',Perfect:'300',Great:'200',Good:'100',Bad:'50',Miss:'0'};
const MIME='application/zip', MAX_ARCHIVE=64*1024*1024, MAX_SPRITE=512;
const textEncoder=new TextEncoder();
const MANIA_COLUMN=44, MANIA_STAGE=480, MANIA_HIT=402;
export const MANIA_EXPORT_TARGETS=Object.freeze({
 stable:Object.freeze({label:'osu!stable',pixelScale:1}),
 lazer:Object.freeze({label:'osu!lazer',pixelScale:1.6})
});
function maniaTarget(target){
 if(!Object.hasOwn(MANIA_EXPORT_TARGETS,target))throw Error('Choose osu!stable or osu!lazer.');
 return MANIA_EXPORT_TARGETS[target];
}

const BODY_RATIO=.53,TAIL_RATIO=BODY_RATIO*1.14;
const bounded=(value,low,high,fallback)=>Number.isFinite(value)?Math.min(high,Math.max(low,value)):fallback;

const CRC_TABLE=Uint32Array.from({length:256},(_,i)=>{
 for(let bit=0;bit<8;bit++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
 return i>>>0;
});

function cleanMetadata(v,fallback){
 const s=String(v??'').replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029]/g,' ').replace(/\/\//g,'/ ').trim().slice(0,100);
 return s||fallback;
}
function color(v){
 if(typeof v!=='string')throw Error('Use an RGB hex color such as #ff39ba.');
 const m=v.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
 if(!m)throw Error('Use an RGB hex color such as #ff39ba.');
 return '#'+(m[1].length===3?[...m[1]].map(c=>c+c).join(''):m[1]).toLowerCase();
}
function bindings(role,i){
 switch(role){
  case 'tap':return `NoteImage${i}`;
  case 'head':return `NoteImage${i}H`;
  case 'body':return `NoteImage${i}L`;
  case 'tail':return `NoteImage${i}T`;
  case 'idle':return `KeyImage${i}`;
  case 'pressed':return `KeyImage${i}D`;
 }
}
function sprite(skin,role,i){
 const id=skin?.[role]?.[i]??skin?.hold?.[role]?.[i];
 return id===undefined?undefined:skin.sprites?.[id];
}
function size(source){
 return [source?.naturalWidth??source?.videoWidth??source?.width,source?.naturalHeight??source?.videoHeight??source?.height];
}
function makeCanvas(w,h){
 const canvas=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(w,h);
 canvas.width=w;canvas.height=h;return canvas;
}
function raster(source){
 const [w,h]=size(source);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1||w/h>128||h/w>128)throw Error('A skin sprite must be a loaded image with usable dimensions.');
 const scale=Math.min(1,MAX_SPRITE/Math.max(w,h)),out=makeCanvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
 out.getContext('2d').drawImage(source,0,0,out.width,out.height);
 return out;
}
function tint(source,hex){
 const out=raster(source),ctx=out.getContext('2d'),img=ctx.getImageData(0,0,out.width,out.height),d=img.data;
 const palette=hex.slice(1).match(/../g).map(x=>parseInt(x,16)),min=Math.min(...palette),max=Math.max(...palette);
 const hue=palette.map(x=>max===min?0:(x-min)/(max-min));
 for(let k=0;k<d.length;k+=4){
  if(!d[k+3])continue;
  const lo=Math.min(d[k],d[k+1],d[k+2]),hi=Math.max(d[k],d[k+1],d[k+2]),spread=hi-lo;
  const neutral=lo+spread*(1-(max-min)/Math.max(1,max));
  for(let j=0;j<3;j++)d[k+j]=max===min?hi*max/255:neutral+(hi-neutral)*hue[j];
 }
 ctx.putImageData(img,0,0);
 return out;
}
function fallbackSprite(role,hex){
 const out=makeCanvas(64,role==='body'?18:64),ctx=out.getContext('2d');
 ctx.fillStyle=hex;
 if(role==='body')ctx.fillRect(22,0,20,18);
 else{ctx.globalAlpha=role==='idle'?.44:.95;ctx.fillRect(7,24,50,16);}
 return out;
}

/**
 * Compose a renderer-ready copy. Each optional assets[role][lane] is a decoded image or canvas.
 * Unchanged sprites can be shared with the base; the base is never mutated.
 */
export function composeManiaSkin(base,{name,colors,assets={}}={}){
 if(!base||base.native||!base.sprites)throw Error('Choose a sprite-based note skin such as Arrow Neon as the template.');
 if(colors!==undefined&&(!Array.isArray(colors)||colors.length!==4))throw Error('Choose exactly four lane colors.');
 const palette=(colors??base.colors??['#ff39ba','#22c8ff','#85ef31','#ffad25']).map(color);
 const sprites={...base.sprites}, hold={head:[],body:[],tail:[]};
 const out={...base,native:false,name:cleanMetadata(name,base.name||'PulseFour 4K'),colors:palette,sprites,hold,tap:[],idle:[],pressed:[],splash:[]};
 for(const lane of LANES){
  const modifiedColor=colors!==undefined&&palette[lane]!==base.colors?.[lane]?.toLowerCase();
  for(const role of [...ROLES,'splash']){
   const replacement=assets[role]?.[lane];
   const orig=sprite(base,role,lane);
   let source=replacement?raster(replacement):orig?modifiedColor?tint(orig,palette[lane]):orig:null;
   if(!source){
    if(role==='splash')source=makeCanvas(16,16);
    else if(role==='head'||role==='tail')source=sprites[out.tap[lane]]||fallbackSprite(role,palette[lane]);
    else source=fallbackSprite(role,palette[lane]);
   }
   const id=`pf-custom-${role}-${lane}`;
   sprites[id]=source;
   (hold[role]||out[role])[lane]=id;
  }
 }
 return out;
}

function crc32(data){
 let crc=0xffffffff;
 for(const value of data)crc=(crc>>>8)^CRC_TABLE[(crc^value)&255];
 return (crc^0xffffffff)>>>0;
}

export function storeZip(entries,{maxBytes=MAX_ARCHIVE,label="skin"}={}){
 const files=entries.map(([path,data])=>{
  if(!/^[a-zA-Z0-9._-]+(?:@2x\.png)?$/.test(path)||path==='.'||path==='..'||!(data instanceof Uint8Array))throw Error('Invalid ZIP entry.');
  return {name:textEncoder.encode(path),data,crc:crc32(data)};
 });
 const names=new Set(entries.map(([p])=>p.toLowerCase()));
 if(names.size!==files.length||files.length>65535)throw Error('Duplicate or too many ZIP entries.');
 const centralStart=files.reduce((n,f)=>n+30+f.name.length+f.data.length,0);
 const total=centralStart+files.reduce((n,f)=>n+46+f.name.length,0)+22;
 if(total>maxBytes)throw Error(`The ${label} archive exceeds ${Math.round(maxBytes/1048576)} MiB.`);
 const bytes=new Uint8Array(total),view=new DataView(bytes.buffer);
 const u16=(at,v)=>view.setUint16(at,v,true),u32=(at,v)=>view.setUint32(at,v,true);
 let local=0,central=centralStart;
 for(const {name,data,crc} of files){
  u32(local,0x04034b50);u16(local+4,20);u16(local+6,0x800);u16(local+12,0x21);
  u32(local+14,crc);u32(local+18,data.length);u32(local+22,data.length);u16(local+26,name.length);
  bytes.set(name,local+30);bytes.set(data,local+30+name.length);
  u32(central,0x02014b50);u16(central+4,20);u16(central+6,20);u16(central+8,0x800);u16(central+14,0x21);
  u32(central+16,crc);u32(central+20,data.length);u32(central+24,data.length);u16(central+28,name.length);u32(central+42,local);
  bytes.set(name,central+46);local+=30+name.length+data.length;central+=46+name.length;
 }
 u32(central,0x06054b50);u16(central+8,files.length);u16(central+10,files.length);
 u32(central+12,central-centralStart);u32(central+16,centralStart);
 return bytes;
}

async function encode(canvas){
 const blob=typeof canvas.convertToBlob==='function'?await canvas.convertToBlob({type:'image/png'}):await new Promise((resolve,reject)=>{
  canvas.toBlob(b=>b?resolve(b):reject(Error('Could not encode a skin sprite.')),'image/png');
 });
 return new Uint8Array(await blob.arrayBuffer());
}

function maniaSource(source){
 const [w,h]=size(source);
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<1||h<1||w/h>128||h/w>128)throw Error('A skin sprite must be a loaded image with usable dimensions.');
 return {width:w,height:h};
}

export function maniaSpriteGeometry(skin,role,source,target='stable'){
 const {width:sourceWidth,height:sourceHeight}=maniaSource(source),{pixelScale}=maniaTarget(target);
 const noteWidth=Math.round(MANIA_COLUMN*bounded(skin?.noteScale,.2,1,.92));
 const noteHeight=Math.round(bounded(noteWidth/bounded(skin?.noteAspect,.3,16,1),2,64,40));
 const geometry=(w,h)=>({width:w,height:h,x:Math.floor((MANIA_COLUMN-w)/2),y:0,canvasWidth:MANIA_COLUMN,canvasHeight:h});
 if(role==='body')return geometry(Math.round(noteWidth*BODY_RATIO),4);
 if(role==='tail'){
  const w=Math.round(noteWidth*TAIL_RATIO),h=Math.round(bounded(w*sourceHeight/sourceWidth,2,64,noteHeight));
  return {...geometry(w,h),flip:true};
 }
 if(role==='idle'||role==='pressed'){
  // Lazer converts stage coordinates to 768 units, but reads the key texture height in source pixels.
  return {...geometry(noteWidth,Math.round(noteHeight*pixelScale)),canvasHeight:Math.round((MANIA_STAGE-MANIA_HIT+noteHeight)*pixelScale)};
 }
 if(role==='judge'){
  const scale=pixelScale*Math.min(108/sourceWidth,27/sourceHeight);
  const w=Math.max(1,Math.round(sourceWidth*scale)),h=Math.max(1,Math.round(sourceHeight*scale));
  return {...geometry(w,h),x:0,canvasWidth:w};
 }
 return geometry(noteWidth,noteHeight);
}

function maniaRaster(img,geometry,scale,stockBody){
 const {canvasWidth,canvasHeight,width,height,x,y,flip}=geometry;
 const out=makeCanvas(canvasWidth*scale,canvasHeight*scale),ctx=out.getContext('2d');
 ctx.scale(scale,scale);
 if(flip){ctx.translate(0,canvasHeight);ctx.scale(1,-1);}
 if(stockBody){
  // Stretching the WuffBeat repeating chevron would create a single enormous arrow.
  // Keep the original trim and glow as a continuous strip instead.
  const source=maniaSource(img);
  ctx.drawImage(img,0,Math.floor(source.height*.12),source.width,1,x,y,width,height);
 }else ctx.drawImage(img,x,y,width,height);
 return out;
}

export async function exportManiaSkin(skin,{name,author,hudSkin=skin,target}={}){
 if(!skin||skin.native||!skin.sprites)throw Error('Choose a sprite-based note skin such as Arrow Neon to export.');
 const profile=maniaTarget(target??'stable');
 const targetLabel=target==null?'':` (${profile.label})`;
 const iniName=cleanMetadata(name,skin.name||'PulseFour 4K'),iniAuthor=cleanMetadata(author,'PulseFour');
 const rows=['[General]',`Name: ${iniName}${targetLabel}`,`Author: ${iniAuthor}`,'Version: 2.7','','[Mania]','Keys: 4',
  `ColumnWidth: ${LANES.map(()=>MANIA_COLUMN).join(',')}`,`WidthForNoteHeightScale: ${MANIA_COLUMN}`,
  'ColumnLineWidth: 1,1,1,1,1','BarlineHeight: 0.75','KeysUnderNotes: 1',`HitPosition: ${MANIA_HIT}`,'NoteBodyStyle: 0',
  'ColourColumnLine: 102,112,142,88','ColourBarline: 102,112,142,88','ColourJudgementLine: 154,171,210',
  'StageLeft: mania-stage-left','StageRight: mania-stage-right','StageBottom: mania-stage-bottom','StageHint: mania-stage-hint'];
 const pending=[];
 for(const lane of LANES){
  const shade=color(skin.colors?.[lane]||'#eeeeee').slice(1).match(/../g).map(c=>parseInt(c,16));
  rows.push(`Colour${lane+1}: ${lane%2?'16,20,39':'11,16,32'},218`,`ColourLight${lane+1}: ${shade.join(',')}`);
  for(const role of ROLES){
   const stub=`pulsefour-${role}-${lane}`;
   const source=sprite(skin,role,lane)??((role==='head'||role==='tail')?sprite(skin,'tap',lane):null)??fallbackSprite(role,skin.colors?.[lane]||'#eeeeee');
   rows.push(`${bindings(role,lane)}: ${stub}`);
   pending.push({stub,source,role});
  }
 }
 for(const [judge,suffix] of Object.entries(HIT_NAMES)){
  const source=hudSkin?.sprites?.[hudSkin.judgments?.[judge]];
  if(!source)continue;
  const stub='mania-hit'+suffix;
  rows.push(`Hit${suffix}: ${stub}`);pending.push({stub,source,role:'judge'});
 }
 const files=[['skin.ini',textEncoder.encode(rows.join('\r\n')+'\r\n')]];
 const transparent=await encode(makeCanvas(1,1));
 for(const stub of ['left','right','bottom','hint'])files.push([`mania-stage-${stub}.png`,transparent]);
 for(const {stub,source,role} of pending){
  const geometry=maniaSpriteGeometry(skin,role,source,target??'stable');
  const stockBody=role==='body'&&skin.id==='arrow-neon';
  for(const scale of [1,2])files.push([`${stub}${scale===2?'@2x':''}.png`,await encode(maniaRaster(source,geometry,scale,stockBody))]);
 }
 const filename=iniName.normalize('NFKD').replace(/[^a-zA-Z\d._-]+/g,'-').replace(/^[.-]+|[.-]+$/g,'').slice(0,80)||'PulseFour-4K';
 return {blob:new Blob([storeZip(files)],{type:MIME}),filename:filename+(target==null?'':'-'+target)+'.osk'};
}
