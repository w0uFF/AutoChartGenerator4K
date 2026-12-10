export const approachSpeed=2.65;
export const hurdleBounds=Object.freeze({inner:-.12,outer:.74,bottom:-.90,top:.30,depth:.19});
const pairedClearance=.30;
const gateLimit=difficulty=>difficulty==='easy'?2:3;
export function planAgilityGates(notes,{duration,bpm,rate=1,enabled,difficulty='normal',sustains=[]}){
  if(!enabled)return [];
  const beat=60/(bpm>=50&&bpm<=250?bpm:120)/rate;
  const candidates=[];
  for(let i=1;i<notes.length;i++){
    const a=notes[i-1].t,b=notes[i].t;
    if(b-a<1.10)continue;
    const steps=Math.round((b-a)/(2*beat));
    const grid=a+steps*beat;
    let t=grid-a>=.50&&b-grid>=.50?grid:(a+b)/2;
    let sustained=false;
    for(const hold of sustains){
      const start=Math.max(a+.53,hold.t+.10),end=Math.min(b-.53,hold.end-.10);
      if(end-start<.16)continue;
      t=(start+end)/2;sustained=true;break;
    }
    if(t<8||t>duration-3)continue;
    candidates.push({t,sustained});
  }
  const picked=[];
  const max=gateLimit(difficulty);
  for(const candidate of candidates.sort((a,b)=>Number(b.sustained)-Number(a.sustained)||a.t-b.t)){
    if(picked.every(gate=>Math.abs(gate.t-candidate.t)>=Math.max(14,duration/(2*max))))picked.push(candidate);
    if(picked.length===max)break;
  }
  return picked.sort((a,b)=>a.t-b.t).map((gate,i)=>({...gate,side:i%2===0?-1:1}));
}
export function gateDepth(gate,now){return (now-gate.t)*approachSpeed;}
export function gateTouchesHead(gate,now,x,z,y=0){
  const sideX=x*gate.side;
  return Math.abs(gateDepth(gate,now)-z)<hurdleBounds.depth/2+.07&&
    sideX>=hurdleBounds.inner-.035&&sideX<=hurdleBounds.outer+.035&&
    y>=hurdleBounds.bottom-.055&&y<=hurdleBounds.top+.055;
}

export function planGateSwipes(notes,solo,{difficulty,enabled,duration=0,sustains=[]}){
  if(!enabled)return {notes,gates:[]};
  const gates=[...solo],moved=new Map();
  let last=-Infinity;
  if(['hard','expert','insane'].includes(difficulty)){
    for(let i=1;i<notes.length-1&&gates.length<gateLimit(difficulty);i++){
      const n=notes[i];
      if(n.crossover||n.t<12||n.t-last<14||gates.some(g=>Math.abs(g.t-n.t)<9))continue;
      if(n.t-notes[i-1].t<.46||notes[i+1].t-n.t<.46)continue;
      const open=n.hand===0?-1:1;
      if(n.row===2||(n.dx??0)*open<-.10||n.x*open<0)continue;
      const reach=Math.max(n.x*open,pairedClearance);
      if(reach>.52)continue;
      gates.push({t:n.t,side:-open,swipe:true});
      moved.set(i,{...n,x:open*reach});
      last=n.t;
    }
  }
  if(!gates.some(g=>g.sustained)&&notes.length>=8&&duration>=19){
    let best=null,lo=0,hi=0;
    for(const t of sustains.filter(n=>n.end-n.t>=.82).map(n=>(n.t+n.end)/2).sort((a,b)=>a-b)){
      if(t<12||t>Math.min(60,duration-4))continue;
      while(lo<notes.length&&notes[lo].t<t-.53)lo++;
      while(hi<notes.length&&notes[hi].t<=t+.53)hi++;
      const count=hi-lo;
      if(!best||count<best.count)best={t,lo,hi,count};
    }
    const maxDrop=gates.length?2:difficulty==='easy'||difficulty==='normal'?2:5;
    if(best&&best.count<=maxDrop){
      const nearest=gates.reduce((closest,gate,i)=>
        closest<0||Math.abs(gate.t-best.t)<Math.abs(gates[closest].t-best.t)?i:closest,-1);
      const replace=nearest>=0&&(gates.length>=gateLimit(difficulty)||Math.abs(gates[nearest].t-best.t)<14);
      if(replace)gates.splice(nearest,1);
      gates.push({t:best.t,side:-1,sustained:true});
      for(let i=best.lo;i<best.hi;i++)moved.set(i,null);
    }
  }
  return {notes:notes.map((n,i)=>moved.has(i)?moved.get(i):n).filter(Boolean),gates:gates.sort((a,b)=>a.t-b.t)};
}

function touchesBox(from,to,low,high){
  let start=0,end=1;
  for(let i=0;i<3;i++){
    const step=to[i]-from[i];
    if(Math.abs(step)<1e-8){
      if(from[i]<low[i]||from[i]>high[i])return false;
      continue;
    }
    const a=(low[i]-from[i])/step,b=(high[i]-from[i])/step;
    start=Math.max(start,Math.min(a,b));end=Math.min(end,Math.max(a,b));
    if(start>end)return false;
  }
  return true;
}

export function gateTouchesPaw(gate,now,paw,previous,seconds=0){
  if(!paw)return false;
  const radius=.058,halfDepth=hurdleBounds.depth/2+radius;
  const low=[hurdleBounds.inner-radius,hurdleBounds.bottom-radius,-halfDepth];
  const high=[hurdleBounds.outer+radius,hurdleBounds.top+radius,halfDepth];
  const relative=(point,time)=>[point[0]*gate.side,point[1],point[2]-gateDepth(gate,time)];
  const current=paw.map(p=>relative(p,now));
  if(touchesBox(current[0],current[1],low,high))return true;
  if(!previous||seconds<=0||seconds>.09)return false;
  const before=previous.map(p=>relative(p,now-seconds));
  for(const fraction of [0,.5,1]){
    const lerp=points=>points[0].map((v,i)=>v+(points[1][i]-v)*fraction);
    if(touchesBox(lerp(before),lerp(current),low,high))return true;
  }
  return false;
}
