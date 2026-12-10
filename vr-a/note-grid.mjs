export const gridColumns=Object.freeze([-.62,-.255,.255,.62]);
export const gridRows=Object.freeze([-.58,-.30,-.055]);
const tiers={
 easy:{high:false,highInterval:Infinity,settle:.72},
 normal:{high:false,highInterval:Infinity,settle:.64},
 hard:{high:true,highInterval:2.7,settle:.57},
 expert:{high:true,highInterval:1.75,settle:.47},
 insane:{high:true,highInterval:1.30,settle:.42}
};
export function placeGridNotes(notes,{difficulty,bpm}){
 const tier=tiers[difficulty]??tiers.normal;
 const beat=60/(bpm>=50&&bpm<=250?bpm:120);
 const anchor=notes[0]?.t??0;
 const hands=[[],[]];
 for(const [index,note] of notes.entries())hands[note.hand].push({index,note});
 const next=[...notes];
 for(const hand of hands){
  let highAt=-Infinity,horizontalAt=-Infinity;
  for(const [i,{index,note}] of hand.entries()){
   const prev=hand[i-1]?.note,after=hand[i+1]?.note;
   const earlier=note.t-(prev?.t??note.t),later=(after?.t??note.t)-note.t;
   const nearPrevious=note.t-(notes[index-1]?.t??-Infinity);
   const nearNext=(notes[index+1]?.t??Infinity)-note.t;
   const paired=Math.min(nearPrevious,nearNext)<=.009;
   const settle=Math.min(earlier,later);
   const outer=Math.abs(note.x)>.4;
   const x=note.crossover?note.x:Math.sign(note.x)*(outer?.62:.255);
   const slot=((note.t-anchor)/beat)%4;
   const accent=slot<.54||slot>3.70;
   let row=note.dy>0?0:1,horizontal=0;
   if(!note.crossover&&!paired){
    if(tier.high&&!outer&&note.dy<0&&accent&&settle>=tier.settle&&note.t-highAt>=tier.highInterval){
     row=2;highAt=note.t;
    }else if(difficulty!=='easy'&&note.dy>0&&!outer&&accent&&settle>=tier.settle+.10)row=1;
    if((difficulty==='expert'||difficulty==='insane')&&row===1&&!outer&&prev&&after&&
      settle>=.80&&Math.min(nearPrevious,nearNext)>=.30&&note.t-horizontalAt>=4&&Math.abs(after.x-prev.x)>.32){
     horizontal=Math.sign(after.x-prev.x);horizontalAt=note.t;
    }
   }
   next[index]={...note,x,y:gridRows[row],row,...(horizontal?{horizontal}:{})};
  }
 }
 return next;
}
