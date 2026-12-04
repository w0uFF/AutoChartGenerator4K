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
const validProposalId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id)||Number.isSafeInteger(id)&&id>0;
function proposalIdOf(value){
 if(value===undefined)return undefined;
 if(!validProposalId(value))throw Error('The sender advertised an invalid proposal ID.');
 return value;
}
function validatedTrack(value){
 const meta=roomTrackMetadata(value);
 if(value.type!==meta.type)throw Error('The sender advertised an invalid map-package type.');
 const choice=validatedChoice(value.choice);
 const proposalId=proposalIdOf(value.proposalId);
 return {...meta,...(choice?{choice}:{}),...(proposalId===undefined?{}:{proposalId})};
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
export function createRoomTrackExchange(channel,{role,party=false,canOffer=()=>false,allowPeerOffer=()=>false,onOffer=()=>{},onTrack=()=>{},onStatus=()=>{},onError=()=>{},onControl=()=>{},onDecline=()=>{}}={}){
 let sendFile=null,sentChoice=null,sentProposalId,receiving=null,offer=null,sending=false,closed=false;
 channel.binaryType='arraybuffer';channel.bufferedAmountLowThreshold=BUFFER_LIMIT/2;
 const control=data=>channel.send(JSON.stringify(data));
 const allowsSend=party||role==='host',allowsReceive=party||role==='guest';
 const current=()=>Boolean(sendFile||sending||offer||receiving);
 const scoped=(data,id)=>id===undefined?data:{...data,proposalId:id};
 const matches=(value,id)=>!party||value===id;
 const clearSend=()=>{sending=false;sendFile=null;sentChoice=null;sentProposalId=undefined;};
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
  control(scoped({kind:'done'},sentProposalId));
  clearSend();
  onStatus('Map package sent.');
 }
 function incoming(event){
  if(closed)return;
  try{
   if(event.data instanceof ArrayBuffer){
    const packet=event.data,expected=receiving&&Math.min(ROOM_CHUNK_BYTES,receiving.meta.size-receiving.size);
    if(!allowsReceive||!expected||packet.byteLength!==expected)throw Error('The sender provided an invalid map-package chunk.');
    receiving.size+=packet.byteLength;
    receiving.parts.push(packet);
    return;
   }
   if(typeof event.data!=='string'||event.data.length>CONTROL_BYTES)throw Error('The room sent an invalid message.');
   const msg=JSON.parse(event.data);
   if(msg?.kind==='match'){onControl(msg);return;}
   if(msg?.kind==='offer'&&allowsReceive){
    const meta=validatedTrack(msg);
    if(party&&(current()||allowPeerOffer(meta)!==true)){
     control(scoped({kind:'decline'},meta.proposalId));return;
    }
    if(!offer&&!receiving){offer=meta;onOffer(offer);onStatus('A track is available. Accept only if you trust the sender.');return;}
   }
   if(allowsSend&&['accept','decline','local'].includes(msg?.kind)){
    if(party&&(!sendFile||sending||!matches(msg.proposalId,sentProposalId)))return;
    if(msg.kind==='accept'&&sendFile&&!sending){void send().catch(fail);return;}
    if(msg.kind==='local'&&sendFile&&!sending&&sentChoice?.key===msg.key){
     clearSend();onStatus('Your friend already has this chart and audio.');return;
    }
    if(msg.kind==='decline'&&sendFile&&!sending){
     const proposalId=sentProposalId;clearSend();onStatus(party?'Your friend declined the track.':'Guest declined the track.');onDecline(proposalId);return;
    }
   }
   if(msg?.kind==='done'&&allowsReceive&&receiving?.size===receiving?.meta.size&&receiving&&matches(msg.proposalId,receiving.meta.proposalId)){
    const {meta,parts}=receiving;receiving=null;
    onTrack(new Blob(parts,{type:meta.type}),meta);
    return;
   }
   throw Error('The room sent an unexpected message.');
  }catch(error){fail(error instanceof SyntaxError?Error('The room sent an invalid message.'):error);}
 }
 function close(){
  closed=true;clearSend();receiving=null;offer=null;
  channel.removeEventListener('message',incoming);channel.removeEventListener('close',close);
 }
 channel.addEventListener('message',incoming);channel.addEventListener('close',close);
 return {
  offer(file,choice=null,options={}){
   if(!allowsSend||current()||closed||channel.readyState!=='open')throw Error(party?'Wait for your friend to connect or finish the previous transfer.':'Wait for the guest to connect or finish the previous transfer.');
   const {proposalId}=typeof options==='string'||typeof options==='number'?{proposalId:options}:options;
   const meta=roomTrackMetadata(file),normalized=validatedChoice(choice),id=party?proposalIdOf(proposalId):undefined;
   const packet=scoped({kind:'offer',...meta,...(normalized?{choice:normalized}:{})},id);
   if(party&&canOffer(packet)!==true)throw Error('This map transfer is not authorized by the current lobby proposal.');
   sentChoice=normalized;sentProposalId=id;sendFile=file;
   try{control(packet);}catch(error){clearSend();throw error;}
   onStatus(party?'Waiting for your friend to accept.':'Waiting for the guest to accept.');
  },
  accept(){
   if(!allowsReceive||!offer||closed)return;
   receiving={meta:offer,parts:[],size:0};offer=null;control(scoped({kind:'accept'},receiving.meta.proposalId));onOffer(null);onStatus('Receiving track…');
  },
  useLocal(payload){
   if(!allowsReceive||!offer?.choice||closed||!payload?.file||!payload?.map||payload.key!==offer.choice.key)return false;
   const meta=offer;offer=null;control(scoped({kind:'local',key:meta.choice.key},meta.proposalId));
   onOffer(null);onTrack(payload.file,meta,payload.map);return true;
  },
  decline(){
   if(!allowsReceive||!offer||closed)return;
   const {proposalId}=offer;offer=null;control(scoped({kind:'decline'},proposalId));onOffer(null);onStatus('Track declined.');
  },
  busy:current,close
 };
}
