const buttons = pad => Array.from(pad.buttons,b=>Boolean(b.pressed||b.value>=.65));
const axes = pad => Array.from(pad.axes);
export function padSnapshot(pad) {
  return {buttons:buttons(pad),axes:axes(pad)};
}
export function findControl(neutral, current) {
  const edges=current.buttons.flatMap((on,i)=>on&&!neutral.buttons[i]?[i]:[]);
  if(edges.length===1)return {kind:'button',index:edges[0]};
  if(edges.length>1)return null;
  const motion=current.axes.flatMap((value,i)=>Math.abs(value-neutral.axes[i])>=.55?[[i,value]]:[]);
  if(motion.length!==1)return null;
  const [[index,value]]=motion;
  return {kind:'axis',index,value,neutral:neutral.axes[index]};
}
export function active(control, snapshot) {
  if(!control||!snapshot)return false;
  if(control.kind==='button')return Boolean(snapshot.buttons[control.index]);
  return Math.abs(snapshot.axes[control.index]-control.value)<.16;
}
export function sameControl(a,b) {
  return a.kind===b.kind&&a.index===b.index&&(a.kind==='button'||Math.abs(a.value-b.value)<.32);
}
export function axisAmount(control,snapshot) {
  if(!control||!snapshot)return 0;
  if(control.kind==='button')return Number(active(control,snapshot));
  const resting=control.neutral;
  if(!Number.isFinite(resting)||Math.abs(control.value-resting)<.3)return Number(active(control,snapshot));
  const value=(snapshot.axes[control.index]-resting)/(control.value-resting);
  return Number.isFinite(value)?Math.min(1,Math.max(0,value)):0;
}
export function createGuitarInput(bindings) {
  let previousMask=0, previousStrum=[false,false], armed=false;
  return snapshot=>{
    if(!snapshot){previousMask=0;previousStrum=[false,false];armed=false;return {mask:0,strum:false};}
    const mask=bindings.frets.reduce((m,b,i)=>m|(active(b,snapshot)?1<<i:0),0);
    const now=bindings.strum.map(b=>active(b,snapshot));
    if(!armed){
      if(!mask&&!now.some(Boolean))armed=true;
      return {mask:0,strum:false};
    }
    const strum=now.some((on,i)=>on&&!previousStrum[i]);
    previousStrum=now;previousMask=mask;
    return {mask:previousMask,strum};
  };
}
