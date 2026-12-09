export const approachSpeed=2.65;
export const hurdleBounds=Object.freeze({inner:-.12,outer:.74,bottom:-.90,top:.30,depth:.19});
const pairedClearance=.30;
export function planAgilityGates(notes,{duration,bpm,rate=1,enabled}){
  if(!enabled)return [];
  const beat=60/(bpm>=50&&bpm<=250?bpm:120)/rate;
  const gates=[];
  let previous=-Infinity;
  for(let i=1;i<notes.length;i++){
    const a=notes[i-1].t,b=notes[i].t;
    if(b-a<Math.max(1.38,3*beat))continue;
    const t=a+Math.round((b-a)/(2*beat))*beat;
    if(t-a<.66||b-t<.66||t<6||t>duration-3||t-previous<10)continue;
    gates.push({t,side:gates.length%2===0?-1:1});
    previous=t;
  }
  return gates;
}
export function gateDepth(gate,now){return (now-gate.t)*approachSpeed;}
export function gateTouchesHead(gate,now,x,z,y=0){
  const sideX=x*gate.side;
  return Math.abs(gateDepth(gate,now)-z)<hurdleBounds.depth/2+.07&&
    sideX>=hurdleBounds.inner-.035&&sideX<=hurdleBounds.outer+.035&&
    y>=hurdleBounds.bottom-.055&&y<=hurdleBounds.top+.055;
}

export function planGateSwipes(notes,solo,{difficulty,enabled}){
  if(!enabled||!['hard','expert','insane'].includes(difficulty)||!solo.length)return {notes,gates:solo};
  const gates=[...solo],moved=new Map();
  let last=-Infinity;
  for(let i=1;i<notes.length-1;i++){
    const n=notes[i];
    if(n.crossover||n.t<solo[0].t+6||n.t-last<14||gates.some(g=>Math.abs(g.t-n.t)<9))continue;
    if(n.t-notes[i-1].t<.64||notes[i+1].t-n.t<.64)continue;
    const open=n.hand===0?-1:1;
    if((n.dx??0)*open<-.10||n.x*open<0)continue;
    const reach=Math.max(n.x*open,pairedClearance);
    if(reach>.52)continue;
    gates.push({t:n.t,side:-open,swipe:true});
    moved.set(i,{...n,x:open*reach});
    last=n.t;
  }
  return {notes:notes.map((n,i)=>moved.get(i)??n),gates:gates.sort((a,b)=>a.t-b.t)};
}
