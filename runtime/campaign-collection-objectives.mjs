const LEVELS = ["easy","normal","hard","expert"];
const SLOT_IDS = ["precision","combo","clean","holds"];
const JUDGMENTS = ["Marvelous","Perfect","Great","Good","Bad","Miss"];
const finiteCount = (value,max) => Number.isSafeInteger(value) && value>=0 && value<=max;
const measure = (count,ratio) => Math.min(count,Math.max(1,Math.ceil(count*ratio)));
const number = new Intl.NumberFormat("en");
const countName = (count,singular,plural=singular+"s")=>number.format(count)+" "+(count===1?singular:plural);

function stageStyle(trackId) {
  let hash=2166136261;
  for(const char of String(trackId))hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

export function collectionObjectiveGoals(trackId,difficulty,chart) {
  const level=LEVELS.indexOf(difficulty), notes=chart?.notes;
  if(level<0||!Array.isArray(notes)||!notes.length)return [];
  const count=notes.length;
  const holds=notes.reduce((n,note)=>n+Number(Number.isFinite(note?.t)&&Number.isFinite(note?.end)&&note.end>note.t),0);
  const style=stageStyle(trackId);
  const precision=style%3!==0||count<8;
  const precisionTarget=precision ? 81+level*2+((style>>>5)%7) : measure(count,.28+level*.045+((style>>>6)%5)*.045);
  const combo=measure(count,.35+level*.04+((style>>>8)%5)*.055);
  const focusId=holds>=4?"holds":"clean"; // Keep the legacy reward key for each chart type.
  const focusKind=holds>0&&(holds>=4||(style>>>13)%3===0)?"holds":(style>>>13)%2?"great":"good";
  const focus=focusKind==="holds"?measure(holds,.65+level*.045+((style>>>18)%4)*.06):
    measure(count,focusKind==="great"?.56+level*.035+((style>>>18)%4)*.05:.72+level*.03+((style>>>18)%4)*.05);
  return [
    {id:"precision",metric:precision?"accuracy":"perfect",title:precision?"Precision":"Perfect timing",target:precisionTarget,
      detail:precision?`Finish with ${precisionTarget}% accuracy`:`Land ${countName(precisionTarget,"Perfect-or-better hit")}`},
    {id:"combo",metric:"combo",title:"Flow",target:combo,detail:`Reach a ${number.format(combo)}-note combo`},
    {id:focusId,metric:focusKind,title:focusKind==="holds"?"Long-note control":focusKind==="great"?"Clean hits":"Note coverage",target:focus,
      detail:focusKind==="holds"?`Complete ${countName(focus,"hold")}`:`Land ${countName(focus,focusKind==="great"?"Great-or-better hit":"Good-or-better hit")}`}
  ];
}

export function earnedCollectionObjectives(trackId,difficulty,chart,result) {
  const goals=collectionObjectiveGoals(trackId,difficulty,chart);
  if(!goals.length)return [];
  const count=chart.notes.length, counts=result?.counts;
  if(!counts||result.total!==count)return [];
  const grades=JUDGMENTS.map(grade=>counts[grade]??0);
  if(!grades.every((value,index)=>finiteCount(value,index===JUDGMENTS.length-1?1_000_000:count))||
      grades.reduce((sum,value)=>sum+value,0)<count)return [];
  const [marvelous,perfect,great,good,bad]=grades;
  if(marvelous+perfect+great+good+bad>count)return [];
  const {maxCombo,accuracy,completedHolds}=result;
  const values={accuracy:Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=100?accuracy:0,
    combo:finiteCount(maxCombo,count)?maxCombo:0,
    holds:finiteCount(completedHolds,count)?completedHolds:0,
    perfect:marvelous+perfect,great:marvelous+perfect+great,good:marvelous+perfect+great+good};
  return goals.filter(({metric,target})=>values[metric]>=target).map(({id})=>id);
}

export function collectedObjectiveMedals(trackId,medals,walletGoals) {
  const result=new Set();
  for(const level of LEVELS){
    const previous=medals?.[trackId+"/"+level];
    if(Array.isArray(previous))for(const id of previous)if(SLOT_IDS.includes(id))result.add(id);
  }
  for(const id of SLOT_IDS)if(walletGoals?.includes(trackId+":"+id))result.add(id);
  return result;
}
