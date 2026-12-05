const KEY = "wuffbeat-3d-notes-v1";
const ID = /^custom-3d-[0-9a-f]{12}$/;
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
const area = (points) => points.reduce((sum,p,i) => {
  const q = points[(i+1)%points.length];
  return sum+p[0]*q[1]-q[0]*p[1];
},0)*.5;
const same = (a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<.00001;
const onSegment = (p,a,b) => Math.abs(cross(a,b,p))<1e-8 && p.every((v,i)=>v>=Math.min(a[i],b[i])-1e-8 && v<=Math.max(a[i],b[i])+1e-8);
const intersects = (a,b,c,d) => {
  const x = cross(a,b,c),y = cross(a,b,d),z = cross(c,d,a),w = cross(c,d,b);
  return x*y < 0 && z*w < 0 || onSegment(a,c,d) || onSegment(b,c,d) || onSegment(c,a,b) || onSegment(d,a,b);
};
function triangles(points) {
  const ids = points.map((_,i)=>i), out=[];
  const inside = (p,a,b,c) => cross(a,b,p)>=-1e-8 && cross(b,c,p)>=-1e-8 && cross(c,a,p)>=-1e-8;
  while (ids.length > 3) {
    let candidate = -1;
    for (let j=0;j<ids.length;j++) {
      const trio = [ids[(j+ids.length-1)%ids.length],ids[j],ids[(j+1)%ids.length]], [a,b,c]=trio.map(i=>points[i]);
      if (cross(a,b,c) <= 1e-8 || ids.some(i=>!trio.includes(i)&&inside(points[i],a,b,c))) continue;
      candidate=j;
      out.push(trio);
      break;
    }
    if (candidate<0) throw Error("The outline has a crossing or a corner that's too narrow.");
    ids.splice(candidate,1);
  }
  out.push(ids);
  return out;
}
export function normalizeContour(value) {
  if (!Array.isArray(value) || value.length<3 || value.length>48) throw Error("Use 3 to 48 outline points.");
  const clean=[];
  for(const p of value) {
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)) throw Error("Invalid outline.");
    const q=p.map(v=>clamp(v,-.52,.52));
    if(!clean.length||!same(q,clean.at(-1))) clean.push(q);
  }
  if(clean.length>1&&same(clean[0],clean.at(-1))) clean.pop();
  let changed=true;
  while(changed&&clean.length>3) {
    changed=false;
    for(let i=0;i<clean.length;i++) {
      if(onSegment(clean[i],clean[(i+clean.length-1)%clean.length],clean[(i+1)%clean.length])) {
        clean.splice(i,1);changed=true;break;
      }
    }
  }
  if(clean.length<3) throw Error("Draw a closed shape with at least three different corners.");
  const n=clean.length;
  for(let i=0;i<n;i++) for(let j=i+2;j<n;j++) {
    if (i===0&&j===n-1) continue;
    if(intersects(clean[i],clean[(i+1)%n],clean[j],clean[(j+1)%n])) throw Error("The outline crosses itself. Undo the last point and try again.");
  }
  const a=area(clean);
  if(Math.abs(a)<.009) throw Error("The outline is too thin or too small.");
  if(a<0) clean.reverse();
  return { outline:clean, triangles:triangles(clean) };
}
const oct = [[-.43,.5],[.43,.5],[.5,.32],[.5,-.32],[.43,-.5],[-.43,-.5],[-.5,-.32],[-.5,.32]];
const disk = Array.from({length:12},(_,i)=>[Math.cos((i+.5)*Math.PI/6)*.5,Math.sin((i+.5)*Math.PI/6)*.5]);
const pad = [[-.46,.46],[.46,.46],[.5,.30],[.5,-.30],[.46,-.46],[-.46,-.46],[-.5,-.30],[-.5,.30]];
const paw = [[-.29,.46],[.29,.46],[.48,.19],[.48,-.14],[.28,-.48],[-.28,-.48],[-.48,-.14],[-.48,.19]];
const preset = (name,outline,width,depth,lift,style) => ({name,outline,width,depth,lift,style});
const templates = {
 "starter-signal": preset("Starter Signal",oct,78,45,33,"lines"),
 "stadium-frets-3d": preset("Stadium Frets",disk,72,74,45,"ring"),
 "backstage-pads-3d": preset("Backstage Pads",pad,93,57,51,"lines"),
 "pawprint-3d": preset("Pawprint 3D",paw,80,73,53,"paw")
};
function parseModel(input) {
  const name=String(input.name??"").trim().replace(/\s+/g," ").slice(0,40);
  if (!name) throw Error("Give your 3D preset a name.");
  const slider=(v,def,min,max)=>Number.isFinite(Number(v)) ? clamp(Math.round(Number(v)),min,max) : def;
  return {name,...normalizeContour(input.outline),width:slider(input.width,80,40,100),depth:slider(input.depth,60,30,100),lift:slider(input.lift,50,12,100),style:["plain","ring","lines","paw"].includes(input.style)?input.style:"plain"};
}
const records = new Map();
try {
  const raw=JSON.parse(localStorage.getItem(KEY)??"[]");
  if(Array.isArray(raw)) for(const item of raw.slice(0,12)) if(ID.test(item?.id)) {
    try { records.set(item.id,{id:item.id,...parseModel(item)}); } catch {}
  }
} catch {}
export const studioNote = id => records.get(id);
export const studioSkinEntries = () => [...records.values()].map(({id,name})=>({id,name,procedural:true}));
export function saveStudioNote(input, existing) {
  const id=records.has(existing) ? existing : "custom-3d-"+Array.from(crypto.getRandomValues(new Uint8Array(6)),x=>x.toString(16).padStart(2,"0")).join("");
  if(!records.has(id)&&records.size>=12) throw Error("You can keep up to 12 custom presets. Edit an existing one to replace it.");
  const next={id,...parseModel(input)};
  const list=new Map(records);
  list.set(id,next);
  try { localStorage.setItem(KEY,JSON.stringify([...list.values()])); }
  catch { throw Error("This browser couldn't save the preset. Your draft is still open."); }
  records.set(id,next);
  return next;
}
function distanceToLine(p,a,b) {
  const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function reduceLine(points, tolerance) {
  if (points.length<3) return points;
  let max=0,ix=0;
  for(let i=1;i<points.length-1;i++) {
    const d=distanceToLine(points[i],points[0],points.at(-1));
    if(d>max) {max=d;ix=i;}
  }
  return max<=tolerance ? [points[0],points.at(-1)] :
    [...reduceLine(points.slice(0,ix+1),tolerance).slice(0,-1),...reduceLine(points.slice(ix),tolerance)];
}
export function imageContour(pixels,w,h) {
  const mask=new Uint8Array(w*h), edges=new Map();
  let solid=0;
  for(let i=0;i<w*h;i++) {mask[i]=pixels[i*4+3]>=110?1:0;solid+=mask[i];}
  if(solid<12) throw Error("No usable note silhouette was found.");
  if(solid>w*h*.98) throw Error("Use a PNG or WebP with a transparent background.");
  const enc=(x,y)=>y*(w+1)+x, dec=i=>[i%(w+1),Math.floor(i/(w+1))];
  const add=(a,b)=>{if(!edges.has(a))edges.set(a,[]);edges.get(a).push(b);};
  const get=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&mask[y*w+x];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(get(x,y)) {
    const a=enc(x,y),b=enc(x+1,y),c=enc(x+1,y+1),d=enc(x,y+1);
    if(!get(x,y-1))add(a,b);if(!get(x+1,y))add(b,c);if(!get(x,y+1))add(c,d);if(!get(x-1,y))add(d,a);
  }
  let largest=[], maxArea=0;
  for (const [seed, choices] of edges) while(choices.length){
    const chain=[dec(seed)], seen=new Set([seed]);
    let at=seed, next, closed=false, guard=0;
    while ((next=edges.get(at)?.pop())!==undefined && guard++ <= w*h*2) {
      at=next;
      if (at===seed) {closed=true;break;}
      if(seen.has(at))break;
      seen.add(at);
      chain.push(dec(at));
    }
    const a=closed?area(chain):0;
    if(a>maxArea) {largest=chain;maxArea=a;}
  }
  if(maxArea<12) throw Error("This outline is too fragmented. Try a simpler transparent image.");
  const x0=Math.min(...largest.map(p=>p[0])),x1=Math.max(...largest.map(p=>p[0]));
  const y0=Math.min(...largest.map(p=>p[1])),y1=Math.max(...largest.map(p=>p[1]));
  const span=Math.max(x1-x0,y1-y0);
  const pts=largest.map(([x,y])=>[(x-(x0+x1)/2)/span,(y-(y0+y1)/2)/span]);
  const middle=Math.floor(pts.length/2);
  for(const tolerance of [.012,.02,.034,.05,.077]) {
    const reduced=[...reduceLine(pts.slice(0,middle+1),tolerance).slice(0,-1),...reduceLine([...pts.slice(middle),pts[0]],tolerance).slice(0,-1)];
    try { return normalizeContour(reduced).outline; } catch {}
  }
  throw Error("This silhouette is too complex. Try an image with fewer details or draw the outline.");
}
export function contourFromImage(image) {
  const w=image.width||image.naturalWidth,h=image.height||image.naturalHeight;
  if(!w||!h||w*h>16000000) throw Error("Choose an image under 16 megapixels.");
  const canvas=document.createElement("canvas");
  const scale=76/Math.max(w,h);
  canvas.width=Math.max(2,Math.round(w*scale)); canvas.height=Math.max(2,Math.round(h*scale));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return imageContour(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);
}
export function mountNoteStudio(root, { selected, preview, flatSprite, onSave }) {
  const el=id=>root.querySelector("#"+id), panel=el("noteStudioEditor"), board=el("noteStudioOutline"), graphics=board.getContext("2d");
  const found=el("noteStudioStatus"), name=el("noteStudioName"), shape=el("noteStudioTemplate"), file=el("noteStudioFile");
  const width=el("noteStudioWidth"), depth=el("noteStudioDepth"), lift=el("noteStudioLift"), style=el("noteStudioFinish");
  let outline=[], editID=null, pending=0;
  const draft=()=>({name:name.value,outline,width:width.value,depth:depth.value,lift:lift.value,style:style.value});
  function render() {
    graphics.clearRect(0,0,board.width,board.height);
    graphics.fillStyle="#151622";graphics.fillRect(0,0,board.width,board.height);
    const toX=x=>((x+.5)*.88+.06)*board.width,toY=y=>((y+.5)*.88+.06)*board.height;
    graphics.strokeStyle="#373848";graphics.lineWidth=1;
    for(let i=0;i<=8;i++){const a=i/8-.5;graphics.beginPath();graphics.moveTo(toX(a),toY(-.5));graphics.lineTo(toX(a),toY(.5));graphics.moveTo(toX(-.5),toY(a));graphics.lineTo(toX(.5),toY(a));graphics.stroke();}
    if(outline.length) {
      graphics.beginPath();
      outline.forEach(([x,y],i)=>i?graphics.lineTo(toX(x),toY(y)):graphics.moveTo(toX(x),toY(y)));
      if(outline.length>=3){graphics.closePath();graphics.fillStyle="#87b5c75b";graphics.fill();}
      graphics.strokeStyle="#c1dfeb";graphics.lineWidth=2;graphics.stroke();
      graphics.fillStyle="#e9c28d";
      for(const [x,y] of outline){graphics.beginPath();graphics.arc(toX(x),toY(y),3,0,Math.PI*2);graphics.fill();}
    }
    try { preview(el("noteStudioPreview"),parseModel({...draft(),name:name.value||"Draft"})); }
    catch { el("noteStudioPreview").replaceChildren(); }
    el("noteStudioCount").textContent=outline.length+" / 48 points";
  }
  function load(model,id=null) {
    editID=id;
    name.value=model?.name??"";
    outline=model?.outline.map(p=>[...p])??[];
    width.value=model?.width??80;depth.value=model?.depth??60;lift.value=model?.lift??50;style.value=model?.style??"plain";
    found.textContent="";
    render();
  }
  function open(mode) {
    panel.hidden=false;
    el("noteStudioOpen").setAttribute("aria-expanded","true");
    const id=selected(), model=studioNote(id);
    if(mode==="edit"&&model) load(model,id);
    else if(mode==="edit"&&templates[id]) load({...templates[id],name:templates[id].name+" Custom"});
    else load();
    name.focus({preventScroll:true});
  }
  el("noteStudioOpen").onclick=()=>panel.hidden?open("new"):close();
  el("noteStudioEdit").onclick=()=>open("edit");
  el("noteStudioClose").onclick=close;
  function close() { ++pending; panel.hidden=true; el("noteStudioOpen").setAttribute("aria-expanded","false"); }
  el("noteStudioUndo").onclick=()=>{outline.pop();found.textContent="";render();};
  el("noteStudioClear").onclick=()=>{outline=[];found.textContent="";render();};
  shape.onchange=()=>{const v=templates[shape.value];if(v){outline=v.outline.map(p=>[...p]);style.value=v.style;render();}shape.value="";};
  board.onclick=(e)=>{
    if(outline.length>=48) {found.textContent="The outline already has 48 points.";return;}
    const r=board.getBoundingClientRect();
    outline.push([clamp(((e.clientX-r.left)/r.width-.06)/.88-.5,-.5,.5),clamp(((e.clientY-r.top)/r.height-.06)/.88-.5,-.5,.5)]);
    found.textContent="";
    render();
  };
  for(const control of [width,depth,lift,style]) control.oninput=render;
  async function convert(source) {
    const token=++pending;
    try {
      const asset=await source();
      try { if(token===pending&&!panel.hidden) {
        outline=contourFromImage(asset);
        style.value="plain";
        render();
        found.textContent="Silhouette converted. Colors use the game's lane palette.";
      } } finally {asset.close?.();}
    } catch (e) { if(token===pending)found.textContent=e.message; }
  }
  file.onchange=()=>{
    const f=file.files?.[0];file.value="";
    if(!f)return;
    if(f.size>4000000||!["image/png","image/webp"].includes(f.type)){found.textContent="Choose a transparent PNG or WebP under 4 MB.";return;}
    void convert(()=>createImageBitmap(f));
  };
  el("noteStudioConvert").onclick=()=>void convert(()=>flatSprite(Number(el("noteStudioLane").value)));
  el("noteStudioSave").onclick=()=>{
    try {
      const record=saveStudioNote(draft(),editID);
      editID=record.id;
      onSave(record);
      found.textContent="Preset saved on this browser and selected. Use Save settings to apply it to play.";
    } catch(e) {found.textContent=e.message;}
  };
  return { close };
}
export function replayStudioShape(value) {
  try {
    if (!value||typeof value!=="object") return null;
    const {triangles,...shape}=parseModel(value);
    return shape;
  } catch { return null; }
}
export function replayStudioModel(value) {
  try {return parseModel(value);} catch {return null;}
}
