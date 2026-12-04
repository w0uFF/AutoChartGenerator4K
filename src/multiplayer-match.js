import {makeRoomReplayReceiver,roomReplayPackets} from './multiplayer-replay.js';
import {validOpponentSnapshot} from './multiplayer-opponent.js';
const levels=new Set(['easy','normal','hard','expert']);
const validKey=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const WAIT_MS=6500;
export const roomMapKey=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');

export function estimateRoomClock(samples){
 const good=samples.filter(({sent,remote,received})=>[sent,remote,received].every(Number.isFinite)&&received>=sent&&received-sent<=1000);
 if(good.length<3)throw Error('Connection is too slow to sync a match. Try again.');
 const best=good.sort((a,b)=>(a.received-a.sent)-(b.received-b.sent)).slice(0,3);
 const offsets=best.map(({sent,remote,received})=>remote-(sent+received)/2).sort((a,b)=>a-b);
 return offsets[1];
}

export function createRoomMatch({role,send,clock=()=>performance.now(),onChange=()=>{},onStart=()=>{},onResult=()=>{},onLoaded=()=>{},onProgress=()=>{},onReplay=()=>{},waitWritable=async()=>{}}){
 let key=null,difficulty=null,local=false,remote=false,round=null,serial=0,probes=null,lastProgress=0,receiver=null;
 const change=()=>onChange({difficulty,local,remote,running:round!=null,busy:probes!=null});
 const emit=(op,rest={})=>send({kind:'match',op,...rest});
 const same=m=>key&&m.key===key;
 const fail=()=>{
  if(!probes)return;
  clearTimeout(probes.timer);probes=null;change();
 };
 const start=(id,deadline)=>{
  if(round!=null)return;
  round=id;receiver=makeRoomReplayReceiver();change();onStart({difficulty,deadline});
 };
 function select(nextKey,nextDifficulty){
  if(!validKey(nextKey))throw Error('Invalid map version.');
  fail();key=nextKey;difficulty=levels.has(nextDifficulty)?nextDifficulty:null;local=false;remote=false;round=null;change();
 }
 function loaded(){if(role==='guest'&&key)emit('loaded',{key});}
 function configure(level){
  if(!key||role!=='host'||!levels.has(level)||round!=null)return;
  fail();difficulty=level;local=false;remote=false;emit('setup',{key,difficulty});change();
 }
 function ready(value){
  if(!key||!difficulty||round!=null)return;
  local=Boolean(value);emit('ready',{key,difficulty,value:local});change();
 }
 function schedule(){
  if(role!=='host'||!key||!difficulty||!local||!remote||round!=null||probes)return;
  const id=++serial, sent=new Map(), samples=[];
  probes={id,sent,samples,timer:setTimeout(()=>{fail();onChange({difficulty,local,remote,error:'Could not synchronize the connection. Try again.'});},2200)};
  change();
  for(let i=0;i<5;i++)setTimeout(()=>{
   if(probes?.id!==id)return;
   sent.set(i,clock());emit('ping',{id,i});
  },i*35);
 }
 function receive(m){
  if(!m||m.kind!=='match')return;
  if(role==='guest'&&m.op==='ping'&&Number.isSafeInteger(m.id)&&m.id>0&&Number.isInteger(m.i)&&m.i>=0&&m.i<5){
   emit('pong',{id:m.id,i:m.i,stamp:clock()});return;
  }
  if(role==='host'&&m.op==='pong'&&probes&&m.id===probes.id&&probes.sent.has(m.i)&&Number.isFinite(m.stamp)){
   const current=probes, sent=current.sent.get(m.i);current.sent.delete(m.i);
   current.samples.push({sent,remote:m.stamp,received:clock()});
   if(current.samples.length<5)return;
   fail();if(!local||!remote||round!=null)return;
   try{
    const offset=estimateRoomClock(current.samples);
    const deadline=clock()+WAIT_MS;
    emit('start',{key,difficulty,id:current.id,deadline:deadline+offset});start(current.id,deadline);
   }catch(error){onChange({difficulty,local,remote,error:error.message});}
   return;
  }
  if(!same(m))return;
  if(role==='host'&&m.op==='loaded'){onLoaded();return;}
  if(role==='guest'&&m.op==='setup'&&levels.has(m.difficulty)&&round==null){
   difficulty=m.difficulty;local=false;remote=false;change();return;
  }
  if(m.difficulty!==difficulty)return;
  if(m.op==='ready'&&typeof m.value==='boolean'&&round==null){remote=m.value;if(!remote)fail();change();return;}
  if(role==='guest'&&m.op==='start'&&local&&round==null&&Number.isSafeInteger(m.id)&&m.id>0&&Number.isFinite(m.deadline)){
   const left=m.deadline-clock();
   if(left>=1500&&left<=9000){start(m.id,m.deadline);return;}
   ready(false);onChange({difficulty,local,remote,error:'Missed the synced countdown. Ready up again.'});return;
  }
  if(m.op==='progress'&&round!=null&&m.id===round&&validOpponentSnapshot(m.snapshot)&&clock()-lastProgress>=30){
   lastProgress=clock();onProgress(m.snapshot);return;
  }
  if(m.op==='replay'&&round!=null&&m.id===round){
   const replay=receiver?.(m.packet??{});
   if(replay)onReplay(replay);
   return;
  }
  if(m.op==='result'&&round!=null&&m.id===round&&validResult(m.result))onResult(m.result);
 }
 function progress(snapshot){if(round!=null&&validOpponentSnapshot(snapshot))emit('progress',{key,difficulty,id:round,snapshot});}
 function report(result){
  if(round!=null&&validResult(result))emit('result',{key,difficulty,id:round,result});
 }
 async function sendReplay(replay){
  const id=round;
  if(id==null)return;
  for(const packet of roomReplayPackets(replay)){
   await waitWritable();
   if(round!==id)return;
   emit('replay',{key,difficulty,id,packet});
  }
 }
 function close(){fail();key=null;difficulty=null;local=false;remote=false;round=null;}
 return {select,loaded,configure,ready,schedule,receive,progress,report,sendReplay,close};
}
function validResult(r){return Boolean(r&&Number.isSafeInteger(r.score)&&r.score>=0&&r.score<=1000000000&&Number.isFinite(r.accuracy)&&r.accuracy>=0&&r.accuracy<=100&&Number.isSafeInteger(r.maxCombo)&&r.maxCombo>=0&&r.maxCombo<=1000000);}
