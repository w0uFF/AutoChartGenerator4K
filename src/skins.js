import {loadManiaSkin} from './mania-skin.js';
const base=new URL('../assets/skins/',import.meta.url);
export const ORIGINAL=Object.freeze({id:'original',name:'Minimal',native:true});
export const JUDGMENTS=['Marvelous','Perfect','Great','Good','Bad','Miss'];
export function validateManifest(m,w,h){
 if(m.schema!==1||!m.id||!Array.isArray(m.colors)||m.colors.length!==4||!m.sprites||!Number.isFinite(m.noteAspect)||m.noteAspect<=0||!Number.isFinite(m.noteScale)||m.noteScale<=0||m.noteScale>1)throw Error('Invalid skin manifest');
 const names=[];for(const k of ['tap','idle','pressed','splash']){if(!Array.isArray(m[k])||m[k].length!==4)throw Error('Invalid '+k);names.push(...m[k]);}names.push(...JUDGMENTS.map(j=>m.judgments?.[j]),m.hud?.combo,m.hud?.score);
 for(const name of names){const r=m.sprites[name];if(!Array.isArray(r)||r.length!==4||!r.every(Number.isInteger)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>w||r[1]+r[3]>h)throw Error('Invalid sprite: '+name);}
 return m;
}
export function validateHoldAtlas(m,w,h){
 if(!m.holdAtlas||!m.holdSprites||!m.hold)throw Error('Incomplete hold artwork');
 const names=[];
 for(const role of ['head','body','tail']){
  const group=m.hold[role];
  if(!Array.isArray(group)||group.length!==4)throw Error('Invalid hold artwork: '+role);
  names.push(...group);
 }
 if(new Set(names).size!==12)throw Error('Duplicate hold artwork');
 for(const name of names){
  const r=m.holdSprites[name];
  if(!Array.isArray(r)||r.length!==4||!r.every(Number.isInteger)||r[0]<0||r[1]<0||r[2]<=0||r[3]<=0||r[0]+r[2]>w||r[1]+r[3]>h)throw Error('Invalid hold sprite: '+name);
 }
 return m;
}
function unpack(atlas,rects,sprites){
 for(const [name,[x,y,w,h]] of Object.entries(rects)){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;c.getContext('2d').drawImage(atlas,x,y,w,h,0,0,w,h);
  sprites[name]=c;
 }
}
const json=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Skin request failed: '+url);return r.json();};
const image=url=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Skin image failed: '+url));i.src=url;});
let registryPromise;const cache=new Map([['original',Promise.resolve(ORIGINAL)]]);
export function listSkins(){return registryPromise??=json(new URL('registry.json?v=650',base)).then(items=>items.map(item=>item.id===ORIGINAL.id?{...item,name:ORIGINAL.name}:item)).catch(e=>{registryPromise=null;throw e;});}
export function loadSkin(id){if(id?.startsWith('osu-')||id?.startsWith('wb-'))return loadManiaSkin(id);if(cache.has(id))return cache.get(id);const p=(async()=>{const item=(await listSkins()).find(s=>s.id===id);if(!item||item.native)throw Error('Unknown skin: '+id);const url=new URL(item.manifest,base);url.searchParams.set('build',id==='copper-signal'?'607':id==='classic-bars'?'5996':'exp5-2');const m=await json(url);if(m.id!==id)throw Error('Skin ID mismatch');const atlas=await image(new URL(m.atlas,url));validateManifest(m,atlas.width,atlas.height);const background=new URL(m.background,url).href;await image(background);const sprites={};unpack(atlas,m.sprites,sprites);
 if(m.holdAtlas||m.holdSprites||m.hold){
  const holdAtlas=await image(new URL(m.holdAtlas,url));
  validateHoldAtlas(m,holdAtlas.width,holdAtlas.height);
  unpack(holdAtlas,m.holdSprites,sprites);
 }
 return {...m,sprites,background};})().catch(e=>{cache.delete(id);throw e;});cache.set(id,p);return p;}
export function spriteSize(skin,lw){const w=Math.min(lw*skin.noteScale,skin.id==='classic-bars'?92:76);return [w,w/skin.noteAspect];}
export function drawPreview(host,skin){host.replaceChildren();for(let i=0;i<4;i++){const c=document.createElement('canvas');c.width=72;c.height=72;const ctx=c.getContext('2d');if(skin.native){ctx.fillStyle=i===0||i===3?'#77ddf7':'#a59bff';ctx.fillRect(4,30,64,12);}else{const ratio=skin.noteAspect||1,w=64*Math.min(1,ratio),h=64*Math.min(1,1/ratio);ctx.drawImage(skin.sprites[skin.tap[i]],(72-w)/2,(72-h)/2,w,h);}host.append(c);}}
const urls=new WeakMap();
export function skinSpriteURL(skin,name){const sprite=skin.sprites[name];if(!urls.has(sprite))urls.set(sprite,sprite.toDataURL());return urls.get(sprite);}
