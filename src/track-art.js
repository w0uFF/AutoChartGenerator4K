const MAX_IMAGE_BYTES=8*1024*1024;
const MAX_TAG_BYTES=12*1024*1024;
const MAX_IMAGE_DIMENSION=8192,MAX_IMAGE_PIXELS=20*1024*1024;
const MAX_MP4_ATOMS=2048;
const SIZE=512;
const text=(b,start,end)=>String.fromCharCode(...b.subarray(start,end));
const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
const u32=(b,p,little=false)=>p>=0&&p+4<=b.length?view(b).getUint32(p,little):NaN;
const u16=(b,p,little=false)=>p>=0&&p+2<=b.length?view(b).getUint16(p,little):NaN;
const u24=(b,p,little=false)=>p>=0&&p+3<=b.length?(little?b[p]+b[p+1]*256+b[p+2]*65536:b[p]*65536+b[p+1]*256+b[p+2]):NaN;
const ascii=(b,p,str)=>p>=0&&p+str.length<=b.length&&[...str].every((c,i)=>b[p+i]===c.charCodeAt(0));
const take=async(file,start,len)=>new Uint8Array(await file.slice(start,start+len).arrayBuffer());

function syncSafe(b,pos){
 if(pos+4>b.length)return NaN;
 const a=b.subarray(pos,pos+4);
 if(a.some(n=>n>127))return NaN;
 return a[0]*2**21+a[1]*2**14+a[2]*2**7+a[3];
}
function unsynchronize(bytes){
 const copy=new Uint8Array(bytes.length);
 let j=0;
 for(let i=0;i<bytes.length;i++){
  copy[j++]=bytes[i];
  if(bytes[i]===255&&bytes[i+1]===0)i++;
 }
 return copy.subarray(0,j);
}
function imageInfo(b){
 if(b.length>=24&&u32(b,0)===0x89504e47&&u32(b,4)===0x0d0a1a0a&&u32(b,8)===13&&ascii(b,12,'IHDR'))
  return {mime:'image/png',width:u32(b,16),height:u32(b,20)};
 if(b.length>=10&&(ascii(b,0,'GIF87a')||ascii(b,0,'GIF89a')))
  return {mime:'image/gif',width:u16(b,6,true),height:u16(b,8,true)};
 if(b.length>=30&&ascii(b,0,'RIFF')&&ascii(b,8,'WEBP')){
  if(ascii(b,12,'VP8X'))return {mime:'image/webp',width:u24(b,24,true)+1,height:u24(b,27,true)+1};
  if(ascii(b,12,'VP8L')&&b[20]===0x2f){
   const code=u32(b,21,true);
   return {mime:'image/webp',width:(code&16383)+1,height:((code>>>14)&16383)+1};
  }
  if(ascii(b,12,'VP8 ')&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a)
   return {mime:'image/webp',width:u16(b,26,true)&16383,height:u16(b,28,true)&16383};
 }
 if(b[0]===255&&b[1]===216){
  const stops=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
  for(let i=2;i+4<b.length;){
   if(b[i++]!==255)break;
   while(b[i]===255)i++;
   const mark=b[i++];
   if(mark===0xda||mark===0xd9)break;
   if(mark===1||mark>=0xd0&&mark<=0xd7)continue;
   const length=u16(b,i);
   if(!(length>=2&&i+length<=b.length))break;
   if(stops.has(mark)&&length>=7)return {mime:'image/jpeg',width:u16(b,i+5),height:u16(b,i+3)};
   i+=length;
  }
 }
 return null;
}
function boundedInfo(bytes){
 if(!bytes||!bytes.length||bytes.length>MAX_IMAGE_BYTES)return null;
 const info=imageInfo(bytes);
 return info&&info.width>0&&info.height>0&&info.width<=MAX_IMAGE_DIMENSION&&info.height<=MAX_IMAGE_DIMENSION&&info.width*info.height<=MAX_IMAGE_PIXELS?info:null;
}
export const inspectBoundedRasterArtwork=boundedInfo;
function candidate(bytes,type=0){
 const info=boundedInfo(bytes);
 return info?{type,blob:new Blob([bytes],{type:info.mime})}:null;
}
function choose(best,next){return next&&(!best||next.type===3&&best.type!==3)?next:best;}

function id3Picture(frame,v){
 const encoding=frame[0];
 if(encoding>3)return null;
 let pos;
 if(v===2)pos=4;
 else{
  const sep=frame.indexOf(0,1);
  if(sep<0||sep>128||ascii(frame,1,'-->'))return null;
  pos=sep+1;
 }
 const type=frame[pos++];
 if(encoding===1||encoding===2){
  while(pos+1<frame.length&&(frame[pos]!==0||frame[pos+1]!==0))pos+=2;
  pos+=2;
 }else{
  const end=frame.indexOf(0,pos);
  if(end<0)return null;
  pos=end+1;
 }
 return candidate(frame.subarray(pos),type);
}
async function readId3(file,offset=0,limit=file.size-offset){
 const header=await take(file,offset,10);
 if(!ascii(header,0,'ID3')||header[3]<2||header[3]>4)return null;
 const major=header[3], size=syncSafe(header,6), flags=header[5];
 if(!(size>0&&size<=MAX_TAG_BYTES&&size+10<=limit)||major===2&&(flags&0x40))return null;
 let b=await take(file,offset+10,size);
 if(major<4&&(flags&0x80))b=unsynchronize(b);
 let pos=0,best=null,frames=0;
 if(flags&0x40)pos=major===3?4+u32(b,0):syncSafe(b,0);
 const frameHeader=major===2?6:10;
 while(pos+frameHeader<=b.length&&frames++<2048){
  const id=text(b,pos,pos+(major===2?3:4));
  if(!/^[A-Z0-9]+$/.test(id))break;
  const length=major===2?u24(b,pos+3):major===3?u32(b,pos+4):syncSafe(b,pos+4);
  const end=pos+frameHeader+length;
  if(!(end>pos&&end<=b.length))break;
  if(id==='APIC'||id==='PIC'){
   let pictureStart=pos+frameHeader;
   const f=b[pos+9];
   if(major===3&&(f&0xc0)||major===4&&(f&0x0c)){pos=end;continue;}
   if(major===3&&(f&0x20)||major===4&&(f&0x40))pictureStart++;
   if(major===4&&(f&1))pictureStart+=4;
   if(pictureStart<end){
    let frame=b.subarray(pictureStart,end);
    if(major===4&&((f&2)||(flags&0x80)))frame=unsynchronize(frame);
    best=choose(best,id3Picture(frame,major));
    if(best?.type===3)return best.blob;
   }
  }
  pos=end;
 }
 return best?.blob??null;
}
function flacPicture(b){
 const type=u32(b,0), mimeLen=u32(b,4);
 if(!(mimeLen<=256&&8+mimeLen+4<=b.length)||ascii(b,8,'-->'))return null;
 const textLen=u32(b,8+mimeLen), sizeAt=12+mimeLen+textLen+16;
 const size=u32(b,sizeAt), start=sizeAt+4;
 return size<=MAX_IMAGE_BYTES&&start+size<=b.length?candidate(b.subarray(start,start+size),type):null;
}
async function readFlac(file,start=0){
 let offset=start+4,best=null,headers=0,readBytes=0;
 while(offset+4<=file.size&&headers++<1024){
  const block=await take(file,offset,4),length=u24(block,1),type=block[0]&127;
  offset+=4;
  if(offset+length>file.size)break;
  if(type===6&&length<=MAX_TAG_BYTES&&readBytes+length<=MAX_TAG_BYTES){
   readBytes+=length;
   best=choose(best,flacPicture(await take(file,offset,length)));
   if(best?.type===3)return best.blob;
  }
  if(block[0]&128)break;
  offset+=length;
 }
 return best?.blob??null;
}
const BRAND_BOXES=new Set(['ftyp','moov','free','wide','mdat','skip']);
async function readMp4(file){
 let atoms=0,total=0;
 const read=async(start,end,depth,inCover=false)=>{
  for(let p=start;p+8<=end&&atoms++<MAX_MP4_ATOMS;){
   const h=await take(file,p,Math.min(end-p,16));
   let length=u32(h,0),head=8;
   if(length===0)length=end-p;
   else if(length===1){length=u32(h,8)*2**32+u32(h,12);head=16;}
   if(!(length>=head&&length<=end-p))break;
   const type=text(h,4,8), from=p+head,to=p+length;
   if(inCover&&type==='data'){
    const n=to-(from+8);
    if(n>0&&n<=MAX_IMAGE_BYTES&&total+n<=MAX_TAG_BYTES){
     total+=n;
     const found=candidate(await take(file,from+8,n));
     if(found)return found.blob;
    }
   }else if(depth<6&&['moov','udta','meta','ilst','covr'].includes(type)){
    const found=await read(from+(type==='meta'?4:0),to,depth+1,type==='covr');
    if(found)return found;
   }
   p=to;
  }
  return null;
 };
 return read(0,file.size,0);
}
function base64Image(data,start,end){
 try{
  return Uint8Array.from(atob(new TextDecoder().decode(data.subarray(start,end))),c=>c.charCodeAt(0));
 }catch{return null;}
}
function oggPicture(packet){
 let offset=ascii(packet,0,'OpusTags')?8:packet[0]===3&&ascii(packet,1,'vorbis')?7:-1;
 if(offset<0)return null;
 const vendorLength=u32(packet,offset,true);
 offset+=4+vendorLength;
 const comments=u32(packet,offset,true);
 offset+=4;
 if(!(comments<=16384&&offset<=packet.length))return null;
 let best=null, legacy=null;
 for(let i=0;i<comments&&offset+4<=packet.length;i++){
  const length=u32(packet,offset,true);offset+=4;
  if(offset+length>packet.length)break;
  const tag=packet.subarray(offset,offset+Math.min(length,24));
  const equal=tag.indexOf(61);
  if(equal>0){
   const key=text(tag,0,equal).toUpperCase();
   if(key==='METADATA_BLOCK_PICTURE'||key==='COVERART'){
    const bytes=base64Image(packet,offset+equal+1,offset+length);
    if(bytes){
     if(key==='METADATA_BLOCK_PICTURE')best=choose(best,flacPicture(bytes));
     else legacy??=candidate(bytes);
     if(best?.type===3)return best.blob;
    }
   }
  }
  offset+=length;
 }
 return (best??legacy)?.blob??null;
}
async function readOgg(file){
 const bytes=await take(file,0,Math.min(file.size,MAX_TAG_BYTES));
 const parts=[];
 let size=0,pages=0,wanted=null;
 for(let p=0;p+27<=bytes.length&&pages++<1024;){
  if(!ascii(bytes,p,'OggS'))break;
  const serial=u32(bytes,p+14,true), count=bytes[p+26];
  const lengths=bytes.subarray(p+27,p+27+count);
  if(lengths.length!==count)break;
  let from=p+27+count;
  for(const length of lengths){
   if(from+length>bytes.length)return null;
   if(wanted===null||serial===wanted){
    wanted=serial;parts.push(bytes.subarray(from,from+length));size+=length;
    if(length<255){
     const packet=new Uint8Array(size);
     let i=0;for(const part of parts){packet.set(part,i);i+=part.length;}
     if(ascii(packet,0,'OpusTags')||packet[0]===3&&ascii(packet,1,'vorbis'))return oggPicture(packet);
     parts.length=0;size=0;
    }
   }
   from+=length;
  }
  p=from;
 }
 return null;
}
async function readWave(file){
 let p=12,count=0;
 while(p+8<=file.size&&count++<1024){
  const h=await take(file,p,8), n=u32(h,4,true);
  if(!(p+8+n<=file.size))break;
  if(ascii(h,0,'id3 ')||ascii(h,0,'ID3 ')){
   const image=await readId3(file,p+8,n);
   if(image)return image;
  }
  p+=8+n+(n&1);
 }
 return null;
}

export async function readTrackArtwork(file){
 const header=await take(file,0,16);
 if(ascii(header,0,'ID3')){
  const picture=await readId3(file);
  if(picture)return picture;
  const offset=10+syncSafe(header,6)+(header[3]===4&&(header[5]&16)?10:0);
  if(offset>0&&offset+4<=file.size&&ascii(await take(file,offset,4),0,'fLaC'))return readFlac(file,offset);
  return null;
 }
 if(ascii(header,0,'fLaC'))return readFlac(file);
 if((ascii(header,0,'RIFF')||ascii(header,0,'RF64'))&&ascii(header,8,'WAVE'))return readWave(file);
 if(ascii(header,0,'OggS'))return readOgg(file);
 if(BRAND_BOXES.has(text(header,4,8)))return readMp4(file);
 return null;
}

export async function normalizeTrackArtwork(file){
 if(!file?.size||file.size>MAX_IMAGE_BYTES)throw Error('Choose a cover image smaller than 8 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()), info=boundedInfo(bytes);
 if(!info)throw Error('Choose a valid JPEG, PNG, WebP or GIF cover within the size limits.');
 let bitmap;
 try{
  bitmap=await createImageBitmap(new Blob([bytes],{type:info.mime}));
  const scale=Math.min(1,SIZE/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d',{alpha:true});
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);
  const encode=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
  const image=await encode('image/webp',.88)||await encode('image/png');
  if(!image)throw Error('Cover normalization failed.');
  return image;
 }catch{throw Error('This cover image could not be decoded.');}
 finally{bitmap?.close();}
}
export async function extractTrackArtwork(file){
 try{
  const embedded=await readTrackArtwork(file);
  return embedded?await normalizeTrackArtwork(embedded):null;
 }catch{return null;}
}
