import {CLASSIC_HIGHWAY,highwayPalette,highwayIdForHost,highwayDeckArt} from './highway-skin.js';
import {mobileRenderScale} from './mobile-gameplay.js';
import {spriteSize} from './skins.js';

export const SCROLL_DIRECTIONS = Object.freeze(['down','up','left','right','perspective']);
export function normalizeScrollDirection(value) {
 return SCROLL_DIRECTIONS.includes(value)?value:'down';
}
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const HIT=.82;
const COLORS=['#77ddf7','#a59bff','#a59bff','#77ddf7'];

export function projectedPlayfield(width,height,direction) {
 const mode=normalizeScrollDirection(direction);
 const horizontal=mode==='left'||mode==='right',perspective=mode==='perspective';
 const travel=horizontal?width:height, span=horizontal?height:width;
 const depthScale=p=>1/(1+2.55*(1-clamp(p,-.2,1.205)));
 const project=(u,p,elevation=0)=>{
  if(perspective){
   const ratio=depthScale(p);
   const into=(ratio-1/3.55)/(1-1/3.55);
   return [width*.5+(u-.5)*width*.9*ratio,height*(.14+.66*into-elevation*ratio)];
  }
  if(mode==='up')return [u*width,height*(1-HIT*p)];
  if(mode==='left')return [width*(1-HIT*p),u*height];
  if(mode==='right')return [width*HIT*p,u*height];
  return [u*width,height*HIT*p];
 };
 const bounds=perspective?[-.03,1.105]:[0,1/HIT];
 return {project,depthScale,span,travel,horizontal,perspective,bounds};
}

export function playfieldLaneAt(x,y,width,height,direction) {
 const mode=normalizeScrollDirection(direction);
 let across=x/width;
 if(mode==='left'||mode==='right')across=y/height;
 if(mode==='perspective'){
  const far=1/3.55,ratio=far+(1-far)*clamp((y/height-.14)/.66,0,1.36);
  across=.5+(x/width-.5)/(.9*ratio);
 }
 return clamp(Math.floor(across*4),0,3);
}

export function approachPosition(noteTime,time,lead,active=false) {
 return active?1:1-(noteTime-time)/Math.max(.001,lead);
}

function quad(field,u0,p0,u1,p1,lift=0) {
 const f=field.project;
 return [f(u0,p1,lift),f(u1,p1,lift),f(u1,p0,lift),f(u0,p0,lift)];
}

function prism(painter,field,u0,p0,u1,p1,floor,roof,material,alpha=1) {
 const b=quad(field,u0,p0,u1,p1,floor),t=quad(field,u0,p0,u1,p1,roof);
 painter.poly([b[0],b[1],t[1],t[0]],material.front,alpha);
 if((u0+u1)/2>.5)painter.poly([b[0],t[0],t[3],b[3]],material.side,alpha);
 else painter.poly([b[1],t[1],t[2],b[2]],material.side,alpha);
 painter.poly(t,material.top,alpha);
 return t;
}
const cap={front:'#142331',side:'#365166',top:'#233c50'};

function perspectivePad(painter,f,u,p,image,color,width,depth,lift,alpha,top){
 const left=u-width/2,right=u+width/2,back=p-depth/2,front=p+depth/2;
 const margin=width*.065,trim=depth*.095;
 const t=prism(painter,f,left,back,right,front,0,lift,{...cap,top},alpha);
 const f0=f.project(right,front-trim,lift),f1=f.project(left,front-trim,lift);
 painter.poly([t[0],t[1],f0,f1],color,.9*alpha);
 const face=quad(f,left+margin,back+trim,right-margin,front-trim,lift);
 if(image&&painter.textureQuad)painter.textureQuad(image,[face[3],face[2],face[1],face[0]],alpha);
 else painter.poly(face,color,alpha*.68);
}

const perspectiveDeckCache=new WeakMap();
function perspectiveDeck(source,doc){
 if(perspectiveDeckCache.has(source))return perspectiveDeckCache.get(source);
 if(!doc?.createElement)return null;
 const w=384,h=640,dest=doc.createElement('canvas');
 dest.width=w;dest.height=h;
 const ctx=dest.getContext('2d');
 if(!ctx)return null;
 const f=projectedPlayfield(w,h,'perspective'),[far,near]=f.bounds;
 const top=Math.max(0,Math.floor(f.project(0,far)[1])),bottom=Math.min(h,Math.ceil(f.project(0,near)[1]));
 const sourceW=source.naturalWidth??source.width,sourceH=source.naturalHeight??source.height;
 if(!sourceW||!sourceH)return null;
 for(let y=top;y<bottom;y++){
  // The actual lane width and the depth coordinate each follow the same camera equation.
  const scale=1/3.55+((y+.5)/h-.14)/.66*(1-1/3.55);
  const depth=clamp(1-(1/scale-1)/2.55,far,near);
  const sy=clamp((depth-far)/(near-far)*sourceH-.5,0,sourceH-1);
  const left=f.project(0,depth)[0],right=f.project(1,depth)[0];
  ctx.drawImage(source,0,sy,sourceW,1,left,y,right-left,1);
 }
 perspectiveDeckCache.set(source,dest);
 return dest;
}

function flatSprite(painter,image,x,y,w,h,alpha=1,angle=0) {
 if(image&&w>0&&h>0)painter.sprite(image,x,y,w,h,alpha,angle);
}

export function drawProjectedField(painter,{width,height,direction,notes,time,lead,pressed,keys,active,visible,skin,splashAlpha,highwaySkin,doc}) {
 const f=projectedPlayfield(width,height,direction), [far,near]=f.bounds;
 const colors=skin?.colors??COLORS;
 const surface=highwayPalette(highwaySkin,{projected:true}),classic=highwaySkin===CLASSIC_HIGHWAY,{bridge,beam}=surface;
 const deck=painter.textureQuad?highwayDeckArt(highwaySkin,doc,f.perspective):null;
 const lw=f.span/4*(f.perspective?.9:1);
 const [noteW,noteH]=skin?spriteSize(skin,lw):[Math.max(14,lw-16),14];
 const noteAlong=Math.min(noteH,f.travel*.13);
 const travelAngle=direction==='up'?Math.PI:direction==='left'?Math.PI/2:direction==='right'?-Math.PI/2:0;
 const drawPoly=(u0,p0,u1,p1,color,alpha)=>painter.poly(quad(f,u0,p0,u1,p1),color,alpha);
 const noteU=lane=>(lane+.5)/4;
 const marker=(u,p,sprite,color,scale=1,alpha=1,rotation=0,role='note')=>{
  const [x,y]=f.project(u,p),localScale=f.perspective?f.depthScale(p):1;
  if(f.perspective&&role!=='splash'){
   const faceWidth=clamp(noteW/(width*.9),.095,.212)*scale;
   const depth=clamp((noteAlong/height)*.355,.022,.074)*scale/Math.sqrt(localScale);
   const receptor=role==='receptor',tail=role==='tail';
   const lift=(receptor?.014:tail?.022:.036)*Math.min(1.15,320/Math.max(180,width));
   if(!receptor)painter.poly(quad(f,u-faceWidth*.6,p-depth*.64,u+faceWidth*.6,p+depth*.57),'#040812',.62*alpha);
   perspectivePad(painter,f,u,p,sprite,color,faceWidth,depth,lift,alpha,receptor?'#233849':sprite?'#263b48':color);
   return;
  }
  if(sprite)flatSprite(painter,sprite,x,y-(f.perspective?height*.035*localScale:0),noteW*localScale*scale,noteAlong*localScale*scale,alpha,rotation);
  else {
   const across=(noteW/f.span)*scale/2;
   const along=(noteAlong/f.travel)*scale/(f.perspective?3.9:2*HIT);
   drawPoly(u-across,p-along,u+across,p+along,color,alpha);
  }
 };
 painter.begin(width,height);
 if(f.perspective){
  prism(painter,f,-.035,far,1.035,near,-.039,-.006,bridge,.98);
  for(const p of [.13,.43,.7,.91,1.048]){
   prism(painter,f,-.063,p-.012,1.063,p+.012,-.052,-.011,bridge,.94);
   painter.poly(quad(f,-.057,p-.002,1.057,p,-.008),'#678697',.68);
  }
 }
 if(deck){
  if(f.perspective){
   const image=perspectiveDeck(deck,doc);
   if(image)painter.sprite(image,width/2,height/2,width,height,.96);
  }else{
   const [a,b,c,d]=quad(f,0,far,1,near);
   painter.textureQuad(deck,[d,c,b,a],.96);
  }
 }
 for(let i=0;i<4;i++){
  const u=i/4;
  const type=pressed[i]?2:i%2;
  if(!deck||pressed[i])drawPoly(u+(deck?.005:0),far,u+.25-(deck?.005:0),near,surface.surface[type],classic&&f.perspective&&!pressed[i]?.96:surface.opacity[type]);
  if(!deck)drawPoly(u-.0015,far,u+.0015,near,i===0&&!classic?surface.edge:surface.rail??colors[i],i===0&&!classic?surface.edgeAlpha:surface.railAlpha);
 }
 if(!deck)drawPoly(.998,far,1,near,surface.edge,surface.edgeAlpha);
 if(f.perspective){
  for(const [a,b] of [[-.036,-.005],[1.005,1.036]]){
   prism(painter,f,a,far,b,near,-.028,.015,beam,.98);
   painter.poly(quad(f,a+.006,far,b-.006,near,.016),surface.accent,.62);
  }
  for(const p of [.12,.3,.49,.66,.8,.91,1.06])
   drawPoly(0,p-.0015,1,p+.0015,'#7997a9',p<.7?.13:.22);
 }
 const hitWidth=f.perspective?.0026:.7/f.travel/HIT;
 if(f.perspective){
  prism(painter,f,-.02,1-hitWidth*2.5,1.02,1+hitWidth*2.5,-.006,.009,bridge,.99);
  painter.poly(quad(f,-.021,1-hitWidth,1.021,1+hitWidth,.012),classic?'#a5f8e4':surface.hit,.93);
 }else drawPoly(0,1-hitWidth,1,1+hitWidth,surface.hit,surface.hitAlpha);
 for(let i=0;i<4;i++){
  const u=noteU(i),sprite=skin?.sprites[pressed[i]?skin.pressed[i]:skin.idle[i]];
  if(f.perspective)marker(u,1,sprite,pressed[i]?'#defaf1':colors[i],1.04,pressed[i]?1:.88,0,'receptor');
  else if(!sprite){
   marker(u,1,null,colors[i],1.22,pressed[i]?.9:.66);
   marker(u,1,null,pressed[i]?colors[i]:'#26354b',1,.98);
  }else marker(u,1,sprite,colors[i],1,1,f.horizontal?travelAngle:0);
  const [x,y]=f.project(u,f.perspective?1.045:1.115);
  if(keys[i])painter.label(String(keys[i]),x,y,Math.round(clamp(lw*.22,10,17)),'#d7e3f7');
 }
 const list=visible(notes,time,lead,active),prepared=[];
 for(const n of list){
  const u=noteU(n.lane),isHeld=n.state===2,p=approachPosition(n.t,time,lead,isHeld);
  if(p>near+.05)continue;
  const tail=approachPosition(n.end,time,lead);
  const color=colors[n.lane];
  if(Number.isFinite(tail)&&n.end>n.t&&p>=far&&tail<=near){
   const p0=Math.max(far,tail),p1=Math.min(near,p),half=clamp(noteW/f.span*.25,.015,.065);
   if(p1>=p0){
    if(f.perspective){
     prism(painter,f,u-half*.8,p0,u+half*.8,p1,0,.014,{front:'#203c52',side:'#2e4f65',top:color},isHeld?.97:.71);
     painter.poly(quad(f,u-half*.25,p0,u+half*.25,p1,.015),'#e1faff',isHeld?.86:.5);
    }else{
     drawPoly(u-half,p0,u+half,p1,color,isHeld?.88:.51);
     drawPoly(u-half*.25,p0,u+half*.25,p1,'#e1faff',isHeld?.86:.5);
    }
    if(tail>=far)marker(u,tail,skin?.sprites[skin.hold?.tail?.[n.lane]],color,.51,.95,travelAngle,'tail');
   }
  }
  prepared.push([n,u,p,color]);
 }
 if(f.perspective)prepared.sort((a,b)=>a[2]-b[2]);
 for(const [n,u,p,color] of prepared){
  const id=n.end&&skin?.hold?skin.hold.head[n.lane]:skin?.tap[n.lane];
  marker(u,p,skin?.sprites[id],color,1,1,f.horizontal?travelAngle:0);
 }
 if(skin&&splashAlpha)for(let i=0;i<4;i++){
  const alpha=splashAlpha(i,time);
  if(alpha>0)marker(noteU(i),1,skin.sprites[skin.splash[i]],colors[i],1.35,alpha,f.horizontal?travelAngle:0,'splash');
 }
 painter.end();
}

export class ProjectedCanvasPainter {
 constructor(ctx,opaque=false){this.ctx=ctx;this.opaque=opaque;}
 begin(w,h){if(this.opaque){this.ctx.fillStyle='#111923';this.ctx.fillRect(0,0,w,h);}else this.ctx.clearRect(0,0,w,h);}
 poly(points,color,alpha=1){
  const c=this.ctx;c.globalAlpha=alpha;c.fillStyle=color;c.beginPath();c.moveTo(...points[0]);points.slice(1).forEach(p=>c.lineTo(...p));c.closePath();c.fill();
 }
 sprite(image,x,y,w,h,alpha=1,angle=0){
  const c=this.ctx;c.globalAlpha=alpha;c.save();c.translate(x,y);if(angle)c.rotate(angle);c.drawImage(image,-w/2,-h/2,w,h);c.restore();
 }
 textureQuad(image,points,alpha=1){
  const c=this.ctx,[a,b,d,e]=points;
  const draw=(p0,p1,p2,origin,xAxis,yAxis)=>{
   c.save();c.globalAlpha=alpha;c.beginPath();c.moveTo(...p0);c.lineTo(...p1);c.lineTo(...p2);c.closePath();c.clip();
   c.transform(xAxis[0],xAxis[1],yAxis[0],yAxis[1],origin[0],origin[1]);
   c.drawImage(image,0,0,1,1);c.restore();
  };
  const delta=(u,v)=>[u[0]-v[0],u[1]-v[1]];
  draw(a,b,d,a,delta(b,a),delta(d,b));
  draw(a,d,e,a,delta(d,e),delta(e,a));
 }
 label(text,x,y,size,color){
  const c=this.ctx;c.globalAlpha=1;c.fillStyle=color;c.font=`bold ${size}px system-ui`;c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y);
 }
 end(){this.ctx.globalAlpha=1;this.ctx.textBaseline='alphabetic';}
}

class ProjectedThreePainter {
 constructor(T,renderer){
  this.T=T;this.renderer=renderer;this.scene=new T.Scene();this.camera=new T.OrthographicCamera(0,1,0,-1,.1,10);this.camera.position.z=2;
  this.pool=[];this.textures=new Map();this.labels=new Map();this.cursor=0;
 }
 begin(w,h){
  if(w!==this.w||h!==this.h){
   this.renderer.setSize(w,h,false);this.camera.right=w;this.camera.bottom=-h;this.camera.updateProjectionMatrix();
   this.w=w;this.h=h;
  }
  this.cursor=0;
 }
 paint(points,color,alpha,map=null){
  let m=this.pool[this.cursor++];
  const T=this.T;
  if(!m){
   const g=new T.BufferGeometry();
   const pos=new T.BufferAttribute(new Float32Array(12),3).setUsage(T.DynamicDrawUsage);
   g.setAttribute('position',pos);
   g.setAttribute('uv',new T.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));
   g.setIndex([0,1,2,0,2,3]);
   m=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,depthTest:false}));
   m.frustumCulled=false;this.pool.push(m);this.scene.add(m);
  }
  m.visible=true;m.renderOrder=this.cursor;
  const mat=m.material;mat.color.set(color);mat.opacity=alpha;
  if(mat.map!==map){mat.map=map;mat.needsUpdate=true;}
  const pos=m.geometry.attributes.position;
  points.forEach(([x,y],i)=>pos.setXYZ(i,x,-y,0));
  pos.needsUpdate=true;
 }
 poly(points,color,alpha=1){this.paint(points,color,alpha);}
 texture(image){
  if(!this.textures.has(image)){
   const tx=new this.T.CanvasTexture(image);tx.colorSpace=this.T.SRGBColorSpace;
   this.textures.set(image,tx);
  }
  return this.textures.get(image);
 }
 sprite(image,x,y,w,h,alpha=1,angle=0){
  const t=Math.cos(angle),s=Math.sin(angle);
  const points=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]].map(([dx,dy])=>[x+dx*t-dy*s,y+dx*s+dy*t]);
  this.paint(points,0xffffff,alpha,this.texture(image));
 }
 textureQuad(image,points,alpha=1){this.paint(points,0xffffff,alpha,this.texture(image));}
 label(text,x,y,size,color){
  if(!text)return;
  const k=text+'|'+color;
  let image=this.labels.get(k);
  if(!image){
   if(this.labels.size>=32){
    const oldest=this.labels.keys().next().value, old=this.labels.get(oldest);
    this.textures.get(old)?.dispose();this.textures.delete(old);this.labels.delete(oldest);
   }
   image=document.createElement('canvas');image.width=160;image.height=48;
   const ctx=image.getContext('2d');ctx.fillStyle=color;ctx.font='bold 32px system-ui';ctx.textBaseline='middle';ctx.textAlign='center';
   ctx.fillText(text,80,24,152);this.labels.set(k,image);
  }
  const h=size/32*48;
  this.sprite(image,x,y,h*160/48,h);
 }
 end(){
  for(let i=this.cursor;i<this.pool.length;i++)this.pool[i].visible=false;
  this.renderer.render(this.scene,this.camera);
 }
 dispose(){
  for(const m of this.pool){m.geometry.dispose();m.material.dispose();}
  for(const tx of this.textures.values())tx.dispose();
 }
}

export function installScrollProjection(stage,{host,direction,skin,visible}){
 const original=stage.draw.bind(stage),dispose=stage.dispose.bind(stage);
 let mode=normalizeScrollDirection(direction),painter;
 stage.laneAt=(x,y,width,height)=>playfieldLaneAt(x,y,width,height,mode);
 stage.setDirection=value=>{
  const next=normalizeScrollDirection(value);
  if(next!==mode){mode=next;stage.w=null;if(painter instanceof ProjectedThreePainter)painter.w=null;}
  return mode;
 };
 stage.draw=(notes,time,lead,pressed,keys,active=[])=>{
  if(mode==='down')return original(notes,time,lead,pressed,keys,active);
  const [width,height]=stage.mobile?stage.measure.read():[host.clientWidth||400,host.clientHeight||600];
  if(stage.canvas){
   const d=stage.mobile?mobileRenderScale(width,height,stage.mobileReduced):Math.min(globalThis.devicePixelRatio||1,2),w=Math.round(width*d),h=Math.round(height*d);
   if(stage.canvas.width!==w||stage.canvas.height!==h){stage.canvas.width=w;stage.canvas.height=h;}
   stage.ctx.setTransform(d,0,0,d,0,0);
   painter??=new ProjectedCanvasPainter(stage.ctx,stage.mobile);
  }else painter??=new ProjectedThreePainter(stage.T,stage.r);
  drawProjectedField(painter,{width,height,direction:mode,notes,time,lead,pressed,keys:stage.mobile?[]:keys,active,visible,doc:host.ownerDocument,highwaySkin:highwayIdForHost(host),skin:skin?.native?null:skin,splashAlpha:stage.mobileReduced?null:stage.opacity?.bind(stage)});
 };
 stage.dispose=()=>{painter?.dispose?.();dispose();};
 return stage;
}
