export const CLASSIC_HIGHWAY='classic-copper';
export const DEFAULT_HIGHWAY='graphite-copper';
export const FOUNDRY_HIGHWAY='graphite-foundry';

const palette=(surface,rail,edge,hit,{opacity=[.87,.84,.9],railAlpha=.8,edgeAlpha=.85,hitAlpha=.94,bridge={top:surface[0],front:'#151619',side:'#29292c'},beam={top:edge,front:'#201a17',side:'#4b392f'},accent=edge}={})=>
 Object.freeze({surface:Object.freeze(surface),rail,edge,hit,opacity:Object.freeze(opacity),railAlpha,edgeAlpha,hitAlpha,bridge:Object.freeze(bridge),beam:Object.freeze(beam),accent});

const graphite=palette(['#17191b','#202225','#303335'],'#555457','#ad7657','#e4d8c6');
const foundry=palette(['#171a20','#1c2028','#5f5953'],'#454c56','#a77b51','#ede6d9',{opacity:[.88,.88,.25],railAlpha:.62,edgeAlpha:.84,hitAlpha:.84,accent:'#b68b65'});
const slate=palette(['#131c27','#1c2837','#2d4356'],'#465e75','#7595b8','#dbeaf8',{accent:'#99b9d1'});
const classicBase={front:'#172730',side:'#314353',top:'#3d5566'},classicBeam={front:'#16222d',side:'#263a4b',top:'#344b58'};
const classicNative=palette(['#101724','#151d2b','#303b59'],'#344052','#344052','#8598b5',{opacity:[.66,.60,.77],railAlpha:1,edgeAlpha:0,hitAlpha:1});
const classicSkin=palette(['#0b1020','#101427','#242039'],null,null,'#afb9d0',{opacity:[.66,.60,.77],railAlpha:.5,edgeAlpha:0,hitAlpha:.5});
const classicProjection=palette(['#101724','#151d2b','#303b59'],null,'#344052','#cbd7f3',{opacity:[.69,.69,.86],railAlpha:.53,edgeAlpha:.78,hitAlpha:.63,bridge:classicBase,beam:classicBeam,accent:'#74cdc5'});

export const HIGHWAY_SKINS=Object.freeze({
 [DEFAULT_HIGHWAY]:Object.freeze({label:'Arrow Neon · Copper',hint:'Matte lanes and warm copper edges.',palette:graphite}),
 [FOUNDRY_HIGHWAY]:Object.freeze({label:'Ethereal Prism · Foundry',hint:'Inlaid copper rails, brushed graphite channels and a recessed hit deck.',palette:foundry}),
 [CLASSIC_HIGHWAY]:Object.freeze({label:'Classic Copper',hint:'The original WuffBeat lane surface.',palette:classicNative}),
 'midnight-slate':Object.freeze({label:'Quartz Pulse · Slate',hint:'Cool slate lanes and steel edges.',palette:slate}),
 'signal-grid':Object.freeze({label:'Glass Circuit · Grid',hint:'Dark brushed lanes and slim teal dividers.',
  palette:palette(['#191c1e','#1c2224','#405052'],'#487476','#759c9d','#c3f5ed',{opacity:[.88,.88,.25]}),
  art:Object.freeze({flat:'assets/playfield/signal-grid-648.webp'})}),
 'velvet-deco':Object.freeze({label:'Ember Glyph · Deco',hint:'Aubergine lanes with delicate brass detailing.',
  palette:palette(['#1a111c','#201322','#563643'],'#72544e','#a67b60','#ecd6b6',{opacity:[.88,.88,.25]}),
  art:Object.freeze({flat:'assets/playfield/velvet-deco-648.webp'})})
});
export const normalizeHighwaySkin=value=>typeof value==='string'&&Object.hasOwn(HIGHWAY_SKINS,value)?value:DEFAULT_HIGHWAY;
export const replayHighwaySkin=appearance=>appearance?.highwaySkin==null?CLASSIC_HIGHWAY:normalizeHighwaySkin(appearance.highwaySkin);
export function highwayPalette(id,{skinned=false,projected=false}={}){
 const choice=normalizeHighwaySkin(id);
 if(choice!==CLASSIC_HIGHWAY)return HIGHWAY_SKINS[choice].palette;
 return projected?classicProjection:skinned?classicSkin:classicNative;
}

const hosts=new WeakMap();
export function highwayIdForHost(host){
 if(!hosts.has(host))hosts.set(host,host.closest?.('[data-highway-skin]')??host.closest?.('#game')??null);
 return hosts.get(host)?.dataset.highwaySkin;
}
export function paintLaneSurface(ctx,host,w,h,pressed,colors=null){
 const id=highwayIdForHost(host);
 const p=highwayPalette(id,{skinned:Boolean(colors)}),lw=w/4;
 const deck=highwayDeckArt(id,host.ownerDocument);
 if(deck){
  ctx.globalAlpha=.94;ctx.drawImage(deck,0,0,w,h);
  ctx.fillStyle=p.surface[2];ctx.globalAlpha=p.opacity[2];
  for(let lane=0;lane<4;lane++)if(pressed[lane])ctx.fillRect(lane*lw+2,0,lw-4,h);
  ctx.globalAlpha=1;return p;
 }
 for(let lane=0;lane<4;lane++){
  const type=pressed[lane]?2:lane%2;
  ctx.fillStyle=p.surface[type];ctx.globalAlpha=p.opacity[type];ctx.fillRect(lane*lw,0,lw,h);
  ctx.fillStyle=lane===0&&p.edgeAlpha?p.edge:p.rail??colors[lane];ctx.globalAlpha=lane===0&&p.edgeAlpha?p.edgeAlpha:p.railAlpha;
  ctx.fillRect(lane*lw,0,1,h);
 }
 if(p.edgeAlpha){ctx.fillStyle=p.edge;ctx.globalAlpha=p.edgeAlpha;ctx.fillRect(w-1,0,1,h);}
 ctx.globalAlpha=1;return p;
}

export function paintLaneHit(ctx,p,w,y){ctx.fillStyle=p.hit;ctx.globalAlpha=p.hitAlpha;ctx.fillRect(0,y,w,1);ctx.globalAlpha=1;}

const preparedDecks=new WeakMap();
export function graphiteDeckArt(doc=globalThis.document,perspective=false){
 if(!doc?.createElement)return null;
 let decks=preparedDecks.get(doc);
 if(!decks){decks=new Map();preparedDecks.set(doc,decks);}
 if(decks.has(perspective))return decks.get(perspective);
 const art=doc.createElement('canvas'),w=288,h=512;
 art.width=w;art.height=h;
 const ctx=art.getContext('2d');
 if(!ctx?.createLinearGradient||!ctx.beginPath)return null;
 const fill=(color,x,y,width,height)=>{ctx.fillStyle=color;ctx.fillRect(x,y,width,height);};
 const horizontal=(x,extent,stops)=>{
  const grad=ctx.createLinearGradient(x,0,x+extent,0);
  stops.forEach(([at,color])=>grad.addColorStop(at,color));
  return grad;
 };
 const vertical=(y,extent,stops)=>{
  const grad=ctx.createLinearGradient(0,y,0,y+extent);
  stops.forEach(([at,color])=>grad.addColorStop(at,color));
  return grad;
 };
 const chamfer=(left,top,right,bottom,cut)=>{
  ctx.beginPath();ctx.moveTo(left+cut,top);ctx.lineTo(right-cut,top);ctx.lineTo(right,top+cut);
  ctx.lineTo(right,bottom-cut);ctx.lineTo(right-cut,bottom);ctx.lineTo(left+cut,bottom);
  ctx.lineTo(left,bottom-cut);ctx.lineTo(left,top+cut);ctx.closePath();
 };
 fill('#111318',0,0,w,h);
 for(let i=0;i<4;i++){
  const x=i*72, dark=i%2?'#1c2027':'#181b22',light=i%2?'#232932':'#20252f';
  fill(horizontal(x,72,[[0,'#111419'],[.075,dark],[.25,light],[.68,light],[.93,dark],[1,'#0e1114']]),x,0,72,h);
  fill('rgba(145,165,184,.19)',x+3,0,1,h);
  fill('rgba(8,10,14,.62)',x+5,0,1,h);
  fill('rgba(144,166,181,.10)',x+69,0,1,h);
 }
 for(let y=4;y<h;y+=2)fill(y%6===0?'rgba(147,179,196,.022)':'rgba(6,10,15,.058)',9,y,w-18,1);
 fill(vertical(0,h,[[0,'rgba(6,9,13,.4)'],[.27,'rgba(10,12,17,.03)'],[.7,'rgba(8,12,16,0)'],[1,'rgba(8,12,16,.47)']]),8,0,w-16,h);
 for(const y of [59,127,195,263,331,475]){
  for(const x of [10,78,150,222]){
   fill('rgba(149,173,191,.12)',x,y,1,7);fill('rgba(149,173,191,.09)',x+1,y+6,10,1);
  }
  for(const x of [66,138,210,282])fill('rgba(12,14,19,.58)',x-1,y,1,7);
 }
 for(const side of [0,1]){
  const x=side?w-8:0,levels=['#100f11','#48362a','#8e6648','#ae8259','#6e523b','#2d2521','#191a21','#0e1016'];
  for(let i=0;i<levels.length;i++)fill(levels[side?levels.length-1-i:i],x+i,0,1,h);
  for(const y of [27,95,163,231,299,367,446,495]){
   fill('#0e1015',x+2,y,4,3);
   fill('#a48665',x+2,y,4,1);
  }
 }
 const y=h*(perspective?(1+.03)/(1.105+.03):.82);
 ctx.save();
 chamfer(6,y-23,w-6,y+27,8);ctx.clip();
 fill(vertical(y-23,50,[[0,'#55504b'],[.045,'#272929'],[.2,'#30343b'],[.54,'#181e26'],[.94,'#171b24'],[1,'#070a0e']]),6,y-23,w-12,50);
 for(let i=0;i<4;i++){
  const x=10+i*69;
  ctx.save();chamfer(x,y-17,x+61,y+16,6);ctx.clip();
  fill(vertical(y-17,33,[[0,'#0e131a'],[.09,'#171f28'],[.6,'#1c252e'],[.96,'#2d3741'],[1,'#59616b']]),x,y-17,61,33);
  ctx.restore();
 }
 fill('rgba(210,179,139,.29)',6,y+22,w-12,1);
 ctx.restore();
 for(const x of [4,w-9]){
  fill('#1c1714',x,y-9,5,21);
  fill('#ac7e54',x+1,y-6,3,14);
  fill('#d7ba96',x+2,y-2,1,6);
 }
 decks.set(perspective,art);
 return art;
}

const loadedDecks=new WeakMap();
function namedDecks(doc){
 let entries=loadedDecks.get(doc);
 if(!entries){entries=new Map();loadedDecks.set(doc,entries);}
 return entries;
}

export function preloadHighwayArt(id,doc=globalThis.document){
 if(!doc||typeof doc.defaultView?.Image!=='function')return Promise.resolve();
 const spec=HIGHWAY_SKINS[id]?.art;
 if(!spec)return Promise.resolve();
 const atlas=namedDecks(doc);
 return Promise.all([...new Set([spec.flat,spec.perspective].filter(Boolean))].map(async src=>{
  if(atlas.has(src))return atlas.get(src).pending;
  const entry={image:null,pending:null};
  atlas.set(src,entry);
  try{
   const url=new URL(src,doc.baseURI);
   if(url.origin!==new URL(doc.baseURI).origin)return;
   const image=new doc.defaultView.Image();
   image.src=url.href;
   entry.pending=image.decode().then(()=>{entry.image=image;},()=>{});
   await entry.pending;
  }catch{}
 }));
}

export function highwayDeckArt(id,doc=globalThis.document,perspective=false){
 const choice=normalizeHighwaySkin(id);
 if(choice===FOUNDRY_HIGHWAY)return graphiteDeckArt(doc,perspective);
 const art=HIGHWAY_SKINS[choice]?.art,src=(perspective?art?.perspective:null)??art?.flat;
 if(!src||!doc)return null;
 const atlas=namedDecks(doc);
 if(!atlas.has(src))void preloadHighwayArt(choice,doc);
 return atlas.get(src)?.image??null;
}

export function paintModelDeck(stage,p,w,h){
 const art=highwayDeckArt(highwayIdForHost(stage.host),stage.host.ownerDocument);
 if(art&&!stage.modelDeck){
  const deck=stage.mesh(0xffffff,.5,true);
  deck.material.transparent=true;deck.material.depthWrite=false;deck.material.opacity=.94;deck.renderOrder=.35;
  stage.modelDeck=deck;
 }
 if(!stage.modelDeck)return false;
 stage.modelDeck.visible=Boolean(art);
 if(art){
  if(stage.modelDeckTexture?.image!==art){
   stage.modelDeckTexture?.dispose();
   const texture=new stage.T.CanvasTexture(art);
   texture.colorSpace=stage.T.SRGBColorSpace;
   stage.modelDeck.material.map=texture;stage.modelDeck.material.needsUpdate=true;
   stage.modelDeckTexture=texture;
  }
  stage.place(stage.modelDeck,w/2,h/2,w,h);
 }
 return Boolean(art);
}
