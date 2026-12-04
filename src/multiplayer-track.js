export const MAX_ROOM_TRACK_BYTES=32*1024*1024;
export const ROOM_CHUNK_BYTES=16*1024;
const CONTROL_BYTES=1024,BUFFER_LIMIT=256*1024;
const PACK_TYPE='application/x-wuffbeat-map';
const nameOk=name=>typeof name==='string'&&name.length>0&&name.length<=120&&!/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069/\\]/.test(name);
export function roomTrackMetadata(file){
 if(!nameOk(file?.name)||!/\.pfmap$/i.test(file.name)||!Number.isSafeInteger(file.size)||file.size<=0||file.size>MAX_ROOM_TRACK_BYTES)throw Error('Choose a WuffBeat .pfmap package up to 32 MiB.');
 return {name:file.name,size:file.size,type:PACK_TYPE};
}
function validatedChoice(choice){
 if(choice==null)return null;
 const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
 if(!choice||typeof choice.title!=='string'||choice.title.length>120||!['easy','normal','hard','expert'].includes(choice.slot)
  ||typeof choice.trackId!=='string'||choice.trackId.length>100|| !sha(choice.audioKey)||!sha(choice.chartKey)||!sha(choice.key))
  throw Error('The sender advertised an invalid song identity.');
 if((choice.kind!==undefined&&!['duel','coop'].includes(choice.kind))||(choice.setKey!==undefined&&!sha(choice.setKey))
  ||(choice.kind==='coop'&&(!choice.trackId||!choice.setKey)))throw Error('The sender advertised invalid party charts.');
 return {title:choice.title,slot:choice.slot,trackId:choice.trackId,audioKey:choice.audioKey,chartKey:choice.chartKey,key:choice.key,...(choice.kind?{kind:choice.kind}:{}),...(choice.setKey?{setKey:choice.setKey}:{})};
}
function validatedTrack(value){
 const meta=roomTrackMetadata(value);
 if(value.type!==meta.type)throw Error('The sender advertised an invalid map-package type.');
 const choice=validatedChoice(value.choice);
 return choice?{...meta,choice}:meta;
}
export function waitWritable(channel){
 if(channel.readyState!=='open')return Promise.reject(Error('The room disconnected.'));
 if(channel.bufferedAmount<=BUFFER_LIMIT)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const done=error=>{
   clearTimeout(timeout);channel.removeEventListener('bufferedamountlow',low);channel.removeEventListener('close',closed);
   if(error)reject(error);else resolve();
  };
  const low=()=>done();
  const closed=()=>done(Error('The room disconnected.'));
  const timeout=setTimeout(()=>done(Error('The receiver did not keep up with the transfer.')),15000);
  channel.addEventListener('bufferedamountlow',low,{once:true});channel.addEventListener('close',closed,{once:true});
  if(channel.bufferedAmount<=channel.bufferedAmountLowThreshold)low();
 });
}
export function createRoomTrackExchange(channel,{role,onOffer=()=>{},onTrack=()=>{},onStatus=()=>{},onError=()=>{},onControl=()=>{},onDecline=()=>{}}={}){
 let sendFile=null,sentChoice=null,receiving=null,offer=null,sending=false,closed=false;
 channel.binaryType='arraybuffer';channel.bufferedAmountLowThreshold=BUFFER_LIMIT/2;
 const control=data=>channel.send(JSON.stringify(data));
 const fail=error=>{close();channel.close();onError(error);};
 async function send(){
  sending=true;
  const file=sendFile;
  onStatus('Sending track…');
  for(let offset=0;offset<file.size;offset+=ROOM_CHUNK_BYTES){
   await waitWritable(channel);
   if(closed)return;
   const packet=await file.slice(offset,offset+ROOM_CHUNK_BYTES).arrayBuffer();
   if(closed)return;
   channel.send(packet);
  }
  control({kind:'done'});
  sending=false;sendFile=null;sentChoice=null;
  onStatus('Map package sent.');
 }
 function incoming(event){
  if(closed)return;
  try{
   if(event.data instanceof ArrayBuffer){
    const packet=event.data,expected=receiving&&Math.min(ROOM_CHUNK_BYTES,receiving.meta.size-receiving.size);
    if(role!=='guest'||!expected||packet.byteLength!==expected)throw Error('The sender provided an invalid map-package chunk.');
    receiving.size+=packet.byteLength;
    receiving.parts.push(packet);
    return;
   }
   if(typeof event.data!=='string'||event.data.length>CONTROL_BYTES)throw Error('The room sent an invalid message.');
   const msg=JSON.parse(event.data);
   if(msg?.kind==='match'){onControl(msg);return;}
   if(msg?.kind==='offer'&&role==='guest'&&!offer&&!receiving){
    offer=validatedTrack(msg);onOffer(offer);onStatus('A track is available. Accept only if you trust the sender.');return;
   }
   if(msg?.kind==='accept'&&role==='host'&&sendFile&&!sending){void send().catch(fail);return;}
   if(msg?.kind==='local'&&role==='host'&&sendFile&&!sending&&sentChoice?.key===msg.key){
    sendFile=null;sentChoice=null;onStatus('Your friend already has this chart and audio.');return;
   }
   if(msg?.kind==='decline'&&role==='host'&&sendFile&&!sending){sendFile=null;sentChoice=null;onStatus('Guest declined the track.');onDecline();return;}
   if(msg?.kind==='done'&&role==='guest'&&receiving?.size===receiving?.meta.size&&receiving){
    const {meta,parts}=receiving;receiving=null;
    onTrack(new Blob(parts,{type:meta.type}),meta);
    return;
   }
   throw Error('The room sent an unexpected message.');
  }catch(error){fail(error instanceof SyntaxError?Error('The room sent an invalid message.'):error);}
 }
 function close(){
  closed=true;sendFile=null;sentChoice=null;receiving=null;offer=null;
  channel.removeEventListener('message',incoming);channel.removeEventListener('close',close);
 }
 channel.addEventListener('message',incoming);channel.addEventListener('close',close);
 return {
  offer(file,choice=null){
   if(role!=='host'||sendFile||sending||closed||channel.readyState!=='open')throw Error('Wait for the guest to connect or finish the previous transfer.');
   const meta=roomTrackMetadata(file);
   sentChoice=validatedChoice(choice);control({kind:'offer',...meta,...(sentChoice?{choice:sentChoice}:{})});sendFile=file;
   onStatus('Waiting for the guest to accept.');
  },
  accept(){
   if(role!=='guest'||!offer||closed)return;
   receiving={meta:offer,parts:[],size:0};offer=null;control({kind:'accept'});onOffer(null);onStatus('Receiving track…');
  },
  useLocal(payload){
   if(role!=='guest'||!offer?.choice||closed||!payload?.file||!payload?.map||payload.key!==offer.choice.key)return false;
   const meta=offer;offer=null;control({kind:'local',key:meta.choice.key});
   onOffer(null);onTrack(payload.file,meta,payload.map);return true;
  },
  decline(){
   if(role!=='guest'||!offer||closed)return;
   offer=null;control({kind:'decline'});onOffer(null);onStatus('Track declined.');
  },
  close
 };
}
