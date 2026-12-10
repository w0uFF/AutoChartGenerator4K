import {readControls,writeControls} from "../wuffhero/bindings.mjs?v=990";
import {highwaySettings,paintHighway} from "../wuffhero/highway.mjs?v=shared-flat";
import {highwayThemes,prepareHighwayTheme,themeId} from "../wuffhero/highway-themes.mjs?v=shared-flat";
import {dogs} from "../vr-a/dogs.mjs?v=soft-paws";
import {readVrAppearance,writeVrAppearance} from "../vr-a/appearance.mjs";

const guitarKeys=["highway","highway-theme:4","highway-theme:5"];
const demo=[
  {t:.19,frets:[0],kind:"strum"},
  {t:.43,frets:[1],kind:"hopo"},
  {t:.69,frets:[2],kind:"tap"},
  {t:.91,end:1.63,frets:[3],kind:"strum"},
  {t:1.46,frets:[0,1],kind:"strum"}
];

export const guitarPreviewGeometry=frets=>({width:80*(frets===5?5:4),height:460});

export function mountModeAppearance(root, {readGuitar=readControls,writeGuitar=writeControls,readVr=readVrAppearance,writeVr=writeVrAppearance}={}){
  const hero=root.querySelector("[data-hero-appearance]"), vr=root.querySelector("[data-vr-appearance]");
  const view=hero.querySelector("[data-hero-view]"), frets=hero.querySelector("[data-preview-frets]"), surface=hero.querySelector("[data-hero-surface]"), canvas=hero.querySelector("canvas");
  const ctx=canvas.getContext("2d"), frame=canvas.closest("figure"), label=hero.querySelector("[data-hero-preview-label]");
  const reading=readGuitar(), baseGuitar={highway:highwaySettings(reading.highway)};
  for(const key of guitarKeys.slice(1))baseGuitar[key]=themeId(reading[key]);
  const guitar={...baseGuitar};
  const dog=vr.querySelector("[data-vr-dog]"), gates=vr.querySelector("[data-vr-gates]"), haptics=vr.querySelector("[data-vr-haptics]");
  const baseVr=readVr();
  for(const {id,label} of highwayThemes)surface.add(new Option(label,id));
  dog.add(new Option("Random each run","random"));
  for(const [id,entry] of Object.entries(dogs))dog.add(new Option(entry.name,id));
  dog.value=baseVr.dog;gates.checked=baseVr.gates;haptics.checked=baseVr.haptics;
  view.value=guitar.highway;
  const themeKey=()=> "highway-theme:"+frets.value;
  let active=false, revision=0;
  function paint(){
    if(!active||!ctx)return;
    const count=Number(frets.value), theme=guitar[themeKey()];
    const {width,height}=guitarPreviewGeometry(count);
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    if(frame.dataset.previewFretCount!==String(count))frame.dataset.previewFretCount=String(count);
    const modeLabel="Strum "+count+"K · "+(guitar.highway==="2d"?"Classic 2D":"3D Perspective");
    if(label.textContent!==modeLabel)label.textContent=modeLabel;
    canvas.setAttribute("aria-label","WuffHero highway preview: "+modeLabel);
    const notes=count===5?[...demo.slice(0,4),{t:1.16,frets:[4],kind:"strum"},demo[4]]:demo;
    paintHighway(ctx,{width,height,frets:count,view:guitar.highway,theme,notes,state:{index:0,held:0},expanded:true,visitBeats:(_now,_lead,draw)=>{
      for(let i=1;i<=5;i++)draw(i*.29,i===1||i===5);
    }});
  }
  function sync(){
    surface.value=guitar[themeKey()];
    paint();
    if(!active)return;
    const ticket=++revision;
    void prepareHighwayTheme(surface.value,Number(frets.value),root.ownerDocument).then(()=>{if(ticket===revision)paint();}).catch(()=>{});
  }
  view.onchange=()=>{guitar.highway=highwaySettings(view.value);sync();};
  frets.onchange=sync;
  surface.onchange=()=>{guitar[themeKey()]=themeId(surface.value);sync();};
  sync();
  return {
    setActive(value){active=value;sync();},
    save(){
      const changed=Object.fromEntries(guitarKeys.filter(key=>guitar[key]!==baseGuitar[key]).map(key=>[key,guitar[key]]));
      const vrValues={dog:dog.value,gates:gates.checked,haptics:haptics.checked};
      const vrChanged=Object.fromEntries(Object.entries(vrValues).filter(([key,value])=>baseVr[key]!==value));
      const guitarSaved=!Object.keys(changed).length||writeGuitar({...readGuitar(),...changed});
      const vrSaved=!Object.keys(vrChanged).length||writeVr(vrChanged);
      if(guitarSaved)Object.assign(baseGuitar,changed);
      if(vrSaved)Object.assign(baseVr,vrChanged);
      return guitarSaved&&vrSaved;
    }
  };
}
