export function mountQuickMore({button,panel,actions,canOpen=()=>true}){
  const doc=button.ownerDocument, win=doc.defaultView;
  const items=[...panel.querySelectorAll("[data-quick-more]")];
  const hover=win.matchMedia("(hover: hover) and (pointer: fine)");
  let sticky=false,timer=0;
  const owns=target=>Boolean(target?.nodeType&&(panel.contains(target)||button.contains(target)));
  const stop=()=>win.clearTimeout(timer);
  const dismiss=(focus=false)=>{
    stop();
    if(panel.hidden)return;
    sticky=false;
    panel.hidden=true;
    button.setAttribute("aria-expanded","false");
    if(focus)button.focus({preventScroll:true});
  };
  function position(){
    if(panel.hidden)return;
    if(button.hidden||!button.getClientRects().length){dismiss();return;}
    const anchor=button.getBoundingClientRect();
    const width=panel.offsetWidth,height=panel.offsetHeight;
    const left=Math.max(8,Math.min(win.innerWidth-width-8,anchor.right-width));
    const top=anchor.bottom+5+height<=win.innerHeight-8?anchor.bottom+5:Math.max(8,anchor.top-height-5);
    Object.assign(panel.style,{left:left+"px",top:top+"px"});
  }
  function open(first=null){
    if(!canOpen()||!items.length)return;
    stop();
    sticky ||= first!==null;
    if(panel.hidden){
      doc.dispatchEvent(new CustomEvent("wuffbeat-quick-open",{detail:button}));
      panel.hidden=false;
      button.setAttribute("aria-expanded","true");
    }
    position();
    if(first!==null)items[first]?.focus({preventScroll:true});
  }
  const pointerHover=event=>hover.matches&&event.pointerType==="mouse";
  button.addEventListener("pointerenter",event=>{if(pointerHover(event))open();});
  panel.addEventListener("pointerenter",event=>{if(pointerHover(event))stop();});
  for(const node of [button,panel])node.addEventListener("pointerleave",event=>{
    if(!pointerHover(event)||sticky||owns(event.relatedTarget))return;
    stop();
    timer=win.setTimeout(()=>dismiss(),170);
  });
  button.addEventListener("click",event=>{
    event.stopPropagation();
    if(panel.hidden||!sticky)open(0);else dismiss(true);
  });
  button.addEventListener("keydown",event=>{
    if(event.key!=="ArrowDown"&&event.key!=="ArrowUp")return;
    event.preventDefault();event.stopPropagation();
    open(event.key==="ArrowUp"?items.length-1:0);
  });
  for(const item of items)item.addEventListener("click",()=>{
    if(!canOpen()){dismiss(true);return;}
    dismiss(true);
    actions[item.dataset.quickMore]?.();
  });
  doc.addEventListener("wuffbeat-quick-open",event=>{if(event.detail!==button)dismiss();});
  doc.addEventListener("keydown",event=>{
    if(panel.hidden)return;
    if(event.key==="Escape"){
      const focused=owns(doc.activeElement);
      dismiss(focused);
      if(focused){event.preventDefault();event.stopPropagation();}
      return;
    }
    const current=items.indexOf(doc.activeElement);
    if(current<0)return;
    const index={ArrowUp:(current+items.length-1)%items.length,ArrowDown:(current+1)%items.length,Home:0,End:items.length-1}[event.key];
    if(index!==undefined){
      event.preventDefault();event.stopPropagation();
      items[index]?.focus({preventScroll:true});
    }
  },true);
  doc.addEventListener("focusin",event=>{if(!owns(event.target))dismiss();});
  doc.addEventListener("pointerdown",event=>{if(!owns(event.target))dismiss();},true);
  win.addEventListener("resize",position);
  win.addEventListener("scroll",position,{passive:true});
  return {close:dismiss};
}
