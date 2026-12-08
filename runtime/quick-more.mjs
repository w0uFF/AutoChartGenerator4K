export function mountQuickMore({button,panel,actions,canOpen=()=>true}){
  const items=[...panel.querySelectorAll("[data-quick-more]")];
  const dismiss=(focus=false)=>{
    if(panel.hidden)return;
    panel.hidden=true;
    button.setAttribute("aria-expanded","false");
    if(focus)button.focus({preventScroll:true});
  };
  function position(){
    if(panel.hidden)return;
    if(button.hidden||!button.getClientRects().length){dismiss();return;}
    const anchor=button.getBoundingClientRect();
    const width=panel.offsetWidth,height=panel.offsetHeight;
    const left=Math.max(8,Math.min(innerWidth-width-8,anchor.right-width));
    const top=anchor.bottom+5+height<=innerHeight-8?anchor.bottom+5:Math.max(8,anchor.top-height-5);
    Object.assign(panel.style,{left:left+"px",top:top+"px"});
  }
  function open(first=0){
    if(!canOpen())return;
    panel.hidden=false;
    button.setAttribute("aria-expanded","true");
    position();
    items[first]?.focus({preventScroll:true});
  }
  button.addEventListener("click",()=>panel.hidden?open():dismiss(true));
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
  document.addEventListener("keydown",event=>{
    if(panel.hidden)return;
    const current=items.indexOf(document.activeElement);
    const index={ArrowUp:(current+items.length-1)%items.length,ArrowDown:(current+1)%items.length,Home:0,End:items.length-1}[event.key];
    if(event.key==="Escape"||index!==undefined){
      event.preventDefault();event.stopPropagation();
      if(index===undefined)dismiss(true);
      else items[index]?.focus({preventScroll:true});
    }
  },true);
  document.addEventListener("focusin",event=>{
    if(!panel.contains(event.target)&&event.target!==button)dismiss();
  });
  document.addEventListener("pointerdown",event=>{
    if(!panel.contains(event.target)&&!button.contains(event.target))dismiss();
  },true);
  window.addEventListener("resize",position);
  window.addEventListener("scroll",position,{passive:true});
  return {close:dismiss};
}
