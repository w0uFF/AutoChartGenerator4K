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
