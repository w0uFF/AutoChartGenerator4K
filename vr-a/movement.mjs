const limits={easy:.34,normal:.34,hard:.25,expert:.19,insane:.16};
export function planHands(notes,{difficulty,bpm}){
  if(notes.length<2)return notes;
  const min=limits[difficulty]??.34;
  const beat=60/(bpm>=50&&bpm<=250?bpm:120);
  const anchor=notes[0].t,width=14;
  let choices=[{cost:0,last:[-Infinity,-Infinity],x:[.18,.18],hand:-1,node:null}];
  for(const n of notes){
    const rows=[];
    for(const state of choices)for(let hand=0;hand<2;hand++){
      const delta=n.t-state.last[hand];
      if(delta<min)continue;
      const phrase=Math.floor((n.t-anchor)/(4*beat));
      const desired=phrase%2;
      const reach=Math.abs(n.x);
      const short=Math.max(0,.55-delta);
      const hotChange=Math.abs(reach-state.x[hand])*short;
      const alternatePenalty=state.hand===hand&&short>0 ? .19 : 0;
      const cost=state.cost+hotChange*1.3+alternatePenalty+(hand===n.hand?0:.092)+(hand===desired?0:.022);
      const last=[...state.last],x=[...state.x];last[hand]=n.t;x[hand]=reach;
      rows.push({cost,last,x,hand,node:{hand,n,prev:state.node}});
    }
    if(!rows.length)return notes;
    rows.sort((a,b)=>a.cost-b.cost);
    const distinct=new Set();
    choices=rows.filter(s=>{
      const key=[...s.last,...s.x].join('|');
      if(distinct.has(key)||distinct.size===width)return false;
      distinct.add(key);return true;
    });
  }
  const picked=[];
  let node=choices[0].node;
  while(node){picked.push(node);node=node.prev;}
  const count=[0,0];
  return picked.reverse().map(({hand,n})=>{
    const up=count[hand]++%2===1;
    return {...n,hand,x:Math.abs(n.x)*(hand===0?-1:1),y:up?-.49:-.21,dy:up?1:-1};
  });
}

export function placeNormalCrossovers(notes,{difficulty,bpm}){
  if(difficulty!=='normal'||notes.length<3)return notes;
  const beat=60/(bpm>=50&&bpm<=250?bpm:120);
  const recovery=Math.max(.82,Math.min(1.02,1.5*beat));
  const isolation=Math.max(.56,Math.min(.76,beat));
  const nextSame=new Array(notes.length);
  const next=[null,null], previous=[null,null];
  for(let i=notes.length-1;i>=0;i--){
    nextSame[i]=next[notes[i].hand];
    next[notes[i].hand]=notes[i];
  }
  let last=-Infinity,lastHand=-1;
  return notes.map((n,i)=>{
    const prior=previous[n.hand], following=nextSame[i];
    previous[n.hand]=n;
    if(!prior||!following||n.t-notes[0].t<Math.max(4,8*beat)||
      n.t-last<Math.max(8,16*beat)||(lastHand===n.hand&&n.t-last<Math.max(16,32*beat))||
      Math.abs(n.x)>.20||n.t-prior.t<recovery||following.t-n.t<recovery||
      Math.abs(prior.x)>.20||Math.abs(following.x)>.20||
      n.t-notes[i-1].t<isolation||notes[i+1].t-n.t<isolation)return n;
    last=n.t;lastHand=n.hand;
    return {...n,x:n.hand===0?.09:-.09,crossover:true};
  });
}

const crossoverTiers={hard:[.62,10],expert:[.53,7],insane:[.46,5.5]};
export function placeAdvancedCrossovers(notes,{difficulty,bpm}){
  const level=crossoverTiers[difficulty];
  if(!level||notes.length<3)return notes;
  const [reset,spacing]=level, beat=60/(bpm>=50&&bpm<=250?bpm:120);
  const rest=Math.max(reset,beat*.88);
  const previous=[null,null], following=[null,null], nextSame=[];
  for(let i=notes.length-1;i>=0;i--){
    nextSame[i]=following[notes[i].hand];
    following[notes[i].hand]=notes[i];
  }
  let last=-Infinity,lastHand=-1;
  return notes.map((n,i)=>{
    const prior=previous[n.hand], next=nextSame[i];previous[n.hand]=n;
    if(!prior||!next||n.t-notes[0].t<Math.max(3,6*beat)||n.t-last<spacing||
      (lastHand===n.hand&&n.t-last<2*spacing)||Math.abs(n.x)>.20||
      n.t-prior.t<rest||next.t-n.t<rest||n.t-notes[i-1].t<.36||notes[i+1].t-n.t<.36)return n;
    last=n.t;lastHand=n.hand;
    return {...n,x:n.hand===0?.17:-.17,crossover:true};
  });
}
