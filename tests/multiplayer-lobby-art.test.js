import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLobbyArtworkExchange} from '../src/multiplayer-lobby-art.js';
function image(size,w=192,h=108){
 const b=new Uint8Array(size);
 for(const [at,text] of [[0,'RIFF'],[8,'WEBP'],[12,'VP8X']])for(let i=0;i<text.length;i++)b[at+i]=text.charCodeAt(i);
 b[24]=(w-1)&255;b[25]=(w-1)>>8;b[27]=(h-1)&255;b[28]=(h-1)>>8;
 return new Blob([b],{type:'image/webp'});
}
test('cover packets stay within the room limit and are scoped to active song identifiers',async()=>{
 const packets=[],seen=[];
 const sender=createLobbyArtworkExchange({send:packet=>packets.push(packet)});
 assert(await sender.sendCover('known-song',image(12288)));
 assert(packets.length>1&&packets.every(p=>JSON.stringify(p).length<1024));
 const receiver=createLobbyArtworkExchange({send(){},allowKey:key=>key==='known-song',onCover:(key,blob)=>seen.push({key,blob})});
 for(const p of packets)receiver.receive({...p,key:'not-an-offer'});
 assert.equal(seen.length,0);
 for(const p of packets)assert(receiver.receive(p));
 assert.equal(seen[0].key,'known-song');assert.equal(seen[0].blob.size,12288);
 assert.equal(receiver.receive({kind:'match',op:'identity'}),false);
});
test('SVG, oversize or oversized dimensions cannot be displayed as transferred covers',async()=>{
 const sender=createLobbyArtworkExchange({send(){assert.fail('cover was sent');}});
 for(const file of [new Blob(['<svg/>']),image(12289),image(100,400,300)]){
  assert.equal(await sender.sendCover('track',file),false);
 }
});
