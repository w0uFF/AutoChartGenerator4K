import {projectedPlayfield} from '../runtime/stage-camera.mjs?v=1';

const colors=['#73dc80','#f3716e','#f8d466','#7bbffe','#ffa15e'];
const depth=[0,1.08];
export const approachLead=1.65;
export function highwaySettings(value) {return value==='2d'?'2d':'perspective';}
export function createHighway(width,height,frets,view){
  const field=projectedPlayfield(width,height,highwaySettings(view)==='2d'?'down':'perspective');
  return {
    ...field, lane: (i,p,z) => field.project((i+.5)/frets,p,z),
    widthAt: p => (field.project(1,p)[0]-field.project(0,p)[0])/frets
  };
}
export function paintHighway(ctx,{width,height,frets,view,now=0,state=null,notes=[]}){
  const h=createHighway(width,height,frets,view);
  const polygon=(points,fill)=>{
    ctx.beginPath();ctx.moveTo(...points[0]);points.slice(1).forEach(p=>ctx.lineTo(...p));ctx.closePath();
    ctx.fillStyle=fill;ctx.fill();
  };
  const quad=(u0,u1,p0,p1,z=0)=>[h.project(u0,p0,z),h.project(u1,p0,z),h.project(u1,p1,z),h.project(u0,p1,z)];
  const line=(from,to,color,width=1)=>{
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.stroke();
  };
  const oval=(x,y,w,sz,fill,stroke=null)=>{
    ctx.beginPath();ctx.ellipse(x,y,w,sz,0,0,Math.PI*2);
    ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(2,w*.11);ctx.stroke();}
  };
  const glyph=(lane,p,kind,receptor=false,active=false)=>{
    const color=colors[lane], perspective=h.perspective;
    const radius=h.widthAt(p)*.29, ratio=h.depthScale(p);
    const lift=perspective?(receptor?.012:.024):0;
    const [x,y]=h.lane(lane,p,lift), thickness=perspective?Math.max(1.5,8*ratio):0;
    const tall=radius*(perspective?.34:.32);
    if(kind==='tap'){
      const diamond=offset=>[[x,y-tall*1.45+offset],[x+radius,y+offset],[x,y+tall*1.45+offset],[x-radius,y+offset]];
      if(thickness)polygon(diamond(thickness),'#120d17');
      polygon(diamond(0),color);polygon([[x,y-tall*.7],[x+radius*.53,y],[x,y+tall*.7],[x-radius*.53,y]],'#fff9e7');
    }else{
      if(thickness)oval(x,y+thickness,radius,tall,'#120d17');
      if(receptor)oval(x,y,radius,tall,active?color:'#271e29',color);
      else if(kind==='hopo')oval(x,y,radius,tall,'#251d27',color);
      else{
        oval(x,y,radius,tall,color);
        if(perspective)oval(x,y-1,radius*.62,tall*.56,color+'aa','#fff5dcaa');
      }
    }
  };
  ctx.clearRect(0,0,width,height);
  const gradient=ctx.createLinearGradient(0,h.project(.5,0)[1],0,h.project(.5,1.08)[1]);
  gradient.addColorStop(0,'#2c2333');gradient.addColorStop(.83,'#17121f');gradient.addColorStop(1,'#221828');
  polygon(quad(0,1,...depth),gradient);
  for(let i=0;i<frets;i++){
    polygon(quad(i/frets,(i+1)/frets,...depth),colors[i]+'13');
    if(i>0)line(h.project(i/frets,0),h.project(i/frets,1.08),'#a899a344',1.25);
  }
  for(const u of [0,1])line(h.project(u,0),h.project(u,1.08),'#d0a4af',2.4);
  polygon(quad(0,1,.985,1.015),'#e2c6aa44');
  line(h.project(0,1),h.project(1,1),'#efd5ae',2);
  for(let i=0;i<frets;i++)glyph(i,1,'strum',true,Boolean(state?.held & (1<<i)));
  if(!state)return;
  const progress=t=>1-(t-now)/approachLead;
  const upcoming=[];
  for(let i=state.index;i<notes.length;i++){
    const n=notes[i];
    if(progress(n.t)<0)break;
    upcoming.push(n);
  }
  if(state.sustain)upcoming.unshift(state.sustain);
  for(let i=upcoming.length-1;i>=0;i--){
    const n=upcoming[i], head=progress(n.t), held=n===state.sustain;
    if(!held&&head>1.08)continue;
    if(!n.frets.length){
      polygon(quad(.04,.96,Math.max(0,head-.008),head+.008,.017),'#be95ec');continue;
    }
    for(const lane of n.frets){
      if(n.end&&progress(n.end)<1){
        const center=(lane+.5)/frets, half=.037/frets;
        polygon(quad(center-half,center+half,Math.max(0,progress(n.end)),held?1:head,.001),colors[lane]+'cb');
      }
      if(!held)glyph(lane,head,n.kind);
    }
  }
}
