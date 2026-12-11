export const LIBRARY_PAGE_SIZE = 30;
export const LIBRARY_PAGE_SIZE_KEY = "wuffbeat.free-library-page-size.v1";
export const LIBRARY_PAGE_SIZES = Object.freeze([10,30,50,90]);
export const normalizeLibraryPageSize = value => LIBRARY_PAGE_SIZES.includes(Number(value)) ? Number(value) : LIBRARY_PAGE_SIZE;

export function libraryPage(rows, requestedPage = 1, revealId = null, size = LIBRARY_PAGE_SIZE) {
  const count = Math.max(1, Math.ceil(rows.length / size));
  const index = revealId == null ? -1 : rows.findIndex(({track}) => track.id === revealId);
  const desired = index < 0 ? Math.trunc(requestedPage) || 1 : Math.floor(index / size) + 1;
  const page = Math.min(count, Math.max(1, desired));
  const start = (page - 1) * size;
  return { page, count, start, rows: rows.slice(start, start + size) };
}

export function libraryPageLabels(page, count) {
  if (count < 7) return Array.from({length:count}, (_, index)=>index+1);
  if (page <= 4) return [1,2,3,4,5,null,count];
  if (page >= count-3) return [1,null,count-4,count-3,count-2,count-1,count];
  return [1,null,page-1,page,page+1,null,count];
}

export function createPageJump(doc, nav, onPage, className = "free-library-page-jump"){
  let closeJump = null;
  function showJump(opener,page,count){
    if(opener.getAttribute("aria-expanded")==="true"){closeJump?.(true);return;}
    closeJump?.();
    const form=doc.createElement("form"), label=doc.createElement("label"), input=doc.createElement("input"), submit=doc.createElement("button");
    const docEvents=new AbortController();
    form.className=className;
    label.textContent="Go to page (1–"+count+")";
    input.type="number";input.inputMode="numeric";input.min="1";input.max=String(count);input.step="1";input.required=true;
    input.value=String(page);
    submit.type="submit";submit.className="secondary";submit.textContent="Go";
    label.append(input);form.append(label,submit);
    closeJump=(restore=false)=>{
      docEvents.abort();form.remove();opener.setAttribute("aria-expanded","false");closeJump=null;
      if(restore)opener.focus({preventScroll:true});
    };
    form.addEventListener("submit",event=>{
      event.preventDefault();
      const number=input.valueAsNumber;
      if(!input.reportValidity()||!Number.isInteger(number)||number<1||number>count)return;
      closeJump(number===page);
      if(number!==page)onPage(number);
    });
    form.addEventListener("keydown",event=>{
      if(event.key!=="Escape")return;
      event.preventDefault();event.stopPropagation();closeJump(true);
    });
    doc.addEventListener("pointerdown",event=>{
      if(!form.contains(event.target)&&!opener.contains(event.target))closeJump?.();
    },{signal:docEvents.signal,capture:true});
    opener.setAttribute("aria-expanded","true");
    nav.append(form);
    input.focus({preventScroll:true});input.select();
  }
  return { show:showJump, close:()=>closeJump?.() };
}

export function fillLibraryPageSizeOptions(doc, choice){
  for(const size of LIBRARY_PAGE_SIZES){
    const option=doc.createElement("option");option.value=option.textContent=String(size);choice.append(option);
  }
}

export function createLibraryPager(doc, name, onPage, onPageSize) {
  const nav = doc.createElement("nav");
  nav.className = "free-library-pagination";
  nav.setAttribute("aria-label",name);
  nav.hidden = true;
  let previousState="";
  const jump=createPageJump(doc,nav,onPage);
  return {
    nav,
    update({page,count,start}, total, shown, size) {
      nav.hidden = count < 2 && !(onPageSize && total > 0);
      if (nav.hidden) {jump.close();return;}
      const key = [page,count,start,total,shown,size].join("/");
      if (key===previousState) return;
      previousState=key;
      jump.close();
      const focus = nav.contains(doc.activeElement) ? doc.activeElement.dataset.page : null;
      const sizeFocused=nav.contains(doc.activeElement)&&doc.activeElement.tagName==="SELECT";
      const range = doc.createElement("span"), controls=doc.createElement("div");
      range.className="free-library-page-range";
      range.textContent=`Songs ${start+1}–${start+shown} of ${total.toLocaleString("en")}`;
      controls.className="free-library-page-controls";
      const add=(number,label,caption,disabled=false)=>{
        const button=doc.createElement("button");
        button.type="button";button.className="secondary";button.dataset.page=String(number);
        button.textContent=caption;button.setAttribute("aria-label",label);button.setAttribute("aria-controls","trackList");
        button.disabled=disabled;
        if(label.startsWith("Page ")) {
          button.dataset.numberedPage="";
          if(number===1||number===count)button.dataset.pageEdge="";
          if(number===page)button.setAttribute("aria-current","page");
        }
        button.onclick=()=>onPage(number);
        controls.append(button);
      };
      add(page-1,"Previous page","‹",page===1);
      for(const number of libraryPageLabels(page,count)){
        if(number!==null)add(number,`Page ${number}`,String(number));
        else{
          const dots=doc.createElement("button");
          dots.type="button";dots.className="secondary";dots.textContent="…";
          dots.setAttribute("aria-label","Enter page number");dots.setAttribute("aria-expanded","false");
          dots.onclick=()=>jump.show(dots,page,count);
          controls.append(dots);
        }
      }
      add(page+1,"Next page","›",page===count);
      const fragments=[range];
      if(count>1)fragments.push(controls);
      if(onPageSize){
        const label=doc.createElement("label"), choice=doc.createElement("select");
        label.className="free-library-page-size";
        label.textContent="Tracks per page";
        choice.setAttribute("data-native-select","");
        fillLibraryPageSizeOptions(doc,choice);
        choice.value=String(size);
        choice.onchange=()=>onPageSize(Number(choice.value));
        label.append(choice);
        fragments.push(label);
        nav.replaceChildren(...fragments);
        if(sizeFocused)choice.focus({preventScroll:true});
      }else nav.replaceChildren(...fragments);
      if(focus!=null)([...controls.querySelectorAll("button")].find(button=>button.dataset.page===focus&&!button.disabled)??controls.querySelector('[aria-current="page"]'))?.focus({preventScroll:true});
    }
  };
}
