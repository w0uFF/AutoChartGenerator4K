const protocol='wuffbeat-group-1',mode='kibble-run-test',version=1;
const difficultySet=new Set(['easy','normal','hard','expert','insane']);
const tempoSet=new Set(['slow','standard','fast']);
const arrowSet=new Set(['visible','fade','free']);
const unique=(v)=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
function valid(settings){
 return settings&&typeof settings.track==='string'&&/^[a-z0-9_-]{1,70}$/i.test(settings.track)&&
  settings.track!=='local'&&difficultySet.has(settings.difficulty)&&tempoSet.has(settings.tempo)&&
  arrowSet.has(settings.arrows)&&typeof settings.gates==='boolean';
}
export function attachRoomStart({role,send,seats,prepare,launch,state=()=>{},now=()=>performance.now(),
 lead=2800,uuid=()=>crypto.randomUUID()}){
 let current=null,latency=null,serial=0,awaiting=new Map(),closed=false,present=false;
 const peersInVR=new Set();
 const emit=(seat,type,data={})=>send(seat,{protocol,mode,version,type,...data});
 function clear(){current=null;}
 function sync(){
  if(role!=='guest'||closed)return;
  const id=++serial,t=now();awaiting.set(id,t);
  if(awaiting.size>8)awaiting.delete(awaiting.keys().next().value);
  emit(0,'ping',{id});
 }
 function sendPrepare(run,seat){
  if(!run||run.committed||run.requested.has(seat)||!seats().includes(seat))return;
  run.requested.add(seat);
  emit(seat,'prepare',{id:run.id,settings:run.settings});
 }
 function commit(run){
  if(current!==run||!run.local||run.committed||closed||!present)return;
  const connected=new Set(seats());
  const included=[...run.accepted].filter(seat=>connected.has(seat)&&peersInVR.has(seat));
  if(!included.length)return;
  run.committed=true;
  const start=now()+lead;
  for(const seat of included)emit(seat,'start',{id:run.id,start});
  for(const seat of run.requested)if(!included.includes(seat))emit(seat,'missed',{id:run.id});
  launch(start);
  state('Starting together…');
 }
 function setPresent(value){
  if(closed)return;
  present=Boolean(value);
  if(role==='guest'){
   if(!present)clear();
   emit(0,'presence',{inVR:present});
   if(present){sync();state('Waiting for the host to start…');}
  }else if(!present){
   const run=current;
   if(run&&!run.committed){for(const seat of run.requested)emit(seat,'cancel',{id:run.id});}
   clear();
  }
 }
 function peerLeft(seat){
  peersInVR.delete(seat);current?.accepted?.delete(seat);current?.requested?.delete(seat);
  if(role==='host'&&current&&!current.committed&&peersInVR.size===0)state('Waiting for the other player…');
 }
 async function start(settings){
  if(role!=='host'||!present||!valid(settings)||current&&!current.committed||closed)return false;
  clear();
  const run={id:uuid(),settings,requested:new Set(),accepted:new Set(),local:false,committed:false};
  current=run;
  state(peersInVR.size?'Loading the track for the room…':'Waiting for the other player…');
  for(const seat of peersInVR)sendPrepare(run,seat);
  try{run.local=Boolean(await prepare(settings));}catch{}
  if(current!==run||closed)return false;
  if(!run.local){
   for(const seat of run.requested)emit(seat,'cancel',{id:run.id});
   clear();state('The track could not start on the host.');return false;
  }
  commit(run);
  return true;
 }
 function acknowledge(run){
  if(run?.local&&latency&&!run.acked){run.acked=true;emit(0,'loaded',{id:run.id});}
 }
 function receive(seat,message){
  if(!message||message.protocol!==protocol||message.mode!==mode||message.version!==version||closed)return;
  if(role==='host'){
   if(!seats().includes(seat)||seat<=0)return;
   if(message.type==='ping'&&Number.isSafeInteger(message.id)&&message.id>0){
    emit(seat,'pong',{id:message.id,host:now()});return;
   }
   const run=current;
   if(message.type==='presence'&&typeof message.inVR==='boolean'){
    if(message.inVR){
     peersInVR.add(seat);
     if(run&&!run.committed){state('Other player in VR. Loading the track…');sendPrepare(run,seat);}
    }else peerLeft(seat);
   }
   if(message.type==='loaded'&&run&&!run.committed&&message.id===run.id&&run.requested.has(seat)&&peersInVR.has(seat)){
    run.accepted.add(seat);commit(run);
   }
   return;
  }
  if(seat!==0)return;
  if(message.type==='pong'){
   const sent=awaiting.get(message.id);if(sent===undefined||!Number.isFinite(message.host))return;
   awaiting.delete(message.id);
   const elapsed=now()-sent,offset=message.host-sent-elapsed/2;
   if(elapsed>=0&&elapsed<2000&&(!latency||elapsed<=latency.elapsed||now()-latency.checked>15000))
    latency={elapsed,offset,checked:now()};
   acknowledge(current);
   return;
  }
  if(!unique(message.id))return;
  if(message.type==='prepare'&&present&&valid(message.settings)){
   if(current?.id===message.id)return;
   clear();
   const run={id:message.id,local:false,committed:false};current=run;
   sync();
   state('Loading the host’s track…');
   void Promise.resolve().then(()=>prepare(message.settings)).then(result=>{
    if(current!==run||closed)return;
    run.local=Boolean(result);
    state(run.local?'Track loaded. Waiting for the countdown…':'The host’s track could not load here.');
    acknowledge(run);
   }).catch(()=>{if(current===run)state('The host’s track could not load here.');});
   return;
  }
  const run=current;
  if(!run||message.id!==run.id||run.committed)return;
  if(message.type==='cancel'){clear();state('The host cancelled. Waiting for the next start…');return;}
  if(message.type==='missed'){clear();state('This run already started. Stay in the room for the next track.');return;}
  if(message.type!=='start'||!run.local||!latency||!Number.isFinite(message.start))return;
  const target=message.start-latency.offset;
  if(target<now()-750||target>now()+10000){state('Could not sync this run. Stay for the next track.');return;}
  run.committed=true;launch(target);state('Starting together…');
 }
 function close(){closed=true;clear();awaiting.clear();}
 return {start,receive,sync,setPresent,peerLeft,close};
}
