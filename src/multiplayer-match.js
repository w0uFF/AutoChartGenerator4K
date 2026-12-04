import {gameplayModifier} from './gameplay-modifiers.js';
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

export function createRoomMatch({party=false,role,send,clock=()=>performance.now(),onChange=()=>{},onStart=()=>{},onResult=()=>{},onLoaded=()=>{},onProgress=()=>{},onReplay=()=>{},onAbort=()=>{},waitWritable=async()=>{}}){
 if(party)return createPartyMatch({role,send,clock,onChange,onStart,onResult,onLoaded,onProgress,onReplay,onAbort,waitWritable});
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

const STANDARD_MODIFIER='standard';
const recognizedWireModifier=value=>value===undefined?STANDARD_MODIFIER:typeof value==='string'&&gameplayModifier(value)===value?value:null;

function createPartyMatch({role,send,clock,onChange,onStart,onResult,onLoaded,onProgress,onReplay,onAbort,waitWritable}){
 let key=null,difficulty=null,opponentDifficulty=null,modifier=STANDARD_MODIFIER,opponentModifier=STANDARD_MODIFIER,peerModifiers=false,allowed=new Set(),local=false,remote=false,round=null,serial=0,lastId=0,probes=null,roleEpoch=0;
 const change=extra=>onChange({difficulty,opponentDifficulty,modifier,opponentModifier,local,remote,running:round!=null,busy:probes!=null,
  localDone:round?.localDone??false,remoteDone:round?.remoteDone??false,...extra});
 const emit=(op,rest={})=>send({kind:'match',party:2,key,op,...(roleEpoch?{roleEpoch}:{}),...rest});
 const tell=()=>{if(key&&difficulty)emit('ready',{after:lastId,difficulty,modifier,value:local});};
 function stopProbes(){
  if(!probes)return;
  clearTimeout(probes.timer);probes=null;
 }
 function settle(){
  stopProbes();round=null;local=false;remote=false;
 }
 function start(id,deadline,announcement){
  stopProbes();lastId=id;
  const current={id,difficulty,opponentDifficulty,modifier,opponentModifier,receiver:makeRoomReplayReceiver(),localDone:false,remoteDone:false,lastProgress:-Infinity};
  round=current;
  if(announcement)emit('start',announcement);
  if(round===current){change();onStart({difficulty,opponentDifficulty,modifier,opponentModifier,deadline});}
 }
 function select(nextKey,nextDifficulty,allowedLevels=levels,nextModifier){
  if(!validKey(nextKey))throw Error('Invalid map version.');
  if(round)abort();
  settle();
  allowed=new Set((Array.isArray(allowedLevels)||allowedLevels instanceof Set?[...allowedLevels]:[]).filter(level=>levels.has(level)));
  key=nextKey;
  difficulty=allowed.has(nextDifficulty)?nextDifficulty:allowed.values().next().value??null;
  if(nextModifier!==undefined)modifier=gameplayModifier(nextModifier);
  opponentDifficulty=null;opponentModifier=STANDARD_MODIFIER;peerModifiers=false;
  tell();change();
 }
 function setRole(nextRole){
  if((nextRole!=='host'&&nextRole!=='guest')||round||probes)return false;
  if(role===nextRole)return true;
  role=nextRole;roleEpoch++;local=false;remote=false;
  tell();change();return true;
 }
 function loaded(){if(role==='guest'&&key){emit('loaded',{});tell();}}
 function end(){
  if(!round?.localDone||!round?.remoteDone)return false;
  const {id}=round;settle();emit('end',{id});change();return true;
 }
 function configure(level){
  if(!key||!allowed.has(level)||difficulty===level)return;
  if(round&&!end())return;
  stopProbes();difficulty=level;local=false;tell();change();
 }
 function configureModifier(value){
  const next=recognizedWireModifier(value);
  if(value===undefined||!next||next===modifier)return;
  if(round&&!end())return;
  stopProbes();modifier=next;local=false;tell();change();
 }
 function ready(value){
  if(!key||!difficulty)return;
  if(round&&!end())return;
  const next=Boolean(value);
  if(!next)stopProbes();
  local=next;tell();change();
 }
 function abort(){
  if(!round){
   if(probes){stopProbes();local=false;tell();change();}
   return false;
  }
  const {id}=round;settle();emit('abort',{id});change();return true;
 }
 function schedule(){
  if(role!=='host'||!key||!difficulty||!opponentDifficulty||!local||!remote||round||probes)return;
  if(modifier!==STANDARD_MODIFIER&&!peerModifiers){
   change({error:'Your friend’s client does not support timing modifiers. Use Standard or have them update.'});return;
  }
  const id=serial=Math.max(lastId,serial)+1;
  const after=lastId,sent=new Map(),samples=[];
  probes={id,after,sent,samples,timer:setTimeout(()=>{
   stopProbes();change({error:'Could not synchronize the connection. Try again.'});
  },2200)};
  change();
  for(let i=0;i<5;i++)setTimeout(()=>{
   if(probes?.id!==id)return;
   sent.set(i,clock());emit('ping',{id,after,i});
  },i*35);
 }
 const validPosition=m=>Number.isSafeInteger(m.id)&&m.id>lastId&&m.after===lastId;
 function receive(m){
  if(!key||!m||m.kind!=='match'||m.party!==2||m.key!==key||(m.roleEpoch??0)!==roleEpoch)return;
  if(role==='host'&&m.op==='loaded'){onLoaded();tell();return;}
  if(m.op==='ready'&&!round&&m.after===lastId&&allowed.has(m.difficulty)&&typeof m.value==='boolean'){
   const receivedModifier=recognizedWireModifier(m.modifier);
   if(!receivedModifier)return;
   if(!m.value||opponentDifficulty!==m.difficulty||opponentModifier!==receivedModifier)stopProbes();
   opponentDifficulty=m.difficulty;opponentModifier=receivedModifier;peerModifiers=m.modifier!==undefined;
   remote=m.value;change();return;
  }
  if(role==='guest'&&m.op==='ping'&&validPosition(m)&&Number.isInteger(m.i)&&m.i>=0&&m.i<5){
   if(local&&remote&&!round)emit('pong',{id:m.id,after:lastId,i:m.i,stamp:clock()});
   return;
  }
  if(role==='host'&&m.op==='pong'&&probes&&m.id===probes.id&&m.after===probes.after&&probes.sent.has(m.i)&&Number.isFinite(m.stamp)){
   const current=probes,sent=current.sent.get(m.i);current.sent.delete(m.i);
   current.samples.push({sent,remote:m.stamp,received:clock()});
   if(current.samples.length<5)return;
   stopProbes();if(!local||!remote||round)return;
   try{
    const offset=estimateRoomClock(current.samples),deadline=clock()+WAIT_MS;
    const player=difficulty,opponent=opponentDifficulty;
    start(current.id,deadline,{id:current.id,after:current.after,difficulty:player,opponentDifficulty:opponent,modifier,opponentModifier,deadline:deadline+offset});
   }catch(error){change({error:error.message});}
   return;
  }
  if(role==='guest'&&m.op==='start'&&!round&&validPosition(m)&&Number.isFinite(m.deadline)){
   const left=m.deadline-clock();
   if(local&&remote&&m.difficulty===opponentDifficulty&&m.opponentDifficulty===difficulty
    &&recognizedWireModifier(m.modifier)===opponentModifier&&recognizedWireModifier(m.opponentModifier)===modifier&&left>=1500&&left<=9000){start(m.id,m.deadline);return;}
   lastId=m.id;settle();emit('abort',{id:lastId});change({error:'Missed the synced countdown or a player changed difficulty or timing. Ready up again.'});return;
  }
  if(!round||m.id!==round.id)return;
  if(m.op==='abort'){
   const abortedId=round.id;settle();change();onAbort({id:abortedId});return;
  }
  if(m.op==='end'&&round.localDone&&round.remoteDone){settle();change();return;}
  if(m.difficulty!==round.opponentDifficulty||recognizedWireModifier(m.modifier)!==round.opponentModifier)return;
  if(m.op==='progress'&&!round.remoteDone&&validOpponentSnapshot(m.snapshot)&&clock()-round.lastProgress>=30){
   round.lastProgress=clock();onProgress(m.snapshot);return;
  }
  if(m.op==='replay'){
   const replay=round.receiver(m.packet??{});
   if(replay)onReplay(replay);return;
  }
  if(m.op==='result'&&!round.remoteDone&&validResult(m.result)){
   round.remoteDone=true;change();onResult(m.result);
  }
 }
 function progress(snapshot){
  if(round&&!round.localDone&&validOpponentSnapshot(snapshot))emit('progress',{difficulty:round.difficulty,modifier:round.modifier,id:round.id,snapshot});
 }
 function report(result){
  if(!round||round.localDone||!validResult(result))return;
  round.localDone=true;
  emit('result',{difficulty:round.difficulty,modifier:round.modifier,id:round.id,result});change();
 }
 async function sendReplay(replay){
  const current=round;
  if(!current)return;
  for(const packet of roomReplayPackets(replay)){
   await waitWritable();
   if(round!==current)return;
   emit('replay',{difficulty:current.difficulty,modifier:current.modifier,id:current.id,packet});
  }
 }
 function close(){settle();key=null;difficulty=null;opponentDifficulty=null;modifier=STANDARD_MODIFIER;opponentModifier=STANDARD_MODIFIER;peerModifiers=false;allowed.clear();lastId=0;serial=0;roleEpoch=0;}
 return {select,loaded,configure,configureModifier,ready,schedule,receive,progress,report,sendReplay,end,abort,setRole,close};
}
