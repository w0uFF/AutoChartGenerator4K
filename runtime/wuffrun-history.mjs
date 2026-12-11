import {assertRunChart} from "../wuffrun/chart.mjs?v=repeat-limit-1026";

const key="wuffbeat-run-replays:"+new URL("../",import.meta.url).pathname;
const active=new Map();
const limit=80;
let connection;
function database(){
  connection??=new Promise((resolve,reject)=>{
    const req=indexedDB.open(key,1);
    req.onupgradeneeded=()=>req.result.createObjectStore("replays",{keyPath:"id"});
    req.onsuccess=()=>{
      const db=req.result;
      db.onversionchange=()=>{db.close();connection=null;};
      resolve(db);
    };
    req.onerror=req.onblocked=()=>reject(req.error??Error("Replay storage is unavailable."));
  }).catch(error=>{connection=null;throw error;});
  return connection;
}
async function request(mode,callback){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("replays",mode),req=callback(tx.objectStore("replays"));
    tx.oncomplete=()=>resolve(req?.result);
    tx.onerror=tx.onabort=()=>reject(tx.error??Error("Could not access replay storage."));
  });
}
export function normalizeWuffRunResult(message){
  const {track,replay,score,failed}=message??{};
  if(typeof track?.id!=="string"||!track.id||track.id.length>200||typeof track.title!=="string"||replay?.version!==1||!Array.isArray(replay.events)||
    replay.events.length>50000||!Number.isFinite(replay.endedAt)||replay.endedAt<0||replay.endedAt>905)return null;
  let chart;
  try{chart=assertRunChart(replay.chart);}catch{return null;}
  if(chart.difficulty!==replay.difficulty||replay.endedAt>chart.duration+5)return null;
  let last=-1;
  for(const event of replay.events){
    if(!Number.isFinite(event?.t)||event.t<last||event.t<0||event.t>replay.endedAt+.25||!["jump","slide","paw"].includes(event.action)||typeof event.down!=="boolean")return null;
    last=event.t;
  }
  if(!Number.isInteger(score?.score)||score.score<0||score.score>1e6||!Number.isFinite(score.accuracy)||score.accuracy<0||score.accuracy>100)return null;
  const stats={};
  for(const name of ["maxCombo","total","perfect","good","miss"]){
    const value=score[name];
    if(!Number.isInteger(value)||value<0||value>chart.obstacles.length)return null;
    stats[name]=value;
  }
  if(stats.perfect+stats.good+stats.miss>stats.total||stats.total!==chart.obstacles.length)return null;
  return {trackId:track.id,title:track.title.slice(0,200),difficulty:chart.difficulty,mode:"free",gameMode:"wuffrun",
    chartVersion:"wuffrun-"+chart.version,maxCombo:stats.maxCombo,runnerStats:stats,score:score.score,accuracy:score.accuracy,failed:failed===true,endAt:replay.endedAt};
}
export function saveWuffRunReplay(id,replay,date){
  active.set(id,replay);
  if(active.size>limit)active.delete(active.keys().next().value);
  return request("readwrite",store=>{
    store.put({id,replay,date});
    const rows=store.getAll();
    rows.onsuccess=()=>{
      for(const row of rows.result.sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(limit))store.delete(row.id);
    };
  });
}
export async function readWuffRunReplay(id){
  return active.get(id)??(await request("readonly",store=>store.get(id)))?.replay??null;
}
export async function wuffRunReplayIds(){
  const ids=await request("readonly",store=>store.getAllKeys()).catch(()=>[]);
  return new Set([...active.keys(),...ids]);
}
export function clearWuffRunReplays(){
  active.clear();
  return request("readwrite",store=>store.clear());
}
