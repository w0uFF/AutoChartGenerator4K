import {highwayPalette,highwayIdForHost,graphiteDeckArt,highwayDeckArt} from './highway-skin.js';
import {mobileRenderScale,observeStageSize} from './mobile-gameplay.js';
import {normalizeScrollDirection,playfieldLaneAt} from './playfield-projection.js';
import {spriteSize} from './skins.js';

const HIT=.82, SPLASH_LIFE=.18, STRIDE=13, SIZE=128, COLS=6;
const COLORS=['#77ddf7','#a59bff','#a59bff','#77ddf7'];
const VERTEX=`#version 300 es
layout(location=0) in vec4 aRect;
layout(location=1) in vec4 aUV;
layout(location=2) in vec4 aColor;
layout(location=3) in float aRepeat;
uniform vec2 uSize;
flat out vec4 vUV;
flat out vec4 vColor;
flat out float vRepeat;
out vec2 vCorner;
const vec2 corners[6]=vec2[6](vec2(0,0),vec2(1,0),vec2(0,1),vec2(0,1),vec2(1,0),vec2(1,1));
void main(){
 vCorner=corners[gl_VertexID];
 vec2 p=(aRect.xy+vCorner*aRect.zw)/uSize;
 gl_Position=vec4(2.0*p.x-1.0,1.0-2.0*p.y,0.0,1.0);
 vUV=aUV;
 vColor=aColor;
 vRepeat=aRepeat;
}`;
const FRAGMENT=`#version 300 es
precision highp float;
uniform sampler2D uAtlas;
flat in vec4 vUV;
flat in vec4 vColor;
flat in float vRepeat;
in vec2 vCorner;
out vec4 outColor;
void main(){
 vec2 sampleCorner=vCorner;
 if(vRepeat>0.0) sampleCorner.y=fract(sampleCorner.y*vRepeat);
 outColor=texture(uAtlas,mix(vUV.xy,vUV.zw,sampleCorner))*vColor;
}`;

const tint=(r,g,b)=>[r/255,g/255,b/255];
const hexTint=value=>{
 const hex=/^#?([0-9a-f]{6})$/i.exec(String(value));
 return hex?tint(...hex[1].match(/../g).map(s=>parseInt(s,16))):tint(255,255,255);
};
const WHITE=[1,1,1];
const BACKDROP=tint(17,25,35);
const RECEPTOR_IDLE=hexTint('#26354b'),paletteTints=new WeakMap();
function tints(p){
 let t=paletteTints.get(p);
 if(!t){t={surface:p.surface.map(hexTint),rail:p.rail&&hexTint(p.rail),edge:p.edge&&hexTint(p.edge),hit:hexTint(p.hit)};paletteTints.set(p,t);}
 return t;
}

function shader(gl,type,source){
 const obj=gl.createShader(type);
 if(!obj)throw Error('Mobile GPU shader unavailable.');
 gl.shaderSource(obj,source);gl.compileShader(obj);
 if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS)){
  const err=gl.getShaderInfoLog(obj);gl.deleteShader(obj);throw Error(err||'Mobile GPU shader failed to compile.');
 }
 return obj;
}
function program(gl){
 const result=gl.createProgram();
 if(!result)throw Error('Mobile GPU program unavailable.');
 let vert,frag;
 try{
  vert=shader(gl,gl.VERTEX_SHADER,VERTEX);frag=shader(gl,gl.FRAGMENT_SHADER,FRAGMENT);
  gl.attachShader(result,vert);gl.attachShader(result,frag);gl.linkProgram(result);
  if(!gl.getProgramParameter(result,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(result)||'Mobile GPU program failed to link.');
  return result;
 }catch(error){gl.deleteProgram(result);throw error;}
 finally{if(vert)gl.deleteShader(vert);if(frag)gl.deleteShader(frag);}
}

function makeAtlas(doc,skin,max){
 const names=skin?.native||!skin?[]:[...new Set(
  [skin.tap,skin.idle,skin.pressed,skin.splash,skin.hold?.head,skin.hold?.body,skin.hold?.tail].flat().filter(id=>id!=null)
 )];
 if(names.length>28||names.some(id=>!skin.sprites?.[id]?.width||!skin.sprites[id].height))throw Error('Mobile GPU skin is unsupported.');
 const canvas=doc.createElement('canvas'),regions=new Map();
 canvas.width=names.length?COLS*SIZE:SIZE;canvas.height=names.length?Math.ceil((names.length+1)/COLS)*SIZE:SIZE;
 if(canvas.width>max||canvas.height>max)throw Error('Mobile GPU atlas exceeds the device limit.');
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Mobile GPU atlas could not be built.');
 const region=(x,y,w,h,aspect=h/w)=>[(x+.5)/canvas.width,(y+.5)/canvas.height,(x+w-.5)/canvas.width,(y+h-.5)/canvas.height,aspect];
 ctx.fillStyle='#fff';ctx.fillRect(0,0,2,2);
 const white=region(0,0,2,2),art=graphiteDeckArt(doc);
 const deck=region(4,1,SIZE-5,SIZE-2);
 if(art)ctx.drawImage(art,4,1,SIZE-5,SIZE-2);
 names.forEach((id,index)=>{
  const img=skin.sprites[id],slot=index+1,x=slot%COLS*SIZE+1,y=Math.floor(slot/COLS)*SIZE+1;
  const scale=Math.min(1,(SIZE-2)/Math.max(img.width,img.height));
  const w=Math.max(1,Math.round(img.width*scale)),h=Math.max(1,Math.round(img.height*scale));
  ctx.drawImage(img,x,y,w,h);
  regions.set(id,region(x,y,w,h,img.height/img.width));
 });
 return {canvas,white,regions,deck,art};
}

export class MobileBatchedStage {
 constructor(host,skin,visible,onLost,{allowSoftware=false}={}){
  this.host=host;this.skin=skin&&!skin.native?skin:null;this.visible=visible;
  this.hits=new Float64Array(4);this.hits.fill(-Infinity);
  this.colors=(this.skin?.colors??COLORS).map(hexTint);this.kind='Mobile WebGL2 · Batched';
  this.instances=new Float32Array(128*STRIDE);this.capacity=0;this.quads=0;this.mobile=true;
  const canvas=this.canvas=host.ownerDocument.createElement('canvas');
  canvas.setAttribute('aria-label','Four lane rhythm highway');
  const gl=this.gl=canvas.getContext('webgl2',{
   alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,
   powerPreference:'default',failIfMajorPerformanceCaveat:!allowSoftware
  });
  if(!gl)throw Error('Mobile WebGL2 unavailable.');
  try{
   this.prg=program(gl);
   this.data=gl.createBuffer();this.vao=gl.createVertexArray();this.texture=gl.createTexture();
   if(!this.data||!this.vao||!this.texture)throw Error('Could not allocate mobile GPU batch.');
   gl.useProgram(this.prg);
   this.sizeUniform=gl.getUniformLocation(this.prg,'uSize');
   gl.uniform1i(gl.getUniformLocation(this.prg,'uAtlas'),0);
   gl.bindVertexArray(this.vao);
   gl.bindBuffer(gl.ARRAY_BUFFER,this.data);
   for(let i=0;i<4;i++){
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,i===3?1:4,gl.FLOAT,false,STRIDE*4,i*16);
    gl.vertexAttribDivisor(i,1);
   }
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
   const {canvas:atlas,regions,white,deck,art}=makeAtlas(host.ownerDocument,this.skin,gl.getParameter(gl.MAX_TEXTURE_SIZE));
   this.regions=regions;this.white=white;this.deck=deck;this.deckImage=art;
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
   if(gl.getError()!==gl.NO_ERROR)throw Error('Mobile GPU atlas upload rejected.');
   gl.disable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.clearColor(...BACKDROP,1);
   host.replaceChildren(canvas);
   this.measure=observeStageSize(host,true);
   this.lost=()=>{if(!this.disposed)onLost?.();};
   canvas.addEventListener('webglcontextlost',this.lost);
  }catch(error){this.dispose();throw error;}
 }
 onJudgments(events,t){
  for(const event of events)if(event.judge!=='Miss')this.hits[event.lane]=t;
 }
 quad(x,y,w,h,uv=this.white,color=WHITE,alpha=1,repeat=0){
  if(!(w>0&&h>0))return;
  const i=this.quads++*STRIDE;
  if(i>=this.instances.length){const grown=new Float32Array(this.instances.length*2);grown.set(this.instances);this.instances=grown;}
  const a=this.instances;
  a[i]=x;a[i+1]=y;a[i+2]=w;a[i+3]=h;
  a[i+4]=uv[0];a[i+5]=uv[1];a[i+6]=uv[2];a[i+7]=uv[3];
  a[i+8]=color[0];a[i+9]=color[1];a[i+10]=color[2];a[i+11]=alpha;
  a[i+12]=repeat;
 }
 sprite(id,x,y,w,h,alpha=1){
  const uv=this.regions.get(id);
  if(uv)this.quad(x-w/2,y-h/2,w,h,uv,WHITE,alpha);
 }
 draw(notes,time,lead,pressed,keys,active=[]){
  const gl=this.gl,[w,h]=this.measure.read(),d=mobileRenderScale(w,h,this.mobileReduced);
  const dw=Math.max(1,Math.round(w*d)),dh=Math.max(1,Math.round(h*d));
  if(this.canvas.width!==dw||this.canvas.height!==dh){this.canvas.width=dw;this.canvas.height=dh;gl.viewport(0,0,dw,dh);}
  else if(this.w==null)gl.viewport(0,0,dw,dh);
  if(this.w!==w||this.h!==h){this.w=w;this.h=h;gl.uniform2f(this.sizeUniform,w,h);}
  const lw=w/4,y=h*HIT,skin=this.skin,thisColor=this.colors;
  const dims=skin?spriteSize(skin,lw):null,nw=dims?.[0],nh=dims?.[1];
  this.quads=0;
  const highway=highwayIdForHost(this.host),p=highwayPalette(highway,{skinned:Boolean(skin)}),t=tints(p);
  const art=highwayDeckArt(highway,this.host.ownerDocument),deck=art&&this.deck;
  if(art&&art!==this.deckImage){
   const tile=this.deckTile??=this.host.ownerDocument.createElement('canvas');
   tile.width=SIZE-5;tile.height=SIZE-2;
   tile.getContext('2d').drawImage(art,0,0,tile.width,tile.height);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture);
   gl.texSubImage2D(gl.TEXTURE_2D,0,4,1,gl.RGBA,gl.UNSIGNED_BYTE,tile);
   this.deckImage=art;
  }
  if(deck)this.quad(0,0,w,h,deck);
  for(let i=0;i<4;i++){
   const x=(i+.5)*lw,down=pressed[i];
   const type=down?2:i%2;
   if(!deck||down)this.quad(i*lw+(deck?2:0),0,lw-(deck?4:0),h,this.white,t.surface[type],p.opacity[type]);
   if(!deck)this.quad(i*lw,0,1,h,this.white,i===0&&p.edgeAlpha?t.edge:t.rail??thisColor[i],i===0&&p.edgeAlpha?p.edgeAlpha:p.railAlpha);
   if(skin)this.sprite(down?skin.pressed[i]:skin.idle[i],x,y,nw,nh);
   else{
    this.quad(i*lw+8,y-10,lw-16,20,this.white,thisColor[i]);
    this.quad(i*lw+9,y-9,lw-18,18,this.white,down?thisColor[i]:RECEPTOR_IDLE);
   }
  }
  if(!deck&&p.edgeAlpha)this.quad(w-1,0,1,h,this.white,t.edge,p.edgeAlpha);
  this.quad(0,y-1,w,1,this.white,t.hit,p.hitAlpha);
  const list=this.visible(notes,time,lead,active),rate=y/lead;
  for(const n of list){
   if(!(n.end>n.t))continue;
   const lane=n.lane,x=(lane+.5)*lw,activeHold=n.state===2;
   const head=activeHold?y:y-(n.t-time)*rate,tail=y-(n.end-time)*rate;
   const top=Math.max(-1,tail),height=Math.max(0,Math.max(-1,head)-top);
   const body=skin?.hold&&!this.mobileReduced&&this.regions.get(skin.hold.body[lane]);
   if(body){
    const fullWidth=nw*.53,alpha=activeHold?1:.82;
    this.quad(x-fullWidth/2,top,fullWidth,height,body,WHITE,alpha,height/(fullWidth*body[4]));
    if(tail>=0){
     const id=skin.hold.tail[lane],cap=this.regions.get(id),cw=fullWidth*1.14;
     if(cap)this.sprite(id,x,tail,cw,cw*cap[4],alpha);
    }
   }else if(skin&&this.mobileReduced){
    this.quad(x-nw*.19,top,nw*.38,height,this.white,thisColor[lane],activeHold?1:.64);
    if(tail>=0)this.quad(x-nw*.25,tail-1,nw*.5,3,this.white,thisColor[lane],activeHold?1:.64);
   }else{
    const bw=skin?nw*.42:lw*.36,col=thisColor[lane];
    this.quad(x-bw/2,top,bw,height,this.white,col,activeHold?.82:.48);
    this.quad(x-bw*.12,top,bw*.24,height,this.white,col,activeHold?1:.82);
    if(tail>=0)this.quad(x-bw*.63,tail-2,bw*1.26,4,this.white,col,activeHold?1:.82);
   }
  }
  for(const n of list){
   const lane=n.lane,ny=n.state===2?y:y-(n.t-time)*rate;
   if(skin)this.sprite(n.end&&skin.hold?skin.hold.head[lane]:skin.tap[lane],(lane+.5)*lw,ny,nw,nh);
   else{
    this.quad(lane*lw+8,ny-7,lw-16,14,this.white,thisColor[lane]);
    this.quad(lane*lw+8,ny-7,lw-16,2,this.white,WHITE,.6);
   }
  }
  if(skin&&!this.mobileReduced)for(let i=0;i<4;i++){
   const alpha=Math.max(0,Math.min(1,1-(time-this.hits[i])/SPLASH_LIFE));
   if(alpha>0)this.sprite(skin.splash[i],(i+.5)*lw,y,nw*1.35,nh*1.35,alpha);
  }
  if(this.capacity!==this.instances.byteLength){
   this.capacity=this.instances.byteLength;gl.bufferData(gl.ARRAY_BUFFER,this.capacity,gl.DYNAMIC_DRAW);
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,this.instances,0,this.quads*STRIDE);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArraysInstanced(gl.TRIANGLES,0,6,this.quads);
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.measure?.close();
  if(this.lost)this.canvas.removeEventListener('webglcontextlost',this.lost);
  const gl=this.gl;
  if(this.texture)gl.deleteTexture(this.texture);
  if(this.vao)gl.deleteVertexArray(this.vao);
  if(this.data)gl.deleteBuffer(this.data);
  if(this.prg)gl.deleteProgram(this.prg);
  if(!gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
  this.canvas.remove();
 }
}

export function createMobileBatchedPlayfield(host,skin,direction,visible,createFallback){
 let mode=normalizeScrollDirection(direction),activity,failed=false,reduced=false,disposed=false;
 const fallback=()=>createFallback(mode);
 function lose(){
  if(disposed||failed||!(activity instanceof MobileBatchedStage))return;
  failed=true;activity?.dispose();activity=fallback();activity.mobileReduced=reduced;
 }
 function choose(){
  activity?.dispose();
  activity=null;
  if(mode==='down'&&!failed){
   try{activity=new MobileBatchedStage(host,skin,visible,lose);}
   catch{failed=true;}
  }
  activity??=fallback();
  activity.mobileReduced=reduced;
 }
 choose();
 return {
  get kind(){return activity.kind;},
  get mobileReduced(){return reduced;},
  set mobileReduced(value){reduced=value;activity.mobileReduced=value;},
  laneAt:(x,y,w,h)=>playfieldLaneAt(x,y,w,h,mode),
  setDirection(value){const next=normalizeScrollDirection(value);if(mode!==next){mode=next;choose();}return mode;},
  onJudgments(events,t){if(!disposed)activity.onJudgments?.(events,t);},
  draw(...args){
   if(disposed)return;
   try{activity.draw(...args);}
   catch(error){
    if(!(activity instanceof MobileBatchedStage))throw error;
    lose();activity.draw(...args);
   }
  },
  dispose(){disposed=true;activity.dispose();}
 };
}
