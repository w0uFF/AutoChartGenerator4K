export function mountPlaylistDrag({picker,libraryZone,playlist,enabled,canAdd,canRemove,onAdd,onRemove,onMove}){
  let drag=null, frame=0, ghost=null, marked=null;
  const zone=playlist.closest("section");
  function mark(row,side){
    if(marked&&marked!==row)delete marked.dataset.dragOver;
    marked=row;
    if(row)row.dataset.dragOver=side;
  }
  function hitAt(x,y){
    const target=document.elementFromPoint(x,y);
    if(!target)return null;
    if(libraryZone&&!libraryZone.hidden&&libraryZone.contains(target))return {library:true};
    if(!zone.contains(target))return null;
    const row=target.closest("li[data-queue-id]");
    return {row,after:!row||y>row.getBoundingClientRect().top+row.offsetHeight/2};
  }
  function paintDrag(){
    frame=0;
    if(!drag?.moved)return;
    const {x,y,id,kind}=drag, hit=hitAt(x,y);
    const valid=hit&&enabled()&&(hit.library?kind==="queue"&&canRemove(id):kind==="library"?canAdd():hit.row?.dataset.queueId!==id);
    zone.toggleAttribute("data-drag-target",Boolean(valid&&!hit.library));
    libraryZone?.toggleAttribute("data-drag-target",Boolean(valid&&hit.library));
    mark(valid?hit.row:null,hit?.after?"after":"before");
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
    const row=event.target.closest("[data-queue-id],[data-library-song]");
    if(!row||!picker.contains(row))return;
    const kind=row.dataset.queueId?"queue":"library";
    if(kind==="queue"&&(!row.querySelector("[data-queue-grip]")||event.target.closest("button:not([data-queue-grip])")||event.pointerType==="touch"&&!event.target.closest("[data-queue-grip],.group-song-art")))return;
    if(kind==="library"&&(!canAdd()||event.target.closest("button")||event.pointerType==="touch"&&!event.target.closest(".group-song-art")))return;
    const id=row.dataset.queueId??row.dataset.librarySong;
    const rect=row.getBoundingClientRect();
    drag={pointer:event.pointerId,kind,id,row,width:rect.width,height:rect.height,
      grabX:event.clientX-rect.left,grabY:event.clientY-rect.top,
      originX:event.clientX,originY:event.clientY,x:event.clientX,y:event.clientY,moved:false};
  });
  window.addEventListener("pointermove",event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    drag.x=event.clientX;drag.y=event.clientY;
    if(!drag.moved){
      if(Math.hypot(drag.x-drag.originX,drag.y-drag.originY)<7)return;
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
    ghost?.remove();ghost=null;drag?.row.removeAttribute("data-drag-source");drag=null;mark(null);delete zone.dataset.dragTarget;if(libraryZone)delete libraryZone.dataset.dragTarget;delete picker.dataset.dragging;
  }
  window.addEventListener("pointerup",event=>{
    if(!drag||event.pointerId!==drag.pointer)return;
    const current=drag, hit=current.moved&&hitAt(event.clientX,event.clientY);
    clear();
    if(!hit||!enabled())return;
    if(hit.library){
      if(current.kind==="queue"&&canRemove(current.id))onRemove(current.id);
    }else if(current.kind==="library"&&canAdd())onAdd(current.id);
    else if(current.kind==="queue"){
      const target=hit.row?.dataset.queueId??playlist.lastElementChild?.dataset.queueId;
      if(target&&target!==current.id)onMove(current.id,target,hit.after);
    }
  });
  window.addEventListener("pointercancel",clear);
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
