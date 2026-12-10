const attackRules={
 easy:{gap:.48,horizon:1.75,pace:1.04},
 normal:{gap:.36,horizon:1.52,pace:1.10},
 hard:{gap:.27,horizon:1.42,pace:1.16},
 expert:{gap:.17,horizon:1.30,pace:1.20},
 insane:{gap:.12,horizon:1.18,pace:1.22}
};
const doubleWindow=.009;
const settings=difficulty=>attackRules[difficulty]??attackRules.normal;

export function spaceAttacks(rows,difficulty){
 const {gap}=settings(difficulty), groups=[];
 for(const note of rows){
  const last=groups[groups.length-1];
  if(last&&note.t-last.t<=doubleWindow){
   if(!last.notes.some(n=>n.hand===note.hand))last.notes.push(note);
  }else groups.push({t:note.t,notes:[note]});
 }
 const scores=[0],chosen=[],parents=[];
 let eligible=-1;
 for(const [i,group] of groups.entries()){
  while(eligible+1<i&&groups[eligible+1].t<=group.t-gap+1e-8)eligible++;
  const score=scores[eligible+1]+(group.notes.length===2?1.42:1);
  chosen[i]=score>scores[i]+1e-8;
  scores[i+1]=chosen[i]?score:scores[i];parents[i]=eligible;
 }
 const selected=[];
 for(let i=groups.length-1;i>=0;){
  if(chosen[i]){selected.push(groups[i]);i=parents[i];}
  else i--;
 }
 return selected.reverse().flatMap(({notes})=>notes);
}

export function openDoubles(rows){
 return rows.map((note,i)=>{
  const previous=rows[i-1],next=rows[i+1];
  const paired=(previous?.hand!==note.hand&&note.t-previous?.t<=doubleWindow)||
   (next?.hand!==note.hand&&next?.t-note.t<=doubleWindow);
  return paired?{...note,x:(note.hand===0?-1:1)*Math.max(Math.abs(note.x),.29)}:note;
 });
}

export function noteApproach(difficulty,speed=1){
 const {pace,horizon}=settings(difficulty);
 const selected=Number.isFinite(speed)?Math.min(1.75,Math.max(.75,speed)):1;
 return {speed:pace*selected,horizon:Math.max(.88,Math.min(2.05,horizon/Math.sqrt(selected)))};
}
