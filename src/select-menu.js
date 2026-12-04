const controllers=new WeakMap();
let nextId=0, shownMenu=null;

const supportsPopovers=doc=>{
 const el=doc?.createElement('div');
 return typeof el?.showPopover==='function'&&typeof el?.hidePopover==='function';
};

function selectsIn(root){
 if(!root)return [];
 return [...(root.matches?.('select')?[root]:[]),...(root.querySelectorAll?.('select')||[])];
}
function eligible(select){
 return !select.hasAttribute('data-native-select')&&!select.multiple&&select.size<=1;
}
const normalizeText=value=>String(value).trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');

export function findSelectPrefix(labels,query,after,{includeCurrent=false}={}){
 const q=normalizeText(query), count=labels.length;
 if(!q||!count)return -1;
 for(let step=includeCurrent&&after>=0?0:1;step<(includeCurrent&&after>=0?count:count+1);step++){
  const i=((after+step)%count+count)%count;
  if(labels[i]!==null&&normalizeText(labels[i]).startsWith(q))return i;
 }
 return -1;
}
export function selectPopoverBounds(anchor,viewport,naturalHeight){
 const edge=8,gap=5;
 const leftEdge=viewport.left+edge, rightEdge=viewport.left+viewport.width-edge;
 const topEdge=viewport.top+edge,bottomEdge=viewport.top+viewport.height-edge;
 const w=Math.min(Math.max(208,anchor.width),Math.max(1,rightEdge-leftEdge));
 const left=Math.round(Math.max(leftEdge,Math.min(anchor.left,rightEdge-w)));
 const below=Math.max(0,bottomEdge-anchor.bottom-gap),above=Math.max(0,anchor.top-gap-topEdge);
 const desired=Math.max(1,Math.min(336,naturalHeight));
 const flip=below<desired&&above>below;
 const space=flip?above:below;
 const maxHeight=Math.max(1,Math.min(336,space));
 const height=Math.min(desired,maxHeight);
 const rawTop=flip?anchor.top-gap-height:anchor.bottom+gap;
 const top=Math.max(topEdge,Math.min(rawTop,bottomEdge-height));
 return {left,top,width:w,maxHeight,flip};
}
function labelText(select){
 const labelled=select.getAttribute('aria-labelledby');
 if(labelled){
  const words=labelled.split(/\s+/).map(id=>select.ownerDocument.getElementById(id)?.textContent?.trim()).filter(Boolean);
  if(words.length)return words.join(' ');
 }
 const direct=select.getAttribute('aria-label');
 if(direct)return direct;
 for(const label of select.labels||[]){
  const copy=label.cloneNode(true);
  for(const control of copy.querySelectorAll('select,input,textarea,button,.pf-select,.pf-select-popover'))control.remove();
  const walker=select.ownerDocument.createTreeWalker(copy,4), words=[];
  for(let n=walker.nextNode();n;n=walker.nextNode()){
   if(n.data.trim())words.push(n.data.trim());
  }
  if(words.length)return words.join(' ').replace(/\s+/g,' ');
 }
 return select.title||'Choose an option';
}

function enhance(select){
 const doc=select.ownerDocument,win=doc.defaultView;
 const suffix=++nextId,id='pf-select-menu-'+suffix;
 const create=(name,c)=>{const el=doc.createElement(name);if(c)el.className=c;return el;};
 const root=create('span','pf-select');
 const trigger=create('button','pf-select-trigger');
 trigger.type='button';trigger.id=id+'-trigger';
 trigger.setAttribute('role','combobox');
 trigger.setAttribute('aria-haspopup','listbox');trigger.setAttribute('aria-controls',id);
 trigger.setAttribute('aria-expanded','false');trigger.setAttribute('popovertarget',id+'-panel');
 trigger.tabIndex=select.tabIndex;

 const value=create('span','pf-select-value');
 const icon=create('span','pf-select-chevron');icon.setAttribute('aria-hidden','true');
 trigger.append(value,icon);
 const popover=create('div','pf-select-popover');popover.id=id+'-panel';popover.setAttribute('popover','auto');
 const bar=create('div','pf-select-bar');
 const heading=create('span','pf-select-heading');heading.setAttribute('aria-hidden','true');
 const dismiss=create('button','pf-select-dismiss wuff-close');dismiss.type='button';
 dismiss.setAttribute('aria-label','Close options');dismiss.title='Close options';
 const dismissMark=create('span');dismissMark.setAttribute('aria-hidden','true');dismissMark.textContent='×';dismiss.append(dismissMark);bar.append(heading,dismiss);
 const list=create('div','pf-select-list');list.id=id;list.setAttribute('role','listbox');
 popover.append(bar,list);

 const previous={tabIndex:select.getAttribute('tabindex'),hidden:select.getAttribute('aria-hidden')};
 select.before(root);root.append(select,trigger,popover);
 select.classList.add('pf-select-native');select.tabIndex=-1;select.setAttribute('aria-hidden','true');
 let options=[],active=-1,isOpen=false,frame=0,buffer='',lastTyped=0,observing=false,valid=true;
 const dialog=root.closest('dialog');
 const resize=win.ResizeObserver?new win.ResizeObserver(()=>schedule()):null;
 const intersect=win.IntersectionObserver?new win.IntersectionObserver(entries=>{
  if(entries[0]&&!entries[0].isIntersecting&&isOpen)close();
 }):null;
 const observer=new win.MutationObserver(()=>refresh());
 observer.observe(select,{childList:true,subtree:true,characterData:true,attributes:true,
  attributeFilter:['disabled','selected','label','value','hidden','title','aria-label','aria-labelledby','multiple','size','data-native-select','style']});

 function makeRows(next){
  const fragment=doc.createDocumentFragment(), groups=new Map();
  for(const o of next){
   if(o.hidden)continue;
   let parent=fragment;
   if(o.group){
    if(!groups.has(o.group)){
     parent=create('div','pf-select-optgroup');parent.setAttribute('role','group');
     const label=create('div','pf-select-group-name');
     label.textContent=o.group.label;label.id=id+'-group-'+groups.size;
     parent.setAttribute('aria-labelledby',label.id);parent.append(label);
     fragment.append(parent);groups.set(o.group,parent);
    }else parent=groups.get(o.group);
   }
   const row=create('div','pf-select-option');
   row.id=id+'-option-'+o.index;
   row.setAttribute('role','option');row.dataset.index=String(o.index);
   if(o.disabled)row.setAttribute('aria-disabled','true');
   const label=create('span','pf-select-option-label');label.textContent=o.label;
   const check=create('span','pf-select-check');check.setAttribute('aria-hidden','true');
   row.append(label,check);parent.append(row);o.row=row;
  }
  list.replaceChildren(fragment);
 }
 function refresh(){
  if(!eligible(select)){destroy();return;}
  const read=[...select.options].map((opt,index)=>{
   const group=opt.parentElement?.tagName==='OPTGROUP'?opt.parentElement:null;
   return {opt,index,group,groupLabel:group?.label,disabled:opt.disabled||Boolean(group?.disabled),
    hidden:opt.hidden||Boolean(group?.hidden)||opt.style.display==='none',label:opt.label};
  });
  const changed=read.length!==options.length||read.some((n,i)=>{
   const o=options[i];return n.opt!==o.opt||n.label!==o.label||n.disabled!==o.disabled||n.hidden!==o.hidden||n.groupLabel!==o.groupLabel;
  });
  if(changed){
   const old=options[active]?.opt;
   options=read;makeRows(options);
   active=old?options.findIndex(o=>o.opt===old&&!o.disabled&&!o.hidden):-1;
  }
  const picked=select.selectedIndex, label=labelText(select);
  value.textContent=options[picked]?.label?.trim()||'Select…';
  trigger.setAttribute('aria-label',label+': '+value.textContent);
  heading.textContent=label;list.setAttribute('aria-label',label);
  trigger.disabled=select.matches(':disabled')||!options.some(o=>!o.disabled&&!o.hidden);
  root.hidden=select.hidden||select.style.display==='none';
  if(isOpen&&(trigger.disabled||root.hidden||!root.isConnected)){close();return;}
  if(isOpen&&(active<0||!options[active]||options[active].disabled||options[active].hidden))active=available(picked)?picked:edge(1);
  syncRows();
  if(isOpen)schedule();
 }
 function available(i){const o=options[i];return Boolean(o&&!o.disabled&&!o.hidden&&o.row);}
 function edge(dir){
  for(let i=dir===1?0:options.length-1;i>=0&&i<options.length;i+=dir)if(available(i))return i;
  return -1;
 }
 function syncRows(){
  const picked=select.selectedIndex;
  for(const {row,index} of options)if(row){
   row.setAttribute('aria-selected',String(index===picked));
   row.dataset.active=String(index===active&&isOpen);
  }
  if(isOpen&&available(active))trigger.setAttribute('aria-activedescendant',options[active].row.id);
  else trigger.removeAttribute('aria-activedescendant');
 }
 function showActive(){
  const row=options[active]?.row;
  if(!row)return;
  const outer=list.getBoundingClientRect(), inner=row.getBoundingClientRect();
  if(inner.bottom>outer.bottom-4)list.scrollTop+=inner.bottom-outer.bottom+4;
  else if(inner.top<outer.top+4)list.scrollTop-=outer.top-inner.top+4;
 }
 function position(){
  frame=0;
  if(!isOpen)return;
  if(!trigger.isConnected||!trigger.getClientRects().length){close();return;}
  const vp=win.visualViewport;
  const viewport={left:vp?.offsetLeft||0,top:vp?.offsetTop||0,width:vp?.width||doc.documentElement.clientWidth,height:vp?.height||doc.documentElement.clientHeight};
  const anchor=trigger.getBoundingClientRect();
  if(anchor.bottom<=viewport.top||anchor.top>=viewport.top+viewport.height||anchor.right<=viewport.left||anchor.left>=viewport.left+viewport.width){close();return;}
  const width=selectPopoverBounds(anchor,viewport,0).width;
  popover.style.width=width+'px';
  const position=selectPopoverBounds(anchor,viewport,bar.offsetHeight+list.scrollHeight+10);
  Object.assign(popover.style,{left:position.left+'px',top:position.top+'px',maxHeight:position.maxHeight+'px'});
  popover.dataset.side=position.flip?'above':'below';
 }
 function schedule(){
  if(isOpen&&!frame)frame=win.requestAnimationFrame(position);
 }
 function observe(){
  if(observing)return;
  observing=true;
  win.addEventListener('resize',schedule);
  win.addEventListener('scroll',schedule,true);
  win.visualViewport?.addEventListener('resize',schedule);win.visualViewport?.addEventListener('scroll',schedule);
  dialog?.addEventListener('close',close);
  resize?.observe(trigger);intersect?.observe(trigger);
 }
 function cleanup(){
  if(!observing)return;
  observing=false;
  win.removeEventListener('resize',schedule);win.removeEventListener('scroll',schedule,true);
  win.visualViewport?.removeEventListener('resize',schedule);win.visualViewport?.removeEventListener('scroll',schedule);
  dialog?.removeEventListener('close',close);
  resize?.disconnect();intersect?.disconnect();
  if(frame){win.cancelAnimationFrame(frame);frame=0;}
 }
 function onClosed(){
  if(!isOpen)return;
  isOpen=false;active=-1;buffer='';trigger.setAttribute('aria-expanded','false');
  if(shownMenu===controller)shownMenu=null;
  cleanup();syncRows();
 }
 function close(){
  if(!isOpen)return;
  if(popover.matches(':popover-open'))popover.hidePopover();
  onClosed();
 }
 function open(){
  refresh();
  if(trigger.disabled||root.hidden||isOpen||!valid)return false;
  shownMenu?.close();
  try{popover.showPopover({source:trigger});}
  catch{destroy();select.focus();return false;}
  isOpen=true;shownMenu=controller;
  trigger.setAttribute('aria-expanded','true');
  active=available(select.selectedIndex)?select.selectedIndex:edge(1);
  syncRows();position();observe();showActive();return true;
 }
 function move(i){
  if(!available(i))return;
  active=i;syncRows();showActive();
 }
 function step(dir){
  for(let i=active+dir;i>=0&&i<options.length;i+=dir)if(available(i)){move(i);break;}
 }
 function commit(i){
  if(!available(i))return;
  const changed=select.selectedIndex!==i;
  select.selectedIndex=i;
  close();refresh();
  if(changed){
   select.dispatchEvent(new win.Event('input',{bubbles:true}));
   select.dispatchEvent(new win.Event('change',{bubbles:true}));
   refresh();
  }
  trigger.focus({preventScroll:true});
 }
 function keyboard(event){
  const {key}=event;
  if(key==='Tab'){if(isOpen)close();return;}
  if(key==='Escape'&&isOpen){event.preventDefault();event.stopPropagation();close();return;}
  if([' ','Enter','ArrowDown','ArrowUp','Home','End'].includes(key)){
   if(event.altKey&&key==='ArrowUp'&&isOpen){event.preventDefault();close();return;}
   event.preventDefault();
   const alreadyOpen=isOpen;
   if(!alreadyOpen&&!open())return;
   if((key===' '||key==='Enter')&&alreadyOpen)commit(active);
   if(key==='Home')move(edge(1));
   else if(key==='End')move(edge(-1));
   else if(alreadyOpen&&key==='ArrowDown')step(1);
   else if(alreadyOpen&&key==='ArrowUp')step(-1);
   return;
  }
  if(key.length!==1||event.ctrlKey||event.metaKey||event.altKey||!key.trim())return;
  event.preventDefault();
  if(!isOpen&&!open())return;
  const now=win.performance.now(), typed=normalizeText(key);
  if(now-lastTyped>650)buffer='';
  const repeating=buffer&&normalizeText(buffer)===typed;
  const query=repeating?typed:buffer+typed;
  const labels=options.map((o,i)=>available(i)?o.label:null);
  let index=findSelectPrefix(labels,query,active,{includeCurrent:query.length>1});
  if(index<0&&query.length>1){buffer=typed;index=findSelectPrefix(labels,typed,active);}
  else buffer=query;
  lastTyped=now;
  move(index);
 }
 function nativeFocus(){if(valid&&!trigger.disabled)trigger.focus({preventScroll:true});}
 function nativeClick(e){e.preventDefault();nativeFocus();if(!isOpen)open();}
 function invalid(){trigger.setAttribute('aria-invalid','true');nativeFocus();}
 function onNativeChange(){if(select.validity?.valid)trigger.removeAttribute('aria-invalid');refresh();}
 function onFormReset(){win.queueMicrotask(onNativeChange);}
 const form=select.form;
 function destroy(){
  if(!valid)return;
  close();valid=false;observer.disconnect();
  select.removeEventListener('focus',nativeFocus);select.removeEventListener('click',nativeClick);select.removeEventListener('invalid',invalid);
  select.removeEventListener('input',onNativeChange);select.removeEventListener('change',onNativeChange);
  form?.removeEventListener('reset',onFormReset);
  select.classList.remove('pf-select-native');
  if(previous.tabIndex===null)select.removeAttribute('tabindex');else select.setAttribute('tabindex',previous.tabIndex);
  if(previous.hidden===null)select.removeAttribute('aria-hidden');else select.setAttribute('aria-hidden',previous.hidden);
  root.replaceWith(select);controllers.delete(select);
 }
 const controller={refresh,close};
 controllers.set(select,controller);
 trigger.addEventListener('click',e=>{e.preventDefault();if(isOpen)close();else open();});
 trigger.addEventListener('keydown',keyboard);
 dismiss.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();close();trigger.focus({preventScroll:true});});
 popover.addEventListener('mousedown',e=>{if(!dismiss.contains(e.target))e.preventDefault();});
 popover.addEventListener('click',e=>{
  e.preventDefault();
  const option=e.target.closest?.('[data-index]');
  if(option&&popover.contains(option))commit(Number(option.dataset.index));
 });
 popover.addEventListener('toggle',()=>{if(!popover.matches(':popover-open'))onClosed();});
 select.addEventListener('input',onNativeChange);
 select.addEventListener('change',onNativeChange);
 select.addEventListener('focus',nativeFocus);
 select.addEventListener('click',nativeClick);
 select.addEventListener('invalid',invalid);
 form?.addEventListener('reset',onFormReset);
 refresh();
}
export function enhanceSelectMenus(root=globalThis.document){
 const doc=root?.ownerDocument||root;
 if(!supportsPopovers(doc))return;
 for(const select of selectsIn(root)){
  if(controllers.has(select))controllers.get(select).refresh();
  else if(eligible(select))enhance(select);
 }
}
export function refreshSelectMenus(root=globalThis.document){
 for(const select of selectsIn(root))controllers.get(select)?.refresh();
}
