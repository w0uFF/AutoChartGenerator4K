import {normalizeNoteSpeed} from "../vr-a/modifiers.mjs?v=2";
import {noteApproach} from "../vr-a/note-spacing.mjs?v=1";
import {noteDepth} from "../vr-a/chart.mjs?v=12";
import {paintHighway} from "../wuffhero/highway.mjs?v=shared-flat";

export const heroSpeedKey="wuffbeat-hero-note-speed-v1";
export const vrSpeedKey="wuffbeat-vr-note-speed-v1";
export const normalizeHeroSpeed=normalizeNoteSpeed;
export const readModeSpeed=(mode,storage)=>{
  try{return normalizeNoteSpeed((storage??globalThis.localStorage).getItem(mode==="hero"?heroSpeedKey:vrSpeedKey));}
  catch{return 100;}
};

const phrase=Array.from({length:14},(_,i)=>({t:i*.44,frets:[i%5],kind:i%4===2?"hopo":"strum"}));
const previewState={index:0};
const resolveNotes=time=>phrase.map(n=>({...n,t:n.t<time-.12?n.t+6.16:n.t})).sort((a,b)=>a.t-b.t);
function vrPreview(ctx,w,h,notes,phase,value){
  ctx.fillStyle="#101b23";ctx.fillRect(0,0,w,h);
  const approach=noteApproach("hard",value/100);
  const far=noteDepth(approach.horizon,0,0,approach.speed);
  const project=(x,t)=>{
    const z=noteDepth(t,phase,0,approach.speed), depth=Math.max(0,Math.min(1,z/far));
    const scale=1/(1+depth*4);
    return [w*(.5+x*scale),h*(.30+.54*scale),scale];
  };
  ctx.fillStyle="#3a2920";
  ctx.beginPath();ctx.moveTo(w*.44,h*.41);ctx.lineTo(w*.56,h*.41);ctx.lineTo(w*.90,h);ctx.lineTo(w*.10,h);ctx.fill();
  ctx.strokeStyle="#b7a892";ctx.beginPath();ctx.moveTo(w*.25,h*.84);ctx.lineTo(w*.75,h*.84);ctx.stroke();
  for(const [i,n] of notes.entries()){
    if(n.t<phase||n.t-phase>approach.horizon)continue;
    const hand=n.frets[0]%2;
    const [x,y,scale]=project(hand===0?-.16:.16,n.t), s=25*scale;
    ctx.fillStyle=hand===0?"#3e9fd6":"#c88a31";
    ctx.beginPath();ctx.roundRect(x-s/2,y-s*1.1,s,s*.8,Math.max(1,s*.18));ctx.fill();
    ctx.fillStyle="#fff5df";ctx.textAlign="center";ctx.font=`700 ${Math.max(4,s*.63)}px sans-serif`;
    ctx.fillText(["↗","↓","↖","↑"][i%4],x,y-s*.48);
  }
  ctx.fillStyle="#3e9fd6";ctx.beginPath();ctx.arc(w*.33,h*.93,5,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#c88a31";ctx.beginPath();ctx.arc(w*.67,h*.93,5,0,Math.PI*2);ctx.fill();
}

export function mountModeSpeedPreview(root,mode){
  const win=root.ownerDocument.defaultView;
  const title=mode==="hero"?"WuffHero 5-fret speed preview":"WuffbeatVR two-hand speed preview";
  root.innerHTML=`<section class="scroll-speed-control" aria-label="Note scroll speed">
    <div class="scroll-speed-copy"><label for="speed-${mode}">Note scroll speed</label><p>Changes how quickly notes approach. It does not change song tempo or hit timing.</p>
    <div class="scroll-speed-fields"><input id="speed-${mode}" type="range" min="75" max="175" step="5" aria-label="Note scroll speed"><output for="speed-${mode}"></output></div><p>Applies to this mode only. Changes save immediately.</p></div>
    <div class="scroll-speed-demo"><canvas width="400" height="256" aria-hidden="true"></canvas><div><small>${title}</small><button type="button" class="secondary">Pause</button></div></div></section>`;
  const input=root.querySelector("input"),output=root.querySelector("output"),canvas=root.querySelector("canvas"),ctx=canvas.getContext("2d"),toggle=root.querySelector("button");
  let value=100,phase=0,frame=0,last=null,enabled=false,playing=!win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function paint(){
    const notes=resolveNotes(phase), {width,height}=canvas;
    if(mode==="hero"){
      ctx.fillStyle="#181321";ctx.fillRect(0,0,width,height);
      paintHighway(ctx,{width,height,frets:5,view:"perspective",now:phase,state:previewState,notes,noteSpeed:value,expanded:true});
    }else vrPreview(ctx,width,height,notes,phase,value);
  }
  function tick(now){
    if(last!==null)phase=(phase+Math.min(now-last,80)/1000)%6.16;
    last=now;paint();frame=win.requestAnimationFrame(tick);
  }
  function refresh(){
    win.cancelAnimationFrame(frame);frame=0;last=null;
    toggle.textContent=playing?"Pause":"Play";
    if(enabled&&playing)frame=win.requestAnimationFrame(tick);
  }
  function reflect(){input.value=value;input.setAttribute("aria-valuetext",value+"%");output.value=value+"%";paint();}
  toggle.onclick=()=>{playing=!playing;refresh();};
  input.oninput=()=>{
    value=normalizeNoteSpeed(input.value);
    try{win.localStorage.setItem(mode==="hero"?heroSpeedKey:vrSpeedKey,String(value));}
    catch{value=readModeSpeed(mode);output.setAttribute("title","Browser storage is unavailable.");}
    reflect();
  };
  function setActive(next){
    if(enabled===next)return;
    enabled=next;
    if(next){value=readModeSpeed(mode);reflect();}
    refresh();
  }
  return {setActive,destroy(){setActive(false);}};
}
