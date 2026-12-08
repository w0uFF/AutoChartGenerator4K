const definitions = [
  ["branching-signal", "Starter Playlist", "starter"],
  ["dog-campaign", "Dog Campaign", "dog-campaign"],
  ["empire-gaming-i", "L’Empire du Gaming · Part I", "empire-i"],
  ["empire-gaming-ii", "L’Empire du Gaming · Part II", "empire-ii"]
];
export const COLLECTION_PLAYFIELDS = Object.freeze(definitions.map(([chapter,name,file])=>Object.freeze({
  chapter,name,url:new URL(`../assets/collection-playfields/${file}.webp?v=1`,import.meta.url).href
})));
const byChapter=new Map(COLLECTION_PLAYFIELDS.map(entry=>[entry.chapter,entry]));

export function collectionPlayfield(track, catalog=[]){
  if(!track||track.official===false)return null;
  const source=track.official?track:catalog.find(song=>song.official&&song.id===track.id);
  return byChapter.get(source?.chapter)??null;
}

export const collectionPlayfieldMarkup = `<figure class="collection-playfield-preview" hidden aria-label="Default playfield examples">
 <img alt="" decoding="async">
 <figcaption><button type="button" class="secondary" aria-label="Previous collection" data-prev>‹</button><span data-collection-name></span><button type="button" class="secondary" aria-label="Next collection" data-next>›</button></figcaption>
</figure>`;

export function mountCollectionPlayfieldPreview(root){
  const art=root.querySelector("img"),name=root.querySelector("[data-collection-name]");
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  let current=0,timer=0,enabled=false,visible=false;
  const canRotate=()=>!root.hidden&&enabled&&visible&&!document.hidden&&!reduce.matches;
  const cancel=()=>{clearTimeout(timer);timer=0;};
  function show(index){
    const sample=COLLECTION_PLAYFIELDS[current=index];
    art.src=sample.url;
    art.alt=sample.name+" gameplay background";
    name.textContent=sample.name;
  }
  function schedule(){
    cancel();
    if(canRotate())timer=setTimeout(()=>{
      if(!canRotate())return;
      show((current+1+Math.floor(Math.random()*(COLLECTION_PLAYFIELDS.length-1)))%COLLECTION_PLAYFIELDS.length);
      schedule();
    },2000+3000*Math.random());
  }
  function move(delta){
    show((current+delta+COLLECTION_PLAYFIELDS.length)%COLLECTION_PLAYFIELDS.length);
    schedule();
  }
  root.querySelector("[data-prev]").onclick=()=>move(-1);
  root.querySelector("[data-next]").onclick=()=>move(1);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();});
  observer.observe(root);
  document.addEventListener("visibilitychange",schedule);
  reduce.addEventListener("change",schedule);
  return {
    set(value){
      enabled=value;root.hidden=!value;
      if(value&&!art.hasAttribute("src"))show(current);
      schedule();
    },
    destroy(){
      cancel();enabled=false;
      observer.disconnect();
      document.removeEventListener("visibilitychange",schedule);
      reduce.removeEventListener("change",schedule);
    }
  };
}
