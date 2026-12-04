const dbName='wuffbeat-duel-replays:'+new URL('../',import.meta.url).pathname;
const MAX_RECORDS=32,MAX_BYTES=256*1024*1024;
const INDEX='index';
let connection;
function database(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  const request=indexedDB.open(dbName,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('replays');
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();connection=null;};resolve(db);};
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Duel replay storage is blocked by another tab.'));
 }).catch(e=>{connection=null;throw e;});
 return connection;
}
async function request(mode,operation){
 const db=await database();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('replays',mode),result=operation(tx.objectStore('replays'));
  tx.oncomplete=()=>resolve(result.result);
  tx.onabort=()=>reject(tx.error??Error('The duel replay could not be stored on this device.'));
 });
}
export const readDuelReplay=id=>request('readonly',store=>store.get(id));
export const duelReplayIds=async()=>(await request('readonly',store=>store.get(INDEX))??[]).map(row=>row.id);
export function saveDuelReplay(id,entry){
 return request('readwrite',store=>{
  const index=store.get(INDEX);
  index.onsuccess=()=>{
   const {audio,...metadata}=entry;
   const bytes=(audio?.size??0)+JSON.stringify(metadata).length*2;
   const kept=[{id,bytes},...(index.result??[]).filter(row=>row.id!==id)];
   let total=kept.reduce((sum,row)=>sum+row.bytes,0);
   while(kept.length>1&&(kept.length>MAX_RECORDS||total>MAX_BYTES)){
    const row=kept.pop();total-=row.bytes;store.delete(row.id);
   }
   store.put(entry,id);store.put(kept,INDEX);
  };
  return index;
 });
}
