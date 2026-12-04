export const CLASSIC_HIGHWAY='classic-copper';
export const DEFAULT_HIGHWAY='graphite-copper';

const palette=(surface,rail,edge,hit,{opacity=[.87,.84,.9],railAlpha=.8,edgeAlpha=.85,hitAlpha=.94,bridge={top:surface[0],front:'#151619',side:'#29292c'},beam={top:edge,front:'#201a17',side:'#4b392f'},accent=edge}={})=>
 Object.freeze({surface:Object.freeze(surface),rail,edge,hit,opacity:Object.freeze(opacity),railAlpha,edgeAlpha,hitAlpha,bridge:Object.freeze(bridge),beam:Object.freeze(beam),accent});

const graphite=palette(['#17191b','#202225','#303335'],'#555457','#ad7657','#e4d8c6');
const slate=palette(['#131c27','#1c2837','#2d4356'],'#465e75','#7595b8','#dbeaf8',{accent:'#99b9d1'});
const classicBase={front:'#172730',side:'#314353',top:'#3d5566'},classicBeam={front:'#16222d',side:'#263a4b',top:'#344b58'};
const classicNative=palette(['#101724','#151d2b','#303b59'],'#344052','#344052','#8598b5',{opacity:[.66,.60,.77],railAlpha:1,edgeAlpha:0,hitAlpha:1});
const classicSkin=palette(['#0b1020','#101427','#242039'],null,null,'#afb9d0',{opacity:[.66,.60,.77],railAlpha:.5,edgeAlpha:0,hitAlpha:.5});
const classicProjection=palette(['#101724','#151d2b','#303b59'],null,'#344052','#cbd7f3',{opacity:[.69,.69,.86],railAlpha:.53,edgeAlpha:.78,hitAlpha:.63,bridge:classicBase,beam:classicBeam,accent:'#74cdc5'});

export const HIGHWAY_SKINS=Object.freeze({
 [DEFAULT_HIGHWAY]:Object.freeze({label:'Graphite Copper',hint:'Matte lanes and warm copper edges.',palette:graphite}),
 [CLASSIC_HIGHWAY]:Object.freeze({label:'Classic Copper',hint:'The original WuffBeat lane surface.',palette:classicNative}),
 'midnight-slate':Object.freeze({label:'Midnight Slate',hint:'Cool slate lanes and steel edges.',palette:slate})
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
