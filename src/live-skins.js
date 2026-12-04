const ROLES=['notes','hud'];
const loaded=(skin,id)=>skin?.id===id?skin:null;

function boundedLoad(load,id,timeoutMs){
 let timer;
 const request=Promise.resolve().then(()=>load(id));
 const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Skin load timed out')),timeoutMs);});
 return Promise.race([request,deadline]).finally(()=>clearTimeout(timer));
}

export function createLiveSkinUpdater({load,allowed=()=>true,current,apply,onStatus=()=>{},timeoutMs=2500}){
 const requests=new WeakMap();
 return async function update(run,ids){
  const token={};
  requests.set(run,token);
  const changed=ROLES.filter(role=>ids[role]&&(role==='notes'?run.skin.id:run.hudSkin.id)!==ids[role]);
  if(!current(run))return;
  if(!changed.length){onStatus(run,'ready');return;}
  if(run.replay||run.videoFormat||run.video||(run.autoVideo&&!run.videoNotice)){
   onStatus(run,'deferred');return;
  }
  onStatus(run,'loading');
  const results=await Promise.all(changed.map(async role=>{
   if(!allowed(ids[role],role))return [role,null];
   try{return [role,loaded(await boundedLoad(load,ids[role],timeoutMs),ids[role])];}
   catch{return [role,null];}
  }));
  if(requests.get(run)!==token||!current(run))return;
  const next=Object.fromEntries(results.filter(([,skin])=>skin));
  let unapplied=[];
  try{unapplied=apply(run,next)??[];}catch{unapplied=Object.keys(next);}
  const failed=[...results.filter(([,skin])=>!skin).map(([role])=>role),...unapplied];
  onStatus(run,failed.length?'error':'ready',failed);
 };
}

// The history format has one appearance per run. A mid-run visual change must
// not retroactively label the whole recorded run with the replacement skins.
export function replaySkinSnapshot(appearance,startSkinIds){
 return startSkinIds?{...appearance,...startSkinIds}:appearance;
}
