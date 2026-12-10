import {placeGridNotes} from './note-grid.mjs';
import {spaceAttacks} from './note-spacing.mjs';
import {planHands,placeNormalCrossovers,placeAdvancedCrossovers} from './movement.mjs?v=2';
import {phraseFlow} from './flow.mjs?v=3';
const columns = [-.54,-.18,.18,.54];
import {hitDepth} from './paw-fit.mjs';
export {hitDepth};
export const timingWindow = .23;
export function sliceChart(chart,{difficulty='normal'}={}){
  if(!Array.isArray(chart?.notes))throw new Error('No WuffBeat chart is available.');
  const gap = {easy:.34,normal:.34,hard:.25,expert:.19,insane:.16}[difficulty]??.34;
  const bpm=Number(chart.bpm);
  const easySpacing=difficulty==='easy'?Math.max(.5,Math.min(1.05,90/(bpm>=50&&bpm<=250?bpm:120))):0;
  let lastEasy=-Infinity;
  const last = [-Infinity,-Infinity], repeat=[0,0], notes=[];
  const source=chart.notes.filter(n=>Number.isFinite(n?.t)&&n.t>=0&&n.t<chart.duration&&
    Number.isInteger(n.lane)&&n.lane>=0&&n.lane<4).sort((a,b)=>a.t-b.t||a.lane-b.lane);
  for(const n of source){
    const hand=n.lane<2?0:1;
    if(n.t-last[hand]<gap||n.t-lastEasy<easySpacing)continue;
    if(easySpacing)lastEasy=n.t;
    last[hand]=n.t;
    const up=repeat[hand]++%2===1;
    notes.push({t:n.t,hand,x:columns[n.lane],y:up?-.49:-.21,dy:up?1:-1});
  }
  const settings={difficulty,bpm};
  const planned=planHands(spaceAttacks(notes,difficulty),settings);
  const positioned=difficulty==='normal'?placeNormalCrossovers(planned,settings):placeAdvancedCrossovers(planned,settings);
  return phraseFlow(placeGridNotes(positioned,settings),settings);
}
export function noteDepth(t,now,plane=hitDepth,speed=1){return plane+(now-t)*2.65*speed;}
export function intersectsBox(a,b,center,radius=.13){
  let near=0,far=1;
  for(let i=0;i<3;i++){
    const d=b[i]-a[i], delta=a[i]-center[i];
    if(Math.abs(d)<1e-8){if(Math.abs(delta)>radius)return false;continue;}
    const v=(-radius-delta)/d,w=(radius-delta)/d;
    near=Math.max(near,Math.min(v,w));far=Math.min(far,Math.max(v,w));
    if(near>far)return false;
  }
  return true;
}
export function validCut(note,hand,now,previous,position,dt,speed=1){
  if(note.hand!==hand||Math.abs(now-note.t)>timingWindow||dt<=0||dt>.10||!previous||!position)return false;
  const center=[note.x,note.y,noteDepth(note.t,now,note.depth,speed)];
  for(let i=1;i<=5;i++){
    const f=i/5, a=previous[0].map((n,j)=>n+(previous[1][j]-n)*f),
      b=position[0].map((n,j)=>n+(position[1][j]-n)*f);
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],dist=Math.hypot(dx,dy,dz);
    const along=note.anyDirection?Math.hypot(dx,dy):dx*(note.dx??0)+dy*note.dy;
    if(dist/dt>=.7&&dist<=.45&&along>=.55*dist&&intersectsBox(a,b,center))return true;
  }
  return false;
}
