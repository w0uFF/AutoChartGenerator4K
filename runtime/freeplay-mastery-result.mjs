const freePlayCompanions=Object.freeze({
  brahtan:'beauceron',torro:'corgi',bloom:'collie',gamine:'husky',biscuit:'beagle',
  bleiz:'swiss',siouda:'aussie',spike:'malinois',billie:'staffie'
});

export function accuracyMasteryRank(hits,notes,extras=0){
  if(![hits,notes,extras].every(x=>Number.isSafeInteger(x)&&x>=0)||!notes||hits>notes||notes>1e6||extras>1e6)return null;
  const p=hits/(notes+extras);
  return p===1?'SSS':p>=.995?'SS':p>=.98?'S':p>=.92?'A':null;
}
export function normalizeVrMasteryAttempt(message){
  const {token,trackId,dog}=message??{};
  if(typeof token!=='string'||!/^[a-z0-9-]{8,80}$/iu.test(token)||
    typeof trackId!=='string'||!/^[a-z0-9][a-z0-9_-]{0,95}$/u.test(trackId)||
    !Object.hasOwn(freePlayCompanions,dog))return null;
  return {token,trackId,companionId:freePlayCompanions[dog]};
}

export function createVrMasteryGate(getProfile,award){
  let pending=null;
  return {
    clear(){pending=null;},
    start(message){
      const run=normalizeVrMasteryAttempt(message);
      pending=run?{...run,profile:getProfile()}:null;
    },
    finish(message){
      const attempt=pending;
      if(!attempt||message?.token!==attempt.token)return "";
      pending=null;
      const rank=accuracyMasteryRank(message.hits,message.notes);
      return rank?award({...attempt,rank}):"";
    }
  };
}

export function wuffRunMasteryCompanion(summary,replay){
  if(summary?.failed!==false||replay?.failed!==false||
    !Number.isFinite(replay.chart?.duration)||!Number.isFinite(summary.endAt)||
    Math.abs(summary.endAt-replay.chart.duration)>.25||
    !Object.hasOwn(freePlayCompanions,replay.companion))return null;
  if(replay.appearance!==undefined&&(!Array.isArray(replay.appearance)||
    !replay.appearance.every(change=>change?.companion===replay.companion)))return null;
  return freePlayCompanions[replay.companion];
}
