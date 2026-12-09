export const LIBRARY_PAGE_SIZE = 30;
export const LIBRARY_PAGE_SIZES = Object.freeze([30,50]);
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

export function createLibraryPager(doc, name, onPage, onPageSize) {
  const nav = doc.createElement("nav");
  nav.className = "free-library-pagination";
  nav.setAttribute("aria-label",name);
  nav.hidden = true;
  let previousState="";
  return {
    nav,
    update({page,count,start}, total, shown, size) {
      nav.hidden = count < 2 && !(onPageSize && total > LIBRARY_PAGE_SIZE);
      if (nav.hidden) return;
      const key = [page,count,start,total,shown,size].join("/");
      if (key===previousState) return;
      previousState=key;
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
          const dots=doc.createElement("span");dots.textContent="…";dots.setAttribute("aria-hidden","true");controls.append(dots);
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
        for(const count of LIBRARY_PAGE_SIZES){
          const option=doc.createElement("option");option.value=option.textContent=String(count);choice.append(option);
        }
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
