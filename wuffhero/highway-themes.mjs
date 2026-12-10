import {BUILTIN_HIGHWAY_SKINS, CLASSIC_HIGHWAY, FOUNDRY_HIGHWAY, classicProjection, classicSkin, deckArt, preloadDeckArt}
  from '../runtime/stage-highway-catalog.mjs?v=1';
import {graphiteDeckArt} from '../runtime/stage-perspective-style.mjs?v=2';

export const DEFAULT_THEME=FOUNDRY_HIGHWAY;
export const highwayThemes=Object.freeze(Object.entries(BUILTIN_HIGHWAY_SKINS).map(([id,{label,hint}])=>Object.freeze({id,label,hint})));
export const themeId=value=>typeof value==='string'&&Object.hasOwn(BUILTIN_HIGHWAY_SKINS,value)?value:DEFAULT_THEME;
export const laneBoundaries=count=>Array.from({length:count+1},(_,i)=>i/count);
const root=new URL('../',import.meta.url);
const decks=new WeakMap();

function fiveLaneDeck(id, doc, material){
  if(!doc?.createElement)return null;
  let cache=decks.get(doc);
  if(!cache){cache=new Map();decks.set(doc,cache);}
  if(cache.has(id))return cache.get(id);
  const image=doc.createElement('canvas'), w=500, h=768;
  image.width=w;image.height=h;
  const c=image.getContext('2d');
  if(!c)return null;
  const deco=id==='velvet-deco', boundaries=laneBoundaries(5).map(u=>u*w);
  c.fillStyle=material.surface[0];c.fillRect(0,0,w,h);
  for(let i=0;i<5;i++){
    const left=boundaries[i],right=boundaries[i+1];
    const g=c.createLinearGradient(left,0,right,0);
    g.addColorStop(0,material.surface[0]);g.addColorStop(.48,material.surface[1]);g.addColorStop(1,material.surface[0]);
    c.fillStyle=g;c.fillRect(left,0,right-left,h);
    if(i>0){
      c.fillStyle=material.rail;c.fillRect(left-1,0,2,h);
      if(!deco){c.fillStyle='#809a9329';c.fillRect(left,0,1,h);}
    }
  }
  if(!deco){
    c.fillStyle='#41535212';
    for(let y=2;y<h;y+=4)c.fillRect(0,y,w,1);
  }
  const fade=c.createLinearGradient(0,0,0,h);
  fade.addColorStop(0,'#00000012');fade.addColorStop(.52,'#00000000');fade.addColorStop(1,'#00000026');
  c.fillStyle=fade;c.fillRect(0,0,w,h);
  for(const x of [3,w-3]){
    c.fillStyle=material.edge;c.fillRect(x-1,0,2,h);
    if(deco){
      const inwards=x<10?1:-1;
      c.fillStyle='#9c7d52';c.fillRect(x+4*inwards,0,1,h);
      for(const y of [0,h]){
        const direction=y===0?1:-1;
        c.strokeStyle='#c19a60';c.lineWidth=1;c.beginPath();
        c.moveTo(x+2*inwards,y+7*direction);
        c.lineTo(x+17*inwards,y+7*direction);
        c.lineTo(x+17*inwards,y+30*direction);
        c.lineTo(x+8*inwards,y+30*direction);
        c.lineTo(x+8*inwards,y+41*direction);
        c.lineTo(x,y+41*direction);c.stroke();
      }
    }
  }
  cache.set(id,image);
  return image;
}

export function prepareHighwayTheme(value,count,doc){
  const skin=BUILTIN_HIGHWAY_SKINS[themeId(value)];
  return count===4?preloadDeckArt(skin.art,doc,root):Promise.resolve();
}

export function stageHighwayTheme(value,count,doc,perspective=true){
  const id=themeId(value), skin=BUILTIN_HIGHWAY_SKINS[id];
  const classic=id===CLASSIC_HIGHWAY, material=classic?(perspective?classicProjection:classicSkin):skin.palette;
  let deck=null;
  if(id===FOUNDRY_HIGHWAY)deck=graphiteDeckArt(doc,perspective,count);
  else if(skin.art)deck=count===5?fiveLaneDeck(id,doc,material):deckArt(skin.art,doc,perspective,root);
  return {palette:material,classic,deck,
    colors:count===4?['#77ddf7','#a59bff','#a59bff','#77ddf7']:['#77ddf7','#a59bff','#a59bff','#77ddf7','#ffc081']};
}
