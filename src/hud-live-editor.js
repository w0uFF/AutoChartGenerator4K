import {HUD_ITEMS,hudItemVisible,moveHudPoint,normalizeHudLayout,normalizeHudVisibility} from './hud-layout.js';

const entries=Object.entries(HUD_ITEMS);
const CENTER=Object.freeze({x:50,y:50});
const targets=Object.freeze({group:{label:'All HUD',icon:'↔'},field:{label:'Playfield',icon:'✥',selector:'#stage'}});
const targetEntries=Object.entries(targets);
const items=entries.map(([id,item])=>`<div class="hud-live-row"><button type="button" class="hud-live-select" data-select="${id}" aria-pressed="false">${item.label}</button><label class="hud-live-toggle"><input type="checkbox" data-show="${id}" aria-label="Show ${item.label.toLowerCase()}"><span aria-hidden="true">Show</span></label></div>`).join('');
const markup=`
 <div class="hud-live-handles" data-live-handles role="group" aria-label="Move layout elements">${targetEntries.map(([id,item])=>`<button type="button" class="hud-live-wide-handle" data-handle="${id}" aria-label="Move ${item.label.toLowerCase()}" aria-pressed="false" title="${item.label}" hidden><span aria-hidden="true">${item.icon}</span></button>`).join('')}<div class="hud-live-outline" data-live-outline hidden></div>${entries.map(([id,item])=>`<button type="button" data-handle="${id}" aria-label="Move ${item.label.toLowerCase()}" aria-pressed="false" title="${item.label}" hidden><span aria-hidden="true">⠿</span></button>`).join('')}</div>
 <aside class="hud-live-panel" aria-label="In-game HUD editor">
  <header><div><span class="hud-live-kicker">DISPLAY SETTINGS</span><h2>Edit layout</h2></div><div class="hud-live-panelactions"><button type="button" class="hud-live-reset" data-live-fold aria-expanded="true" aria-controls="liveHudPanelBody">Collapse</button><button type="button" class="hud-live-close wuff-close" data-live-cancel aria-label="Cancel HUD editing" title="Cancel HUD editing"><span aria-hidden="true">×</span></button></div></header>
  <div class="hud-live-panelbody" id="liveHudPanelBody" data-live-body>
   <div class="hud-live-targets" role="group" aria-label="Layout target">
    ${targetEntries.map(([id,item])=>`<button type="button" class="hud-live-select" data-select="${id}" aria-pressed="false">${item.label}</button>`).join('')}
   </div>
   <p class="hud-live-help">Drag a handle or use arrow keys to move. Hold Shift to move farther.</p>
   <fieldset class="hud-live-position"><legend data-live-selected>Score position</legend>
     <label>Horizontal % <input type="number" step=".1" min="0" max="100" inputmode="decimal" data-live-x></label>
     <label>Vertical % <input type="number" step=".1" min="0" max="100" inputmode="decimal" data-live-y></label>
     <button type="button" class="hud-live-reset" data-live-reset-item>Reset element</button>
   </fieldset>
   <details class="hud-live-elements"><summary>Individual HUD elements</summary><div class="hud-live-list" aria-label="HUD elements">${items}</div></details>
  </div>
  <footer>
   <button type="button" class="hud-live-reset" data-live-reset>Reset all</button>
   <button type="button" class="secondary" data-live-transport hidden>Play</button>
   <button type="button" class="primary" data-live-save>Save layout</button>
  </footer>
 </aside>`;

export function mountLiveHudEditor({root,layout,visibility,inputOverlay=false,transport=false,playfieldPosition=CENTER,getPlayfieldTravel,onChange=()=>{},onSave=()=>{},onCancel=()=>{},onEscape=onCancel,onTransport=()=>{}}){
 if(!root)throw Error('Live HUD editor requires the game screen.');
 const doc=root.ownerDocument,win=doc.defaultView,origin=doc.activeElement,el=doc.createElement('div');
 el.className='hud-live-editor';el.innerHTML=markup;root.append(el);
 const get=key=>el.querySelector('[data-live-'+key+']');
 const x=get('x'),y=get('y'),transportButton=get('transport'),handleLayer=get('handles');
 const controls=[...targetEntries,...entries].map(([id,item])=>({id,item,handle:el.querySelector(`[data-handle="${id}"]`),toggle:el.querySelector(`[data-show="${id}"]`),select:el.querySelector(`[data-select="${id}"]`)}));
 let selected=controls[0],drag=null,playing=false,frame=0,destroyed=false;
 const widgets=controls.filter(c=>c.toggle);
 let positions=normalizeHudLayout(layout),visible=normalizeHudVisibility(visibility);
 let field=normalizePoint(playfieldPosition,CENTER);
 function normalizePoint(p,fallback){
  return Number.isFinite(p?.x)&&Number.isFinite(p?.y)?moveHudPoint(p,0,0):{...fallback};
 }
 const shown=id=>hudItemVisible(visible,id,inputOverlay);
 const payload=()=>({layout:normalizeHudLayout(positions),visibility:{...visible},playfieldPosition:{...field}});
 function base(){
  return root.querySelector('.custom-hud-layer')?.getBoundingClientRect()??{left:8,top:8,width:Math.max(1,win.innerWidth-16),height:Math.max(1,win.innerHeight-16)};
 }
 function rendered({id,item}){
  if(id==='group'){
   const rects=widgets.filter(c=>shown(c.id)).map(c=>rendered(c)).filter(Boolean);
   if(!rects.length)return null;
   const left=Math.min(...rects.map(r=>r.left)),top=Math.min(...rects.map(r=>r.top));
   const right=Math.max(...rects.map(r=>r.right)),bottom=Math.max(...rects.map(r=>r.bottom));
   return {left,top,right,bottom,width:right-left,height:bottom-top};
  }
  const node=root.querySelector(item.selector),widget=node?.closest('.hud-widget');
  if(!node||!node.getClientRects().length)return null;
  let rect=(widget??node).getBoundingClientRect();
  const label=item.withLabel&&!widget&&node.previousElementSibling?.tagName==='SMALL'&&node.previousElementSibling;
  if(label&&label.getClientRects().length){
   const b=label.getBoundingClientRect(), left=Math.min(rect.left,b.left),top=Math.min(rect.top,b.top);
   const right=Math.max(rect.right,b.right),bottom=Math.max(rect.bottom,b.bottom);
   rect={left,top,right,bottom,width:right-left,height:bottom-top};
  }
  return rect.width>0&&rect.height>0?rect:null;
 }
 function point(control,rect=rendered(control)){
  if(control.id==='field')return field;
  if(positions[control.id])return positions[control.id];
  if(!rect)return control.id==='group'?CENTER:control.item;
  const area=base();
  return moveHudPoint({x:0,y:0},100*(rect.left-area.left)/Math.max(1,area.width-rect.width),100*(rect.top-area.top)/Math.max(1,area.height-rect.height));
 }
 function refresh(){
  for(const control of controls){
   const active=String(control===selected);
   control.select.setAttribute('aria-pressed',active);control.handle.setAttribute('aria-pressed',active);
   if(control.toggle)control.toggle.checked=shown(control.id);
  }
  const p=point(selected);
  x.value=p.x;y.value=p.y;
  get('selected').textContent=selected.item.label+' position';
  const shifted=field.x!==50||field.y!==50, hasPositions=Object.keys(positions).length>0;
  get('reset-item').textContent=selected.id==='field'?'Center playfield':selected.id==='group'?'Reset HUD positions':'Reset element';
  get('reset-item').disabled=selected.id==='field'?!shifted:selected.id==='group'?!hasPositions:!positions[selected.id]&&!Object.hasOwn(visible,selected.id);
  get('reset').disabled=!hasPositions&&!shifted&&!Object.keys(visible).length;
 }
 function update(){onChange(payload());refresh();placeHandles();}
 function placeHandles(){
  const overlay=handleLayer.getBoundingClientRect();
  for(const control of controls){
   const {handle,id,select}=control;
   const rect=(control.toggle?selected.id!=='group'&&selected.id!=='field'&&shown(id):control===selected)?rendered(control):null;
   const hidden=!rect||rect.bottom<=overlay.top||rect.top>=overlay.bottom||rect.right<=overlay.left||rect.left>=overlay.right;
   if(handle.hidden!==hidden){
    if(hidden&&doc.activeElement===handle)select.focus({preventScroll:true});
    handle.hidden=hidden;
   }
   if(hidden)continue;
   const left=Math.round(Math.max(19,Math.min(overlay.width-19,(control.toggle?rect.left-10:rect.left+rect.width/2)-overlay.left)));
   const top=Math.round(Math.max(19,Math.min(overlay.height-19,rect.top-overlay.top+Math.min(16,rect.height/2))));
   const transform=`translate3d(${left}px,${top}px,0) translate(-50%,-50%)`;
   if(handle.style.transform!==transform)handle.style.transform=transform;
  }
  const outline=get('outline'), rect=selected.toggle?null:rendered(selected);
  outline.hidden=!rect;
  if(rect){
   outline.style.left=rect.left-overlay.left+'px';outline.style.top=rect.top-overlay.top+'px';
   outline.style.width=rect.width+'px';outline.style.height=rect.height+'px';
  }
 }
 function tick(){
  if(destroyed)return;
  placeHandles();
  frame=win.requestAnimationFrame(tick);
 }
 function choose(c){selected=c;refresh();}
 function movement(c,rect=rendered(c)){
  const area=base(),fieldTravel=c.id==='field'?getPlayfieldTravel?.():null;
  const width=Math.max(1,fieldTravel?.width??area.width-(rect?.width??0));
  const height=Math.max(1,fieldTravel?.height??area.height-(rect?.height??0));
  const points=c.id==='group'?widgets.map(w=>{
   const r=rendered(w);
   if(!r||!shown(w.id))return null;
   return {id:w.id,point:point(w,r),width:Math.max(1,area.width-r.width),height:Math.max(1,area.height-r.height)};
  }).filter(Boolean):null;
  return {start:point(c,rect),width,height,points};
 }
 function move(newPoint,from=movement(selected)){
  const p=moveHudPoint(newPoint,0,0);
  if(selected.id==='field')field=p;
  else if(selected.id==='group'){
   const limit=(axis,span,delta)=>{
    if(!from.points.length)return 0;
    const before=Math.min(...from.points.map(w=>w.point[axis]*w[span]/100));
    const after=Math.min(...from.points.map(w=>(100-w.point[axis])*w[span]/100));
    return Math.max(-before,Math.min(after,delta));
   };
   const dx=limit('x','width',(p.x-from.start.x)*from.width/100);
   const dy=limit('y','height',(p.y-from.start.y)*from.height/100);
   for(const w of from.points)positions[w.id]=moveHudPoint(w.point,100*dx/w.width,100*dy/w.height);
  }else positions[selected.id]=p;
  update();
 }
 for(const c of controls){
  const {id,handle,select,toggle}=c;
  select.addEventListener('click',()=>choose(c));
  toggle?.addEventListener('change',()=>{selected=c;visible[id]=toggle.checked;update();});
  handle.addEventListener('click',()=>choose(c));
  handle.addEventListener('focus',()=>choose(c));
  function nudge(e){
   const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!delta)return;
   e.preventDefault();e.stopPropagation();
   selected=c;const step=e.shiftKey?5:1;
   move(moveHudPoint(point(c),step*delta[0],step*delta[1]));
  }
  handle.addEventListener('keydown',nudge);select.addEventListener('keydown',nudge);
  handle.addEventListener('pointerdown',e=>{
   if(drag||!e.isPrimary||e.button!==0)return;
   const rect=rendered(c);if(!rect)return;
   choose(c);
   drag={...movement(c,rect),id,pointerId:e.pointerId,x:e.clientX,y:e.clientY,before:{...positions},fieldBefore:field,moved:false};
   handle.setPointerCapture(e.pointerId);
  });
  handle.addEventListener('pointermove',e=>{
   if(drag?.id!==id||drag.pointerId!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<3)return;
   drag.moved=true;selected=c;
   move(moveHudPoint(drag.start,100*dx/drag.width,100*dy/drag.height),drag);
  });
  function end(e,commit){
   if(drag?.id!==id||drag.pointerId!==e.pointerId)return;
   const old=drag;drag=null;
   if(commit||!old.moved)return;
   positions=old.before;field=old.fieldBefore;update();
  }
  handle.addEventListener('pointerup',e=>end(e,true));
  handle.addEventListener('pointercancel',e=>end(e,false));
  handle.addEventListener('lostpointercapture',e=>end(e,false));
 }
 function setPlaying(value){
  playing=Boolean(value);
  transportButton.textContent=playing?'Pause':'Play';
  transportButton.setAttribute('aria-pressed',String(playing));
 }
 transportButton.hidden=!transport;setPlaying(false);
 transportButton.addEventListener('click',()=>onTransport(!playing));
 for(const field of [x,y]){
  field.addEventListener('change',()=>{
   if(!Number.isFinite(x.valueAsNumber)||!Number.isFinite(y.valueAsNumber)){refresh();return;}
   move({x:x.valueAsNumber,y:y.valueAsNumber});
  });
  field.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}});
 }
 get('reset-item').addEventListener('click',()=>{
  if(selected.id==='field')field={...CENTER};
  else if(selected.id==='group')positions={};
  else{delete positions[selected.id];delete visible[selected.id];}
  update();selected.select.focus();
 });
 get('reset').addEventListener('click',()=>{positions={};visible={};field={...CENTER};update();selected.select.focus();});
 get('fold').addEventListener('click',()=>{
  const collapsed=!get('body').hidden;
  get('body').hidden=collapsed;
  el.classList.toggle('hud-live-collapsed',collapsed);
  get('fold').textContent=collapsed?'Expand':'Collapse';
  get('fold').setAttribute('aria-expanded',String(!collapsed));
 });
 get('save').addEventListener('click',()=>onSave(payload()));
 get('cancel').addEventListener('click',()=>onCancel());
 el.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.defaultPrevented&&!e.repeat){e.preventDefault();onEscape();}
  e.stopPropagation();
 });
 el.addEventListener('keyup',e=>e.stopPropagation());
 root.classList.add('hud-live-editing');refresh();tick();
 selected.select.focus({preventScroll:true});
 return {setPlaying,destroy(){
  if(destroyed)return;
  destroyed=true;drag=null;win.cancelAnimationFrame(frame);el.remove();root.classList.remove('hud-live-editing');
  if(origin?.isConnected&&!origin.closest('[hidden]'))origin.focus({preventScroll:true});
 }};
}
