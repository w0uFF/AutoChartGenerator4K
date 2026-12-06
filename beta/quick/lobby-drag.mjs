export function mountPlaylistDrag({picker,libraryZone,playlist,enabled,canAdd,canRemove,onAdd,onRemove,onMove}){
  let drag=null, frame=0, ghost=null, previousTap=null, lastDouble=null, lastDragAt=-Infinity;
  const rowSelector="[data-queue-id],[data-library-song]";
  const kindOf=row=>row.dataset.queueId?"queue":"library";
  const idOf=row=>row.dataset.queueId??row.dataset.librarySong;
  const canDouble=(kind,id)=>Boolean(id&&enabled()&&(kind==="queue"?canRemove(id):canAdd()));
  function doubleAction(kind,id,now=performance.now()){
    if(!canDouble(kind,id)||lastDouble?.kind===kind&&lastDouble.id===id&&now-lastDouble.at<160)return;
    previousTap=null;lastDouble={kind,id,at:now};
    if(kind==="queue")onRemove(id);
    else onAdd(id);
  }
  const zone=playlist.closest("section");
  function hitAt(x,y){
    const target=document.elementFromPoint(x,y);
    if(!target)return null;
    if(libraryZone&&!libraryZone.hidden&&libraryZone.contains(target))return {library:true};
    if(!zone.contains(target))return null;
    return {library:false};
  }
  function slotAt(y,kind){
    const rows=[...playlist.children].filter(row=>row.dataset.queueId);
    const origin=playlist.getBoundingClientRect().top+playlist.clientTop-playlist.scrollTop;
    const pos=y-origin;
    let before=rows.findIndex(row=>pos<row.offsetTop+row.offsetHeight/2);
    if(before<0)before=rows.length;
    if(kind==="library")return {rows,from:-1,to:before,target:rows[before]??null};
    const from=rows.findIndex(row=>row.dataset.queueId===drag.id);
    if(from<0)return null;
    const to=before>from?before-1:before;
    return {rows,from,to,target:rows[to],after:to>from};
  }
  function showReorder(slot){
    const previous=drag?.previewSlot;
    if(previous&&slot&&previous.target===slot.target&&previous.rows.length===slot.rows.length&&
       previous.rows.every((row,i)=>row===slot.rows[i]))return;
    if(previous)for(const row of previous.rows)delete row.dataset.queueDragShift;
    if(!drag)return;
    drag.previewSlot=slot;
    if(!slot){
      delete playlist.dataset.queueReorder;
      delete playlist.dataset.queueInsert;
      return;
    }
    const {rows,from,to,target}=slot, source=rows[from];
    if(source&&drag.row!==source){
      drag.row.removeAttribute("data-drag-source");
      drag.row=source;
      source.dataset.dragSource="";
    }
    const gap=parseFloat(getComputedStyle(playlist).rowGap)||0;
    const height=source?.offsetHeight??drag.height;
    const last=rows.at(-1);
    const slotTop=target?target.offsetTop+(from>=0&&to>from?target.offsetHeight-height:0):
      last?last.offsetTop+last.offsetHeight+gap:0;
    playlist.dataset.queueReorder="";
    playlist.toggleAttribute("data-queue-insert",from<0);
    playlist.style.setProperty("--queue-drag-step",height+gap+"px");
    playlist.style.setProperty("--queue-drag-gap-top",slotTop+"px");
    playlist.style.setProperty("--queue-drag-gap-height",height+"px");
    if(from<0){
      for(const row of rows.slice(to))row.dataset.queueDragShift="down";
    }else{
      for(let i=Math.min(from,to);i<=Math.max(from,to);i++){
        if(i!==from)rows[i].dataset.queueDragShift=to<from?"down":"up";
      }
    }
  }
  function paintDrag(){
    frame=0;
    if(!drag?.moved)return;
    const {x,y,id,kind}=drag, hit=hitAt(x,y);
    const ready=Boolean(hit&&enabled()), reordering=ready&&!hit.library&&(kind==="queue"||canAdd())?slotAt(y,kind):null;
    const valid=ready&&(hit.library?kind==="queue"&&canRemove(id):kind==="library"?canAdd():Boolean(reordering));
    showReorder(reordering);
    zone.toggleAttribute("data-drag-target",Boolean(valid&&!hit.library));
    libraryZone?.toggleAttribute("data-drag-target",Boolean(valid&&hit.library));
    const left=Math.max(0,Math.min(innerWidth-drag.width,x-drag.grabX));
    const top=Math.max(0,Math.min(innerHeight-drag.height,y-drag.grabY));
    ghost.style.transform="translate3d("+left+"px,"+top+"px,0)";
    let delta=0;
    const bounds=playlist.getBoundingClientRect();
    if(hit&&!hit.library&&playlist.scrollHeight>playlist.clientHeight){
      if(y>bounds.bottom-26&&y<=bounds.bottom&&playlist.scrollTop+playlist.clientHeight<playlist.scrollHeight)delta=8;
      if(y<bounds.top+26&&y>=bounds.top&&playlist.scrollTop>0)delta=-8;
    }
    if(delta)playlist.scrollTop+=delta;
    else if(y>innerHeight-35)window.scrollBy(0,8);
    else if(y<35)window.scrollBy(0,-8);
    frame=requestAnimationFrame(paintDrag);
  }
  picker.addEventListener("pointerdown",event=>{
    if(!event.isPrimary||event.button!==0||!enabled()||drag)return;
    const row=event.target.closest(rowSelector);
    if(!row||!picker.contains(row)){previousTap=null;return;}
    const kind=kindOf(row), button=event.target.closest("button");
    if(kind==="queue"&&(!row.querySelector("[data-queue-grip]")||button&&!button.hasAttribute("data-queue-grip")||event.pointerType==="touch"&&!event.target.closest("[data-queue-grip],.group-song-art"))){
      previousTap=null;return;
    }
    if(kind==="library"&&(!canAdd()||button||event.pointerType==="touch"&&!event.target.closest(".group-song-art"))){previousTap=null;return;}
    if(button)previousTap=null;
    const id=idOf(row);
    const rect=row.getBoundingClientRect();
    drag={pointer:event.pointerId,kind,id,row,width:rect.width,height:rect.height,
      grabX:event.clientX-rect.left,grabY:event.clientY-rect.top,
      originX:event.clientX,originY:event.clientY,x:event.clientX,y:event.clientY,moved:false,fromButton:Boolean(button),startedAt:performance.now()};
  });
  window.addEventListener("pointermove",event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    drag.x=event.clientX;drag.y=event.clientY;
    if(!drag.moved){
      const threshold=drag.fromButton?7:12;
      if(Math.hypot(drag.x-drag.originX,drag.y-drag.originY)<threshold)return;
      previousTap=null;
      drag.moved=true;
      try{picker.setPointerCapture(event.pointerId);}catch{}
      ghost=document.createElement("ul");ghost.className="group-drag-ghost";
      ghost.setAttribute("aria-hidden","true");ghost.inert=true;
      ghost.style.inlineSize=drag.width+"px";
      const card=drag.row.cloneNode(true);
      delete card.dataset.queueId;delete card.dataset.librarySong;delete card.dataset.dragOver;
      for(const img of card.querySelectorAll("img"))img.loading="eager";
      ghost.append(card);
      drag.row.toggleAttribute("data-drag-source",true);
      document.body.append(ghost);
      picker.dataset.dragging="";
      paintDrag();
    }
    event.preventDefault();
  });
  function clear(){
    cancelAnimationFrame(frame);frame=0;
    showReorder(null);
    ghost?.remove();ghost=null;drag?.row.removeAttribute("data-drag-source");drag=null;delete zone.dataset.dragTarget;if(libraryZone)delete libraryZone.dataset.dragTarget;delete picker.dataset.dragging;
  }
  window.addEventListener("pointerup",event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    const current=drag, hit=current.moved&&hitAt(event.clientX,event.clientY);
    const slot=hit&&!hit.library?slotAt(event.clientY,current.kind):null;
    clear();
    if(current.moved)lastDragAt=performance.now();
    if(!current.moved&&!current.fromButton&&event.pointerType!=="touch"){
      const target=document.elementFromPoint(event.clientX,event.clientY), row=target?.closest(rowSelector);
      if(!row||!picker.contains(row)||target.closest("button")||kindOf(row)!==current.kind||
         idOf(row)!==current.id||!canDouble(current.kind,current.id)){
        previousTap=null;return;
      }
      const now=performance.now();
      if(now-current.startedAt>330){previousTap=null;return;}
      if(previousTap?.kind===current.kind&&previousTap.id===current.id&&now-previousTap.at<=460&&Math.hypot(event.clientX-previousTap.x,event.clientY-previousTap.y)<=16){
        doubleAction(current.kind,current.id,now);
      }else previousTap={kind:current.kind,id:current.id,at:now,x:event.clientX,y:event.clientY};
      return;
    }
    if(!hit||!enabled())return;
    if(hit.library){
      if(current.kind==="queue"&&canRemove(current.id))onRemove(current.id);
    }else if(current.kind==="library"&&canAdd())onAdd(current.id,slot?.target?.dataset.queueId??null);
    else if(slot&&slot.from!==slot.to)onMove(current.id,slot.target.dataset.queueId,slot.after);
  });
  picker.addEventListener("dblclick",event=>{
    const row=event.target.closest(rowSelector), now=performance.now();
    if(!row||!picker.contains(row)||event.target.closest("button")||drag?.moved||
       now-lastDragAt<160||lastDouble&&now-lastDouble.at<160)return;
    doubleAction(kindOf(row),idOf(row),now);
  });
  const resetPointer=()=>{previousTap=null;clear();};
  window.addEventListener("pointercancel",resetPointer);
  window.addEventListener("blur",resetPointer);
  picker.addEventListener("lostpointercapture",clear);
  picker.addEventListener("keydown",event=>{
    const grip=event.target.closest("[data-queue-grip]");
    if(!grip||!enabled()||!["ArrowUp","ArrowDown"].includes(event.key))return;
    const row=grip.closest("li"), after=event.key==="ArrowDown";
    const other=after?row.nextElementSibling:row.previousElementSibling;
    if(!other?.dataset.queueId)return;
    event.preventDefault();
    onMove(row.dataset.queueId,other.dataset.queueId,after);
  });
}
