const CHUNK=640,MAX_BYTES=12*1024,MAX_DATA=Math.ceil(MAX_BYTES/3)*4,MAX_CHUNKS=Math.ceil(MAX_DATA/CHUNK);
const keyOk=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value);
const tag=(b,at,s)=>[...s].every((ch,i)=>b[at+i]===ch.charCodeAt(0));
function safeWebP(b){
 if(b.length<30||b.length>MAX_BYTES||!tag(b,0,'RIFF')||!tag(b,8,'WEBP'))return false;
 const u24=i=>b[i]+b[i+1]*256+b[i+2]*65536;
 let w,h;
 if(tag(b,12,'VP8X')){
  if(b[20]&2)return false;
  w=u24(24)+1;h=u24(27)+1;
 }else if(tag(b,12,'VP8L')&&b[20]===0x2f){
  w=(b[21]|(b[22]&63)<<8)+1;h=((b[22]>>6)|b[23]<<2|(b[24]&15)<<10)+1;
 }else if(tag(b,12,'VP8 ')&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a){
  w=(b[26]|b[27]<<8)&16383;h=(b[28]|b[29]<<8)&16383;
 }
 return w>0&&h>0&&w<=192&&h<=192;
}
export async function makeLobbyCover(blob){
 if(!(blob instanceof Blob)||blob.size<1||blob.size>8*1024*1024)return null;
 const bmp=await createImageBitmap(blob);
 try{
  if(!bmp.width||!bmp.height)return null;
  const canvas=document.createElement('canvas'),ratio=Math.min(1,192/Math.max(bmp.width,bmp.height));
  canvas.width=Math.max(1,Math.round(bmp.width*ratio));canvas.height=Math.max(1,Math.round(bmp.height*ratio));
  canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);
  for(const quality of [.78,.62,.44,.28]){
   const out=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
   if(out?.type==='image/webp'&&out.size<=MAX_BYTES)return out;
  }
  return null;
 }finally{bmp.close();}
}
export function createLobbyArtworkExchange({send,onCover=()=>{},allowKey=()=>true}){
 let closed=false;
 const incoming=new Map();
 function receive(m){
  if(m?.kind!=='match'||m.op!=='lobby-cover')return false;
  if(closed||!keyOk(m.key)||!allowKey(m.key))return true;
  if(!Number.isInteger(m.index)||!Number.isInteger(m.count)||m.count<1||m.count>MAX_CHUNKS||m.index<0||m.index>=m.count
   ||typeof m.data!=='string'||!m.data.length||m.data.length>CHUNK||!/^[A-Za-z0-9+/]+={0,2}$/.test(m.data))return true;
  let item=incoming.get(m.key);
  if(m.index===0){
   if(incoming.size>=4&&!incoming.has(m.key))return true;
   item={count:m.count,parts:[],bytes:0};incoming.set(m.key,item);
  }
  if(!item||item.count!==m.count||item.parts.length!==m.index||item.bytes+m.data.length>MAX_DATA){
   incoming.delete(m.key);return true;
  }
  item.parts.push(m.data);item.bytes+=m.data.length;
  if(item.parts.length!==item.count)return true;
  incoming.delete(m.key);
  let bytes;
  try{bytes=Uint8Array.from(atob(item.parts.join('')),x=>x.charCodeAt(0));}catch{return true;}
  if(safeWebP(bytes))onCover(m.key,new Blob([bytes],{type:'image/webp'}));
  return true;
 }
 async function sendCover(key,blob){
  if(closed||!keyOk(key)||!(blob instanceof Blob)||blob.size>MAX_BYTES)return false;
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(closed||!safeWebP(bytes))return false;
  const text=btoa(String.fromCharCode(...bytes)),count=Math.ceil(text.length/CHUNK);
  for(let index=0;index<count&&!closed;index++){
   send({kind:'match',op:'lobby-cover',key,index,count,data:text.slice(index*CHUNK,(index+1)*CHUNK)});
  }
  return !closed;
 }
 return {receive,sendCover,close(){closed=true;incoming.clear();}};
}
