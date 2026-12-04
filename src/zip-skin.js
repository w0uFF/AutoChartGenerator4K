export const MAX_ARCHIVE_BYTES=128*1024*1024;
const MAX_ENTRIES=12000;
const decoder=new TextDecoder();
const crcTable=Uint32Array.from({length:256},(_,n)=>{
 for(let bit=0;bit<8;bit++)n=n&1?0xedb88320^(n>>>1):n>>>1;
 return n>>>0;
});
function crc32(bytes){
 let n=0xffffffff;
 for(const byte of bytes)n=crcTable[(n^byte)&255]^(n>>>8);
 return (n^0xffffffff)>>>0;
}
export function normalizedSkinPath(name){
 const path=name.replaceAll('\\','/');
 if(!path||path.startsWith('/')||path.includes(':')||/[\u0000-\u001f]/.test(path))return null;
 const parts=path.split('/').filter(p=>p&&p!=='.');
 if(!parts.length||parts.includes('..')||parts.includes('__MACOSX'))return null;
 return parts.join('/').normalize('NFC').toLowerCase();
}
async function rawInflate(data,expected){
 let reader;
 try{reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();}
 catch{throw Error('This browser cannot unpack .osk files. Extract the skin and import its folder instead.');}
 const bytes=new Uint8Array(expected);
 let length=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(length+value.length>expected){await reader.cancel();throw Error('Skin ZIP expands beyond its declared size.');}
   bytes.set(value,length);length+=value.length;
  }
 }finally{reader.releaseLock();}
 if(length!==expected)throw Error('Incomplete file in skin ZIP.');
 return bytes;
}
export async function listSkinZip(file,{includeWuffBeatManifest=false}={}){
 if(file.size>MAX_ARCHIVE_BYTES)throw Error('Skin archives must be 128 MB or smaller.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const view=new DataView(bytes.buffer);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 if(bytes.length<22)throw Error('Not an osu! skin archive or ZIP.');
 let end=bytes.length-22;
 for(;end>=Math.max(0,bytes.length-65557);end--){
  if(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length)break;
 }
 if(end<Math.max(0,bytes.length-65557))throw Error('Not an osu! skin archive or ZIP.');
 const count=u16(end+10), length=u32(end+12), start=u32(end+16);
 if(u16(end+4)||u16(end+6)||count!==u16(end+8)||count>MAX_ENTRIES||start+length!==end)
  throw Error('Unsupported or damaged skin ZIP directory.');
 const files=new Map();
 let pos=start;
 for(let i=0;i<count;i++){
  if(pos+46>end||u32(pos)!==0x02014b50)throw Error('Damaged skin ZIP directory.');
  const flags=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),compressed=u32(pos+20),size=u32(pos+24);
  const nameLength=u16(pos+28),extraLength=u16(pos+30),commentLength=u16(pos+32),offset=u32(pos+42);
  const next=pos+46+nameLength+extraLength+commentLength;
  if(next>end)throw Error('Truncated skin ZIP directory.');
  const name=decoder.decode(bytes.subarray(pos+46,pos+46+nameLength));
  const path=normalizedSkinPath(name);
  if(path&&(/\.(?:png|ini)$/i.test(path)||includeWuffBeatManifest&&['wuffbeat-skin.json','gameplay-background.webp','gameplay-background.jpg'].includes(path))&&!name.endsWith('/')){
   if(files.has(path))throw Error('Duplicate file name in skin ZIP: '+path);
   files.set(path,{size,read:async limit=>{
    if(size>limit)throw Error('A skin asset is too large.');
    if(flags&1)throw Error('Password-protected skins are not supported.');
    if(offset+30>start||u32(offset)!==0x04034b50)throw Error('Damaged ZIP file entry.');
    const localNameLength=u16(offset+26),localExtraLength=u16(offset+28);
    const from=offset+30+localNameLength+localExtraLength;
    if(from+compressed>start||u16(offset+8)!==method||
       normalizedSkinPath(decoder.decode(bytes.subarray(offset+30,offset+30+localNameLength)))!==path)
     throw Error('Invalid ZIP file entry.');
    const packed=bytes.subarray(from,from+compressed);
    let unpacked;
    if(method===0&&compressed===size)unpacked=packed;
    else if(method===8)unpacked=await rawInflate(packed,size);
    else throw Error('Unsupported skin ZIP compression.');
    if(crc32(unpacked)!==crc)throw Error('Damaged file in skin ZIP.');
    return unpacked;
   }});
  }
  pos=next;
 }
 if(pos!==end)throw Error('Damaged skin ZIP directory.');
 return files;
}
