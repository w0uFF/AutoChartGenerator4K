import {readGamepads} from './gamepad-controls.js';

const candidateSelector=[
 'button','a[href]','area[href]','input:not([type=hidden])','select:not(.pf-select-native)','textarea',
 'summary','[role=button][tabindex]','[role=tab]','[contenteditable=true]'
].join(',');
const directions={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
const code={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown',confirm:'Enter',back:'Escape'};
const confirmAllowed='button,a[href],area[href],summary,[role=button],[role=tab],input[type=button],input[type=submit],input[type=reset],input[type=checkbox],input[type=radio]';

export function menuGamepadActions(pad,heldDirection=null){
 if(!pad||pad.mapping!=='standard')return [];
 const pressed=i=>Boolean(pad.buttons?.[i]?.pressed||(pad.buttons?.[i]?.value??0)>=.65);
 let direction=([['up',12],['down',13],['left',14],['right',15]].find(([,index])=>pressed(index))??[])[0];
 if(!direction){
  const x=pad.axes?.[0]??0,y=pad.axes?.[1]??0;
  let axis=Math.abs(x)>=Math.abs(y)?(x<0?'left':'right'):(y<0?'up':'down');
  if(Math.max(Math.abs(x),Math.abs(y))<(axis===heldDirection ? .42 : .64))axis=null;
  direction=axis;
 }
 return [direction,pressed(0)?'confirm':null,pressed(1)?'back':null].filter(Boolean);
}
export function makeMenuRepeat({delay=360,interval=105}={}){
 let state=new Map();
 return {
  update(key,actions,now,{seed=false}={}){
   const prev=state.get(key)??new Map(),next=new Map(),output=[];
   for(const action of actions){
    const previous=prev.get(action);
    if(previous==null){next.set(action,now+delay);if(!seed)output.push(action);}
    else if(directions[action]&&now>=previous){next.set(action,now+interval);if(!seed)output.push(action);}
    else next.set(action,previous);
   }
   state.set(key,next);return output;
  },
  keep(keys){for(const key of state.keys())if(!keys.has(key))state.delete(key);},
  clear(){state.clear();}
 };
}
export function directionalMenuTarget(anchor,options,direction){
 if(!anchor||!directions[direction])return options[0]?.target??null;
 const [dx,dy]=directions[direction],horizontal=dx!==0;
 const axial=horizontal?'x':'y',cross=horizontal?'y':'x';
 const size=horizontal?'height':'width',sign=dx||dy;
 let best=null,score=Infinity;
 for(const {rect,target} of options){
  const forward=(rect[axial]-anchor[axial])*sign;
  if(forward<=3)continue;
  const sideways=Math.abs(rect[cross]-anchor[cross]);
  const gap=Math.max(0,sideways-(anchor[size]+rect[size])/2);
  const rank=forward+sideways*.45+gap*2.7;
  if(rank<score){score=rank;best=target;}
 }
 return best;
}
const rectFor=target=>{
 const r=target.getBoundingClientRect();
 return {x:r.left+r.width/2,y:r.top+r.height/2,width:r.width,height:r.height};
};
function visible(target){
 return !target.matches(':disabled,[aria-disabled=true],input[type=hidden]')&&
 !target.closest('[hidden],[inert],[aria-hidden=true]')&&
 target.getClientRects().length&&target.ownerDocument.defaultView.getComputedStyle(target).visibility==='visible';
}
function eligible(target){
 return visible(target)&&(target.tabIndex>=0||target.getAttribute('role')==='tab');
}
function pickScope(doc){
 const modal=doc.activeElement?.closest?.('dialog[open]');
 return modal??[...doc.querySelectorAll('dialog[open]')].at(-1)??doc;
}
function hasLiveCapture(scope){
 return Boolean(scope.querySelector(
  '.key-binding-card button[aria-pressed=true],[data-cal="tap"]:not([hidden]):not(:disabled)'
 ));
}
function dispatchShortcut(element,key){
 const win=element.ownerDocument.defaultView;
 element.dispatchEvent(new win.KeyboardEvent('keydown',{key,code:key,bubbles:true,cancelable:true}));
}
function enhancedMenu(scope){
 return scope.querySelector('.pf-select-trigger[aria-expanded=true]');
}
function selectStep(select,direction,state){
 const delta=direction==='down'||direction==='right'?1:-1;
 for(let i=state.next+delta;i>=0&&i<select.options.length;i+=delta){
  const option=select.options[i];
  if(option.disabled||option.hidden||option.parentElement?.disabled)continue;
  select.selectedIndex=i;state.next=i;break;
 }
}
function resizeRange(input,action){
 const initial=input.value;
 const value=Number(input.value),step=Number(input.step)||1;
 const min=input.min===''?0:Number(input.min),max=input.max===''?100:Number(input.max);
 input.value=Math.min(max,Math.max(min,value+(action==='right'?1:-1)*step));
 if(initial!==input.value)emitChange(input);
}
function emitChange(element){
 const win=element.ownerDocument.defaultView;
 element.dispatchEvent(new win.Event('input',{bubbles:true}));
 element.dispatchEvent(new win.Event('change',{bubbles:true}));
}
export function mountGamepadMenu({document:doc=globalThis.document,canNavigate=()=>true,onBack=()=>false,onActive,readPads=readGamepads}={}){
 const win=doc.defaultView;
 const style=doc.createElement('style');
 style.textContent='[data-gamepad-nav-focus]:focus{outline:2px solid var(--chrome-primary,#ffe4a3)!important;outline-offset:3px!important}[data-gamepad-nav-editing]:focus{outline-style:dashed!important}';
 doc.head.append(style);
 const repeat=makeMenuRepeat(),axisDirections=new Map();
 let frame=0,timer=0,stopped=false,enabled=false,marked=null,editing=null,knownPads=new Set();
 function mark(target){
  if(marked===target)return;
  marked?.removeAttribute('data-gamepad-nav-focus');
  marked=target;
  marked?.setAttribute('data-gamepad-nav-focus','');
 }
 function exitSelect(commit=false){
  if(!editing)return false;
  const {select,initial}=editing;
  if(commit&&select.selectedIndex!==initial)emitChange(select);
  else if(!commit)select.selectedIndex=initial;
  select.removeAttribute('data-gamepad-nav-editing');editing=null;
  return true;
 }
 function focus(target,{scroll=true}={}){
  if(!target)return false;
  target.focus({preventScroll:true});
  if(doc.activeElement!==target)return false;
  mark(target);
  if(scroll)target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  return true;
 }
 function handAction(action){
  const scope=pickScope(doc),active=scope.contains(doc.activeElement)?doc.activeElement:null;
  if(hasLiveCapture(scope))return;
  const select=enhancedMenu(scope);
  if(select){dispatchShortcut(select,code[action]);return;}
  if(editing&&editing.select!==active)exitSelect();
  if(editing){
   if(action==='back')exitSelect();
   else if(action==='confirm')exitSelect(true);
   else selectStep(editing.select,action,editing);
   return;
  }
  if(action==='back'){
   const dropdown=scope.querySelector('.party-indicator-toggle[aria-expanded=true]');
   if(dropdown){dropdown.click();focus(dropdown,{scroll:false});return;}
   onBack(scope);return;
  }
  const options=[...scope.querySelectorAll(candidateSelector)].filter(eligible);
  const adjusted=active&&options.includes(active)?active:null;
  if(action==='confirm'){
   if(!adjusted){focus(options[0]);return;}
   mark(adjusted);
   if(adjusted.matches('select')){
    editing={select:adjusted,initial:adjusted.selectedIndex,next:adjusted.selectedIndex};
    adjusted.setAttribute('data-gamepad-nav-editing','');return;
   }
   if(adjusted.matches(confirmAllowed))adjusted.click();
   return;
  }
  if(adjusted?.matches('input[type=range]')&&(action==='left'||action==='right')){mark(adjusted);resizeRange(adjusted,action);return;}
  const anchor=active&&active!==doc.body&&active.getClientRects()?.length?rectFor(active):null;
  const geometry=options.filter(target=>target!==adjusted).map(target=>({target,rect:rectFor(target)}));
  if(!focus(directionalMenuTarget(anchor,geometry,action))&&!adjusted)focus(options[0]);
 }
 function schedule(wait){
  if(stopped)return;
  if(wait)timer=win.setTimeout(()=>{timer=0;frame=win.requestAnimationFrame(tick);},wait);
  else frame=win.requestAnimationFrame(tick);
 }
 function tick(stamp){
  frame=0;
  if(stopped)return;
  if(doc.hidden||!canNavigate()){
   if(enabled){repeat.clear();axisDirections.clear();enabled=false;exitSelect();mark(null);}
   schedule(80);return;
  }
  if(!doc.hasFocus()){
   if(enabled){repeat.clear();axisDirections.clear();enabled=false;exitSelect();mark(null);}
   schedule(80);return;
  }
  const pads=readPads().filter(pad=>pad?.mapping==='standard'),keys=new Set();
  let selectedAction=null,detected=null;
  for(const pad of pads){
   const key=`${pad.index}:${pad.id??''}`;keys.add(key);
   if(!knownPads.has(key))detected??=pad;
   const actions=menuGamepadActions(pad,axisDirections.get(key));
   axisDirections.set(key,actions.find(action=>directions[action]));
   const next=repeat.update(key,actions,stamp,{seed:!enabled});
   const action=next.includes('back')?'back':next.includes('confirm')?'confirm':next[0];
   if(action&&!selectedAction)selectedAction={pad,action};
  }
  knownPads=keys;
  repeat.keep(keys);for(const key of axisDirections.keys())if(!keys.has(key))axisDirections.delete(key);
  if(selectedAction&&canNavigate()){onActive?.(selectedAction.pad);handAction(selectedAction.action);}
  else if(detected)onActive?.(detected);
  enabled=true;schedule(pads.length?0:80);
 }
 function changedInput(event){if(event&&!event.isTrusted)return;exitSelect();mark(null);}
 doc.addEventListener('pointerdown',changedInput,true);
 doc.addEventListener('keydown',changedInput,true);
 schedule(0);
 return {destroy(){
  stopped=true;win.cancelAnimationFrame(frame);win.clearTimeout(timer);changedInput();style.remove();
  doc.removeEventListener('pointerdown',changedInput,true);doc.removeEventListener('keydown',changedInput,true);
 }};
}
