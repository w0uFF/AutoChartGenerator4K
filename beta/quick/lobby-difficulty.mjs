const ORDER=["easy","normal","hard","expert"];

export function preferredLobbyDifficulty(recent, available){
  const indices=recent.map(level=>ORDER.indexOf(level)).filter(index=>index!==-1).slice(0,5);
  const mean=indices.length?indices.reduce((sum,value)=>sum+value,0)/indices.length:1;
  return ORDER.filter(level=>available.includes(level)).sort((a,b)=>
    Math.abs(ORDER.indexOf(a)-mean)-Math.abs(ORDER.indexOf(b)-mean)||ORDER.indexOf(a)-ORDER.indexOf(b))[0]??"";
}
