import ogg from './ogg-encode.js';

let encoder, pages=[], total=0;
function add(bytes){if(bytes.length){const copy=bytes.slice();pages.push(copy);total+=copy.length;}}
self.onmessage=async({data})=>{
 try{
  if(data.kind==='init'){
   encoder=await ogg({sampleRate:data.rate,channels:data.channels,quality:4});
   self.postMessage(true);
  }else if(data.kind==='encode'){
   add(encoder.encode(data.parts));
   self.postMessage(true);
  }else if(data.kind==='finish'){
   add(encoder.flush());encoder.free();
   const bytes=new Uint8Array(total);let offset=0;
   for(const chunk of pages){bytes.set(chunk,offset);offset+=chunk.length;}
   self.postMessage(bytes.buffer,[bytes.buffer]);
  }
 }catch(e){self.postMessage({error:e.message||String(e)});}
};
