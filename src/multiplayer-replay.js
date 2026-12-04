import {JudgeEngine} from './engine.js';
import {MAX_REPLAY_EVENTS, createReplayQueue, sanitizeReplayEvents} from './run-replay.js';
import {publicOpponentAppearance} from './multiplayer-opponent.js';
import {normalizeNickname} from './player-profile.js';

export const REPLAY_CHUNK_EVENTS=24;
const types=['advance','hit','release'];

function metadata(raw){
 if(!raw||!Number.isSafeInteger(raw.count)||raw.count<0||raw.count>MAX_REPLAY_EVENTS
   ||!Number.isFinite(raw.offset)||Math.abs(raw.offset)>250||!Number.isFinite(raw.speed)||raw.speed<.5||raw.speed>3)return null;
 return {count:raw.count,nickname:normalizeNickname(raw.nickname),offset:raw.offset,speed:raw.speed,
  direction:['up','down','right','left'].includes(raw.direction)?raw.direction:'down',
  appearance:publicOpponentAppearance(raw.appearance)};
}

export function* roomReplayPackets(run){
 const timeline=sanitizeReplayEvents(run?.events);
 if(!timeline)return;
 const events=timeline.filter(event=>types.includes(event.type));
 const meta=metadata({...run,count:events.length});
 if(!meta)return;
 yield {phase:'begin',meta};
 for(let i=0;i<events.length;i+=REPLAY_CHUNK_EVENTS){
  const data=events.slice(i,i+REPLAY_CHUNK_EVENTS).map(({type,t,lane})=>lane==null?[t,0]:[t,types.indexOf(type),lane]);
  yield {phase:'data',at:i,data};
 }
 yield {phase:'end'};
}

export function makeRoomReplayReceiver(){
 let meta=null,events=[],closed=false;
 const reject=()=>{closed=true;events=[];return null;};
 return packet=>{
  if(closed)return null;
  if(packet.phase==='begin'){
   if(meta)return reject();
   meta=metadata(packet.meta);
   return meta?null:reject();
  }
  if(!meta)return reject();
  if(packet.phase==='data'){
   const data=packet.data;
   if(packet.at!==events.length||!Array.isArray(data)||!data.length||data.length>REPLAY_CHUNK_EVENTS||events.length+data.length>meta.count)return reject();
   const batch=data.map(row=>Array.isArray(row)&&Number.isInteger(row[1])&&row[1]>=0&&row[1]<types.length&&row.length===(row[1]===0?2:3)
    ?{type:types[row[1]],t:row[0],lane:row[2]}:null);
   const normalized=sanitizeReplayEvents(batch);
   if(!normalized||normalized[0].t<(events.at(-1)?.t??-Infinity))return reject();
   for(const event of normalized)events.push(event);
   return null;
  }
  if(packet.phase!=='end'||events.length!==meta.count)return reject();
  closed=true;
  return {...meta,events};
 };
}

export function verifyOpponentReplay(chart,replay,result,modifier){
 if(!replay||!result)return false;
 const engine=new JudgeEngine(chart,{modifier});
 createReplayQueue(replay.events,{useRecordedAdvance:true}).advance(engine,Infinity);
 const replayed=engine.result();
 return replayed.score===result.score&&replayed.maxCombo===result.maxCombo&&Math.abs(replayed.accuracy-result.accuracy)<1e-6;
}
