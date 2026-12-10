import {paintFretSplash} from '../runtime/stage-hit-effects.mjs?v=1';
import {projectedPlayfield} from '../runtime/stage-camera.mjs?v=1';
import {ProjectedCanvasPainter, drawPerspectiveSurface, drawPerspectiveHitLine, drawAlt3DMarker, perspectiveNoteFinish, HOPO_RING_DARK, HOPO_RING_LIGHT, prism, quad}
  from '../runtime/stage-perspective-style.mjs?v=3';

import {stageHighwayTheme} from './highway-themes.mjs?v=1';

const colors=['#73dc80','#f3716e','#f8d466','#7bbffe','#ffa15e'];
const depth=[0,1.08];
export const approachLead=1.65;
export function highwaySettings(value) {return value==='2d'?'2d':'perspective';}
export function createHighway(width,height,frets,view,expanded=false){
  const grow=expanded&&frets===5?1.25:1;
  const base=projectedPlayfield(width/grow,height,highwaySettings(view)==='2d'?'down':'perspective');
  const field=grow===1?base:{...base,span:base.span*grow,frame:{...base.frame,x:base.frame.x*grow,w:base.frame.w*grow},project:(u,p,z)=>{
    const [x,y]=base.project(u,p,z);
    return [x*grow,y];
  }};
  return {
    ...field, lane: (i,p,z) => field.project((i+.5)/frets,p,z),
    widthAt: p => (field.project(1,p)[0]-field.project(0,p)[0])/frets
  };
}
const stadium = 'stadium-frets-3d';
const boostFinish=['#174054','#237192','#57c8e8','#aff2ff','#eaffff'];
const boostCyan='#75e6fa';
const powerMark='#ffe3a2';
function star(centerX,centerY,width,height){
  return Array.from({length:10},(_,i)=>{
    const angle=Math.PI*i/5-Math.PI/2, s=i%2?.46:1;
    return [centerX+Math.cos(angle)*width*s,centerY+Math.sin(angle)*height*s];
  });
}

const canvasPainters = new WeakMap();

function paintPerspective(ctx, field, {width, height, frets, now, state, notes, theme, hitOpacity, openHitOpacity, visitBeats, lead}) {
  if (!canvasPainters.has(ctx)) canvasPainters.set(ctx, new ProjectedCanvasPainter(ctx));
  const painter = canvasPainters.get(ctx);
  const pressed = Array.from({length:frets}, (_,i) => Boolean(state?.held & (1<<i)));
  const u = i => (i+.5)/frets;
  const [far, near] = field.bounds;
  const progress = t => 1-(t-now)/lead;
  painter.begin(width,height);
  const doc=ctx.canvas.ownerDocument, choice=stageHighwayTheme(theme,frets,doc);
  drawPerspectiveSurface(painter,field,{doc,pressed,style:stadium,lanes:frets,...choice});
  if(state?.boostActive){
    painter.poly(quad(field,0,far,1,near),'#09455e',.38);
    for(const edge of [0,1]){
      const inset=edge===0?.016:-.016;
      painter.poly(quad(field,Math.min(edge,edge+inset),far,Math.max(edge,edge+inset),near,.004),boostCyan,.86);
    }
  }
  visitBeats?.(now,lead,(at,bar)=>{
    const p=progress(at), half=bar?.0027:.0013;
    if(p>=far&&p<.992)painter.poly(quad(field,.015,p-half,.985,p+half,.003),bar?'#f8e5ce':'#c6d6e5',bar?.55:.29);
  });
  drawPerspectiveHitLine(painter,field,choice.palette,choice.classic);
  for (let lane=0; lane<frets; lane++) {
    drawAlt3DMarker(painter,field,u(lane),1,lane,'receptor',1,pressed[lane],stadium,{lanes:frets});
  }
  if (state) {
    const boost=state.boostActive;
    const visible = [];
    for (let i=state.index;i<notes.length;i++) {
      if (progress(notes[i].t)<far) break;
      visible.push(notes[i]);
    }
    if (state.sustain) visible.unshift(state.sustain);
    for (let i=visible.length-1;i>=0;i--) {
      const note=visible[i];
      const head=note===state.sustain ? 1 : progress(note.t);
      if (head>near) continue;
      if (!note.frets.length) {
        const open = boost?{front:boostFinish[0],side:boostFinish[1],top:boostCyan}:{front:'#2d1942',side:'#663f8a',top:'#bf8ff4'};
        prism(painter,field,.06,Math.max(far,head-.008),.94,head+.008,.005,.021,open);
        painter.poly(quad(field,.065,head-.002,.935,head+.002,.022),note.power?powerMark:'#f8e6ff');
        continue;
      }
      for (const lane of note.frets) {
        if (note.end) {
          const tail=Math.max(far,progress(note.end));
          if (tail<head) {
            const [shell,flank,satin,light]=boost?boostFinish:perspectiveNoteFinish(stadium,lane);
            const half=.021 * field.noteWidthScale * (4/frets), center=u(lane);
            prism(painter,field,center-half,tail,center+half,head,0,.014,{front:shell,side:flank,top:satin},.93);
            painter.poly(quad(field,center-half*.3,tail,center+half*.3,head,.015),light,.85);
          }
        }
        if (note!==state.sustain){
          drawAlt3DMarker(painter,field,u(lane),head,lane,'note',1,false,stadium,{lanes:frets,kind:note.kind,finish:boost?boostFinish:null});
          if(note.power){
            const [x,y]=field.project(u(lane)+.32/frets,head,.039);
            const size=field.span/frets*field.depthScale(head)*.075;
            painter.poly(star(x,y,size,size*.84),boost?'#eaffff':powerMark,.98);
          }
        }
      }
    }
  }
  for(let lane=0;lane<frets;lane++){
    const alpha=hitOpacity?.(lane,now)??0;
    if(alpha>0){
      const finish=state?.boostActive?boostFinish:null;
      drawAlt3DMarker(painter,field,u(lane),1,lane,'splash',alpha,false,stadium,{lanes:frets,finish});
      const [x,y]=field.project(u(lane),1,.023);
      const color=(finish??perspectiveNoteFinish(stadium,lane))[3];
      paintFretSplash(ctx,x,y,field.span/frets*.30,color,alpha*.58);
    }
  }
  const openAlpha=openHitOpacity?.(now)??0;
  if(openAlpha>0)painter.poly(quad(field,.015,.984,.985,1.016,.025),state?.boostActive?boostCyan:'#c89ce6',openAlpha*.82);
  painter.end();
}

export function paintHighway(ctx,{width,height,frets,view,theme,now=0,state=null,notes=[],hitOpacity,openHitOpacity,expanded=false,visitBeats,noteSpeed=100}){
  const h=createHighway(width,height,frets,view,expanded);
  const lead=approachLead/(Math.max(75,Math.min(175,Number(noteSpeed)||100))/100);
  if(h.perspective) return paintPerspective(ctx,h,{width,height,frets,now,state,notes,theme,hitOpacity,openHitOpacity,visitBeats,lead});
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
  const glyph=(lane,p,kind,receptor=false,active=false,power=false)=>{
    const color=state?.boostActive&&!receptor?boostCyan:colors[lane], radius=h.widthAt(p)*.29;
    const [x,y]=h.lane(lane,p), tall=radius*.32;
    if(kind==='tap'){
      const diamond=offset=>[[x,y-tall*1.45+offset],[x+radius,y+offset],[x,y+tall*1.45+offset],[x-radius,y+offset]];
      polygon(diamond(0),color);polygon([[x,y-tall*.7],[x+radius*.53,y],[x,y+tall*.7],[x-radius*.53,y]],'#fff9e7');
    }else{
      if(receptor)oval(x,y,radius,tall,active?color:'#271e29',color);
      else if(kind==='hopo'){
        oval(x,y,radius,tall,color);
        oval(x,y,radius*.88,tall*.86,HOPO_RING_DARK);
        oval(x,y,radius*.73,tall*.70,HOPO_RING_LIGHT);
        oval(x,y,radius*.38,tall*.34,HOPO_RING_DARK);
      }
      else oval(x,y,radius,tall,color);
    }
    if(power)polygon(star(x+radius*.82,y-tall*.4,radius*.23,tall*.60),state?.boostActive?'#eaffff':powerMark);
  };
  ctx.clearRect(0,0,width,height);
  const gradient=ctx.createLinearGradient(0,h.project(.5,0)[1],0,h.project(.5,1.08)[1]);
  gradient.addColorStop(0,state?.boostActive?'#153c52':'#2c2333');gradient.addColorStop(.83,state?.boostActive?'#0c2940':'#17121f');gradient.addColorStop(1,state?.boostActive?'#18333e':'#221828');
  polygon(quad(0,1,...depth),gradient);
  for(let i=0;i<frets;i++){
    polygon(quad(i/frets,(i+1)/frets,...depth),colors[i]+'13');
    if(i>0)line(h.project(i/frets,0),h.project(i/frets,1.08),'#a899a344',1.25);
  }
  for(const u of [0,1])line(h.project(u,0),h.project(u,1.08),state?.boostActive?boostCyan:'#d0a4af',2.4);
  visitBeats?.(now,lead,(at,bar)=>{
    const p=1-(at-now)/lead;
    if(p>=0&&p<.985)line(h.project(.015,p),h.project(.985,p),bar?'#f8e5ce90':'#c6d6e54d',bar?2.3:1.15);
  });
  polygon(quad(0,1,.985,1.015),'#e2c6aa44');
  line(h.project(0,1),h.project(1,1),'#efd5ae',2);
  for(let i=0;i<frets;i++)glyph(i,1,'strum',true,Boolean(state?.held & (1<<i)));
  if(!state)return;
  const progress=t=>1-(t-now)/lead;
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
      polygon(quad(.04,.96,Math.max(0,head-.008),head+.008,.017),state.boostActive?boostCyan:n.power?powerMark:'#be95ec');continue;
    }
    for(const lane of n.frets){
      if(n.end&&progress(n.end)<1){
        const center=(lane+.5)/frets, half=.037/frets;
        polygon(quad(center-half,center+half,Math.max(0,progress(n.end)),held?1:head,.001),(state.boostActive?boostCyan:colors[lane])+'cb');
      }
      if(!held)glyph(lane,head,n.kind,false,false,Boolean(n.power));
    }
  }
  for(let lane=0;lane<frets;lane++){
    const alpha=hitOpacity?.(lane,now)??0;
    if(alpha>0){
      const [x,y]=h.lane(lane,1);
      const color=state.boostActive?boostCyan:colors[lane];
      paintFretSplash(ctx,x,y,h.widthAt(1)*.38,color,alpha*.72);
      ctx.save();ctx.globalAlpha*=alpha;
      oval(x,y,h.widthAt(1)*.34,h.widthAt(1)*.115,'#0000',color);
      ctx.restore();
    }
  }
  const openAlpha=openHitOpacity?.(now)??0;
  if(openAlpha>0){
    ctx.save();ctx.globalAlpha*=openAlpha;
    polygon(quad(.015,.985,.984,1.016),state.boostActive?boostCyan:'#c89ce6');
    ctx.restore();
  }
}
