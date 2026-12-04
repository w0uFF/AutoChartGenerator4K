const RAW_MAX=1_000_000;
const COOP_TARGET=75;
const duelBonus=new Map([['easy',0],['normal',1],['hard',2],['expert',3]]);

export function partyDuelScore(rawScore,difficulty){
 const base=Number.isFinite(rawScore)?Math.min(RAW_MAX,Math.max(0,Math.round(rawScore))):0;
 return base+Math.round(base*(duelBonus.get(difficulty)??0)/100);
}

function meetsCoopTarget(result){
 return result!==null&&typeof result==='object'&&!Array.isArray(result)
  &&(result.finished===undefined||result.finished===true)
  &&Number.isFinite(result.accuracy)&&result.accuracy>=COOP_TARGET&&result.accuracy<=100;
}

export function partyCoopCleared(mine,theirs){
 return meetsCoopTarget(mine)&&meetsCoopTarget(theirs);
}
