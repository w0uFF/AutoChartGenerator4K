import {highwayPalette,paintLaneSurface,paintLaneHit,highwayIdForHost,paintModelDeck} from './highway-skin.js';
import {mobileRenderScale,observeStageSize} from './mobile-gameplay.js';
import {paintHoldArt,paintHoldArtMeshes} from './skin-hold-art.js';
import {holdSpan,paintHold,placeHoldMeshes} from './hold-render.js';
import {spriteSize} from './skins.js';
const HIT=.82, LIFE=.18;
class Effects{constructor(skin,visible){this.skin=skin;this.visible=visible;this.hits=[-Infinity,-Infinity,-Infinity,-Infinity];}onJudgments(events,t){for(const e of events)if(e.judge!=='Miss')this.hits[e.lane]=t;}opacity(i,t){return Math.max(0,Math.min(1,1-(t-this.hits[i])/LIFE));}}
class CanvasSkin extends Effects{
 constructor(host,skin,visible,mobile){super(skin,visible);this.mobile=mobile;this.measure=observeStageSize(host,mobile);this.host=host;this.kind='Canvas 2D · '+skin.name;this.canvas=document.createElement('canvas');this.canvas.setAttribute('aria-label','Four lane rhythm highway');host.replaceChildren(this.canvas);this.ctx=this.canvas.getContext('2d',mobile?{alpha:false}:undefined);}
 draw(notes,t,lead,pressed,keys,active=[]){const [w,h]=this.measure.read(),d=this.mobile?mobileRenderScale(w,h,this.mobileReduced):Math.min(devicePixelRatio||1,2),c=this.ctx,lw=w/4,y=h*HIT,[nw,nh]=spriteSize(this.skin,lw),s=this.skin;if(this.canvas.width!==Math.round(w*d)||this.canvas.height!==Math.round(h*d)){this.canvas.width=Math.round(w*d);this.canvas.height=Math.round(h*d);}c.setTransform(d,0,0,d,0,0);if(this.mobile){c.fillStyle='#111923';c.fillRect(0,0,w,h);}else c.clearRect(0,0,w,h);const draw=(id,x,yy,ww,hh)=>c.drawImage(s.sprites[id],x-ww/2,yy-hh/2,ww,hh);
 const surface=paintLaneSurface(c,this.host,w,h,pressed,s.colors);for(let i=0;i<4;i++){const x=(i+.5)*lw;draw(pressed[i]?s.pressed[i]:s.idle[i],x,y,nw,nh);c.fillStyle='#cbd7f3';c.font='bold 17px system-ui';c.textAlign='center';if(!this.mobile)c.fillText(keys[i],x,y+nh/2+20);}
 paintLaneHit(c,surface,w,y);
 const list=this.visible(notes,t,lead,active);
 for(const n of list){
  const span=holdSpan(n,t,lead,y),x=(n.lane+.5)*lw;
  if(span&&s.hold&&!this.mobileReduced){
   c.globalAlpha=span.active?1:.82;
   paintHoldArt(c,span,x,nw*.53,s.sprites[s.hold.body[n.lane]],s.sprites[s.hold.tail[n.lane]]);
   c.globalAlpha=1;
  }else if(span&&this.mobileReduced){
   c.fillStyle=s.colors[n.lane];c.globalAlpha=span.active?1:.64;c.fillRect(x-nw*.19,span.top,nw*.38,Math.max(0,span.bottom-span.top));if(span.tail>=0)c.fillRect(x-nw*.25,span.tail-1,nw*.5,3);c.globalAlpha=1;
  }else paintHold(c,span,x,nw*.42,s.colors[n.lane]);
 }
 for(const n of list)draw(n.end&&s.hold?s.hold.head[n.lane]:s.tap[n.lane],(n.lane+.5)*lw,n.state===2?y:y-(n.t-t)*y/lead,nw,nh);
 if(!this.mobileReduced)for(let i=0;i<4;i++){c.globalAlpha=this.opacity(i,t);if(c.globalAlpha>0)draw(s.splash[i],(i+.5)*lw,y,nw*1.35,nh*1.35);}c.globalAlpha=1;
 }
 dispose(){this.measure.close();this.canvas.remove();}
}
class ThreeSkin extends Effects{
 constructor(host,T,skin,visible){super(skin,visible);this.host=host;this.kind='Three.js WebGL · '+skin.name;this.T=T;this.r=new T.WebGLRenderer({antialias:true,alpha:true});this.r.setPixelRatio(Math.min(devicePixelRatio||1,2));this.r.setClearColor(0x000000,0);this.r.outputColorSpace=T.SRGBColorSpace;host.replaceChildren(this.r.domElement);this.scene=new T.Scene();this.camera=new T.OrthographicCamera(0,1,0,-1,.1,100);this.camera.position.z=10;this.geo=new T.PlaneGeometry(1,1);this.textures=new Map();for(const [id,c] of Object.entries(skin.sprites)){const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;this.textures.set(id,tx);}this.pool=[];this.holdPool=[];this.artPool=[];this.labels=[];this.lanes=[];this.receptors=[];this.splashes=[];this.lines=[];for(let i=0;i<4;i++){this.lanes.push(this.mesh(0x0b1020,0,true));this.lines.push(this.mesh(skin.colors[i],1));this.receptors.push(this.mesh(0xffffff,2,true));this.splashes.push(this.mesh(0xffffff,5,true));const c=document.createElement('canvas');c.width=128;c.height=64;const tx=new T.CanvasTexture(c);const m=this.mesh(0xffffff,3,true);m.material.map=tx;this.labels.push({c,tx,m,key:''});}this.line=this.mesh(0x65738a,1.1);this.rail=this.mesh(0x344052,1);}
 mesh(color,z,transparent=false){const m=new this.T.Mesh(this.geo,new this.T.MeshBasicMaterial({color,transparent,depthWrite:!transparent}));m.position.z=z;m.renderOrder=z;this.scene.add(m);return m;}
 place(m,x,y,w,h){m.position.x=x;m.position.y=-y;m.scale.set(w,h,1);}
 sprite(m,id){const tx=this.textures.get(id);if(m.material.map!==tx){m.material.map=tx;m.material.needsUpdate=true;}}
 draw(notes,t,lead,pressed,keys,active=[]){const w=this.host.clientWidth||400,h=this.host.clientHeight||600;if(w!==this.w||h!==this.h){this.w=w;this.h=h;this.r.setSize(w,h,false);this.camera.right=w;this.camera.bottom=-h;this.camera.updateProjectionMatrix();}const lw=w/4,y=h*HIT,[nw,nh]=spriteSize(this.skin,lw),s=this.skin,p=highwayPalette(highwayIdForHost(this.host),{skinned:true});
 const deck=paintModelDeck(this,p,w,h);for(let i=0;i<4;i++){const x=(i+.5)*lw,type=pressed[i]?2:i%2;this.place(this.lanes[i],x,h/2,lw,h);this.lanes[i].visible=!deck||Boolean(pressed[i]);this.lines[i].visible=!deck;this.lanes[i].renderOrder=deck?.5:0;this.lanes[i].material.color.set(p.surface[type]);this.lanes[i].material.opacity=p.opacity[type];this.lines[i].material.color.set(i===0&&p.edgeAlpha?p.edge:p.rail??s.colors[i]);this.place(this.lines[i],i*lw,h/2,1,h);this.sprite(this.receptors[i],pressed[i]?s.pressed[i]:s.idle[i]);this.place(this.receptors[i],x,y,nw,nh);const l=this.labels[i];if(l.key!==keys[i]){const c=l.c.getContext('2d');c.clearRect(0,0,128,64);c.fillStyle='#cbd7f3';c.font='bold 40px sans-serif';c.textAlign='center';c.fillText(keys[i],64,46);l.key=keys[i];l.tx.needsUpdate=true;}this.place(l.m,x,y+nh/2+15,64,32);const fx=this.splashes[i];fx.material.opacity=this.opacity(i,t);fx.visible=fx.material.opacity>0;this.sprite(fx,s.splash[i]);this.place(fx,x,y,nw*1.35,nh*1.35);}
 this.line.material.color.set(p.edgeAlpha?p.hit:0x65738a);this.place(this.line,w/2,y,w,1);this.rail.visible=!deck&&Boolean(p.edgeAlpha);if(p.edgeAlpha){this.rail.material.color.set(p.edge);this.place(this.rail,w-.5,h/2,1,h);}const v=this.visible(notes,t,lead,active);
 const bodies=v.flatMap(n=>{const span=holdSpan(n,t,lead,y);return span?[{...span,x:(n.lane+.5)*lw,width:nw*(s.hold?.body?.length ? .53 : .42),color:s.colors[n.lane],body:s.hold?.body[n.lane],cap:s.hold?.tail[n.lane]}]:[];});
 if(s.hold)paintHoldArtMeshes(this.artPool,bodies,z=>this.mesh(0xffffff,z,true),this.place.bind(this),this.sprite.bind(this),this.textures,this.T);
 else placeHoldMeshes(this.holdPool,bodies,z=>this.mesh(0xffffff,z,true),this.place.bind(this));
 while(this.pool.length<v.length)this.pool.push(this.mesh(0xffffff,4,true));for(let i=0;i<this.pool.length;i++){const m=this.pool[i];m.visible=i<v.length;if(!m.visible)continue;const n=v[i];this.sprite(m,n.end&&s.hold?s.hold.head[n.lane]:s.tap[n.lane]);this.place(m,(n.lane+.5)*lw,n.state===2?y:y-(n.t-t)*y/lead,nw,nh);}this.r.render(this.scene,this.camera);}
 dispose(){this.modelDeckTexture?.dispose();for(const {body} of this.artPool)body.geometry.dispose();for(const tx of this.textures.values())tx.dispose();for(const l of this.labels)l.tx.dispose();this.scene.traverse(x=>x.material?.dispose());this.geo.dispose();this.r.dispose();this.r.domElement.remove();}
}
export function createSkinnedStage(host,T,skin,visible,mobile=false){if(T)try{return new ThreeSkin(host,T,skin,visible);}catch(e){console.warn('Skin WebGL unavailable',e);}return new CanvasSkin(host,skin,visible,mobile);}
