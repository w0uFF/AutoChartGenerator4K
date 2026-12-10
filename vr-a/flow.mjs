const reach=.125;
const diagonalByTier={easy:0,normal:30,hard:45,expert:45,insane:45};

function transition(previous,current,dt){
  const sec=Math.max(.16,dt);
  const x=current.x-reach*current.dx-previous.x-reach*previous.dx;
  const y=current.y-reach*current.dy-previous.y-reach*previous.dy;
  const reset=Math.max(0,previous.dx*current.dx+previous.dy*current.dy);
  return Math.min(7,1/(sec*sec))*(x*x+y*y+.35*reset);
}

function options(note,anchor,beat,angle,recentGap){
  if(note.horizontal)return [{note:{...note,dx:note.horizontal,dy:0},deviation:0}];
  const grooveBeat=(note.t-anchor)/beat;
  const phase=Math.floor(grooveBeat/2+1e-6);
  const accent=grooveBeat-phase*2<1.10;
  const sway=phase%2===0?-1:1;
  const rad=angle*Math.PI/180;
  const shifts=!note.crossover&&angle&&accent&&recentGap>=.255?[0,sway,-sway]:[0];
  return shifts.map(side=>{
    const dx=Math.sin(rad)*side;
    const dy=note.dy*(side?Math.cos(rad):1);
    const x=note.row==null?note.x+side*.035:note.x;
    const deviation=side===sway?0:side===0?.025:.075;
    return {note:{...note,x,dx,dy},deviation};
  });
}

function planHand(rows,anchor,beat,angle){
  let states=[];
  const layers=[];
  for(const [i,n] of rows.entries()){
    const last=rows[i-1];
    const dt=last?n.t-last.t:Infinity;
    const nextGap=(rows[i+1]?.t??Infinity)-n.t;
    const candidates=options(n,anchor,beat,angle,Math.min(dt,nextGap));
    const next=candidates.map(({note,deviation})=>{
      if(!states.length)return {note,cost:deviation,prev:-1};
      let cost=Infinity,prev=-1;
      for(const [j,state] of states.entries()){
        const bridge=dt>Math.max(.9,beat*2.7)?0:transition(state.note,note,dt);
        const estimate=state.cost+bridge+deviation;
        if(estimate<cost){cost=estimate;prev=j;}
      }
      return {note,cost,prev};
    });
    layers.push(next);
    states=next;
  }
  if(!states.length)return [];
  let choice=states.reduce((best,row,i)=>row.cost<states[best].cost?i:best,0);
  const result=new Array(rows.length);
  for(let i=rows.length-1;i>=0;i--){
    const state=layers[i][choice];
    result[i]=state.note;
    choice=state.prev;
  }
  return result;
}

export function phraseFlow(notes,{difficulty,bpm}){
  if(!notes.length)return [];
  const angle=diagonalByTier[difficulty]??diagonalByTier.normal;
  const beat=60/(bpm>=50&&bpm<=250?bpm:120);
  const hands=[[],[]];
  for(const note of notes)hands[note.hand].push(note);
  return hands.flatMap(hand=>planHand(hand,notes[0].t,beat,angle)).sort((a,b)=>a.t-b.t||a.hand-b.hand);
}
