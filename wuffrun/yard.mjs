import {cueBackingSize} from "./cue-pixels.mjs?v=pause-companion-hd";
import {ACTIONS,CONNECTORS,connectorRadius,holdObstacle} from "./chart.mjs?v=repeat-limit-1026";

import {INPUT_SHAPES,shapeIsFilled} from "./controls.mjs?v=device-cues";
import {THEMES,COMPANIONS} from "./packs.mjs?v=worlds-restored";

const straight=[{t:0,dir:1,level:0}];
const W=960,H=540,X=220,FLOOR=421,SPEED=405;
const symbol={jump:"↑",slide:"↓",paw:"✦"};
const color={jump:"#ffd387",slide:"#a3e6e1",paw:"#ffac91"};
const timeOf = action => ACTIONS[action]?ACTIONS[action].lock+.06:.28;
const actions=["jump","slide","paw"];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function image(name){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve([name,img]);
    img.onerror=()=>reject(Error("WuffRun artwork could not load."));
    img.src=new URL(`./art/${name}.webp`,import.meta.url).href;
  });
}
function widthFor(asset,height){return asset.naturalWidth*height/asset.naturalHeight;}
const FLOOR_RISE=75;
const platformY=level=>FLOOR-level*FLOOR_RISE;
const ease=u=>u*u*(3-2*u);
export function connectorPoint(edge,u){
  u=clamp(u,0,1);
  const {point,before,radius,startDistance}=edge;
  const type=point.connector??"stairs";
  let reach,climb;
  if(type==="zipline"){
    reach=radius*1.35*u;climb=u;
  }else if(type==="ladder"){
    const lateral=u<.20?u/.20:u>.80?(1-u)/.20:1;
    reach=radius*.32*lateral;
    climb=clamp((u-.20)/.60,0,1);
  }else{
    reach=radius*.73*(1-Math.abs(2*u-1));
    climb=u===1?1:Math.floor(u*8)/8;
  }
  return {distance:startDistance+before.dir*reach,level:before.level+(point.level-before.level)*climb};
}

const cameraSide=direction=>direction===1?X:W-X;
const ladderEntrance=edge=>W/2-(connectorPoint(edge,.5).distance-edge.startDistance)*SPEED;
const LADDER_APPROACH=1.8,LADDER_SETTLE=1.8;
const mix=(from,to,u)=>from+(to-from)*ease(clamp(u,0,1));

export function routePose(route=straight,time){
  const t=Math.max(0,time);
  let edgeTime=0,edgeDistance=0,oldEdge=null;
  function onDeck(point,section,nextEdge=null){
    const fromPrevious=t-edgeTime,toNext=nextEdge?nextEdge.point.t-nextEdge.radius-t:Infinity;
    const edge=toNext<1.38?nextEdge:oldEdge&&fromPrevious<(oldEdge.point.connector==="ladder"?LADDER_SETTLE:1.05)?oldEdge:null;
    const distance=edgeDistance+fromPrevious*point.dir;
    const standard=cameraSide(point.dir);
    let x=standard;
    if(nextEdge?.point.connector==="ladder"&&toNext<LADDER_APPROACH)
      x=mix(ladderEntrance(nextEdge),standard,toNext/LADDER_APPROACH);
    else if(oldEdge?.point.connector==="ladder"&&fromPrevious<LADDER_SETTLE)
      x=mix(ladderEntrance(oldEdge),standard,fromPrevious/LADDER_SETTLE);
    return {section,distance,dir:point.dir,level:point.level,x,floor:platformY(point.level),edge,
      cameraOrigin:x-distance*SPEED,sceneryDistance:distance};
  }
  for(let i=1;i<route.length;i++){
    const point=route[i],before=route[i-1],radius=connectorRadius(point);
    const start=point.t-radius,end=point.t+radius;
    const edge={point,before,radius,startDistance:edgeDistance+(start-edgeTime)*before.dir};
    if(t<start)return onDeck(before,i-1,edge);
    if(t<=end){
      const u=clamp((t-start)/(2*radius),0,1);
      const here=connectorPoint(edge,u),transportDir=point.connector==="zipline"?before.dir:u<.5?before.dir:point.dir;
      const ladder=point.connector==="ladder";
      const x=ladder?ladderEntrance(edge)+(here.distance-edge.startDistance)*SPEED:mix(cameraSide(before.dir),cameraSide(point.dir),u);
      return {section:u<.5?i-1:i,distance:here.distance,dir:transportDir,level:here.level,x,
        floor:platformY(here.level),edge,transfer:{...edge,u},
        cameraOrigin:ladder?ladderEntrance(edge)-edge.startDistance*SPEED:x-here.distance*SPEED,
        sceneryDistance:ladder?edge.startDistance:here.distance};
    }
    edgeDistance=connectorPoint(edge,1).distance;
    edgeTime=end;oldEdge=edge;
  }
  return onDeck(route.at(-1),route.length-1);
}

const artCache=new Map();
function loadArtImage(name){
  if(!artCache.has(name))artCache.set(name,image(name).catch(error=>{artCache.delete(name);throw error;}));
  return artCache.get(name);
}
export async function loadYardArt({theme,companion}){
  const decor=THEMES[theme],sprites=COMPANIONS[companion];
  if(!decor||!sprites)throw Error("This world or companion is not available in the preview.");
  const assetNames=[...[decor.background,decor.ground,decor.jump,decor.slide,decor.paw],...Object.values(decor.connectors),...Object.values(decor.holds),...sprites.runs,...sprites.climb,...sprites.hang,...sprites.push,sprites.jump,sprites.slide,sprites.paw,sprites.miss];
  const pics=Object.fromEntries(await Promise.all(assetNames.map(loadArtImage)));
  const props={jump:pics[decor.jump],slide:pics[decor.slide],paw:pics[decor.paw]};
  return {decor,sprites,pics,props};
}

export async function makeYard(canvas,{theme="night-yard",companion="brahtan",inputHint=()=>null,cueCanvas=null,companionCanvas=null}={}){
  const gfx=canvas.getContext("2d",{alpha:false});
  if(!gfx)throw Error("This browser could not open the playfield.");
  const cues=cueCanvas?.getContext("2d")??gfx;
  const companionCtx=companionCanvas?.getContext("2d");
  let cueDirty=true,cueDpr,lastFrame=null,resizeFrame=0;
  const cueDamage=[];
  const markCue=(left,top,right,bottom)=>{if(cues!==gfx)cueDamage.push([left-3,top-3,right-left+6,bottom-top+6]);};
  function clearCues(){
    if(cues===gfx)return;
    const dpr=window.devicePixelRatio||1;
    if(cueDirty||cueDpr!==dpr){
      const size=cueBackingSize(cueCanvas.clientWidth,cueCanvas.clientHeight,dpr,getComputedStyle(cueCanvas).objectFit);
      if(cueCanvas.width!==size.width||cueCanvas.height!==size.height){
        cueCanvas.width=size.width;
        cueCanvas.height=size.height;
      }
      cueDpr=dpr;cueDirty=false;
    }
    cues.setTransform(cueCanvas.width/W,0,0,cueCanvas.height/H,0,0);
    for(const box of cueDamage)cues.clearRect(...box);
    cueDamage.length=0;
  }
  function previewCompanionContext(show){
    if(!companionCtx)return gfx;
    if(!show){
      if(!companionCanvas.hidden){companionCanvas.hidden=true;companionCanvas.width=companionCanvas.height=1;}
      return gfx;
    }
    companionCanvas.hidden=false;
    const size=cueBackingSize(companionCanvas.clientWidth,companionCanvas.clientHeight,window.devicePixelRatio||1,getComputedStyle(companionCanvas).objectFit,240);
    if(companionCanvas.width!==size.width||companionCanvas.height!==size.height){
      companionCanvas.width=size.width;companionCanvas.height=size.height;
    }
    companionCtx.setTransform(1,0,0,1,0,0);
    companionCtx.clearRect(0,0,size.width,size.height);
    companionCtx.setTransform(size.width/W,0,0,size.height/H,0,0);
    companionCtx.imageSmoothingQuality="high";
    return companionCtx;
  }
  let {decor,sprites,pics,props}=await loadYardArt({theme,companion});
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const glaze=gfx.createLinearGradient(0,0,0,FLOOR);
  glaze.addColorStop(0,"#10202814");glaze.addColorStop(.65,"#111f2830");glaze.addColorStop(1,"#122022a8");
  const soil=gfx.createLinearGradient(0,FLOOR,0,H);
  soil.addColorStop(0,"#42312a");soil.addColorStop(1,"#161a18");
  const sparks=[];
  let move=null,message=null;
  function paintBackground(pose){
    const sky=pics[decor.background],h=H,w=widthFor(sky,h),floor=pose.floor;
    const shift=reduced?10:pose.sceneryDistance*32;
    const flap=Math.floor(shift/w),left=flap*w-shift;
    for(let i=0;i<2;i++){
      const x=left+i*w;
      gfx.save();
      if(Math.abs(flap+i)%2){gfx.translate(x+w,0);gfx.scale(-1,1);gfx.drawImage(sky,0,0,w,h);}
      else gfx.drawImage(sky,x,0,w+.3,h);
      gfx.restore();
    }
    gfx.fillStyle=glaze;gfx.fillRect(0,0,W,FLOOR);
    gfx.fillStyle=soil;gfx.fillRect(0,FLOOR, W,H-FLOOR);
  }
  function worldX(pose,distance){return pose.cameraOrigin+distance*SPEED;}
  function deck(pose,floor,left=0,right=W){
    left=clamp(left,0,W);right=clamp(right,0,W);
    if(right<=left)return;
    const tile=pics[decor.ground],wTile=265,hTile=wTile*tile.naturalHeight/tile.naturalWidth;
    const anchor=pose.cameraOrigin;
    const start=anchor+Math.floor((left-anchor)/wTile)*wTile;
    gfx.save();
    gfx.beginPath();gfx.rect(left,floor,right-left,FLOOR-floor+hTile+35);gfx.clip();
    if(floor<FLOOR-1){
      gfx.fillStyle="#684732";
      for(let x=start+wTile*.16;x<right;x+=wTile)gfx.fillRect(x,floor+10,15,FLOOR-floor+32);
    }
    for(let x=start;x<right;x+=wTile)gfx.drawImage(tile,x,floor,wTile+.35,hTile);
    gfx.restore();
  }
  function paintAsset(texture,x,y,w,h,mirror=false){
    gfx.save();gfx.translate(x+(mirror?w:0),y);
    if(mirror)gfx.scale(-1,1);
    gfx.drawImage(texture,0,0,w,h);
    gfx.restore();
  }
  function paintCourse(pose){
    const edge=pose.edge;
    if(!edge){deck(pose,pose.floor);return;}
    const endpoint=connectorPoint(edge,1),start=worldX(pose,edge.startDistance),end=worldX(pose,endpoint.distance);
    const a=platformY(edge.before.level),b=platformY(edge.point.level),dir=edge.before.dir;
    const type=edge.point.connector??"stairs";
    const place=u=>{const p=connectorPoint(edge,u);return [worldX(pose,p.distance),platformY(p.level)];};
    if(dir===1){deck(pose,a,0,start+3);deck(pose,b,0,end+3);}
    else {deck(pose,a,start-3);deck(pose,b,end-3);}
    const kit=decor.connectors;
    function art(kind,x,y,w,h,mirror=false){
      paintAsset(pics[kit[kind]],x,y,w,h,mirror);
    }
    function bracket(x,y,flip){
      art("landing",x-20,y-5,40,16,flip);
      art("brace",x+(flip?-25:2),y+9,23,23,flip);
    }
    function stairs(from,to){
      const higher=from[1]<to[1]?from:to,lower=from===higher?to:from;
      const left=Math.min(higher[0],lower[0]),right=Math.max(higher[0],lower[0]);
      const width=right-left,height=lower[1]-higher[1];
      if(width>2&&height>2)art("stairs",left-3,higher[1]-3,width+6,height+12,higher[0]<lower[0]);
    }
    gfx.save();gfx.lineCap="round";gfx.lineJoin="round";
    function rail(points,width,stroke){
      gfx.beginPath();points.forEach(([x,y],i)=>i?gfx.lineTo(x,y):gfx.moveTo(x,y));
      gfx.lineWidth=width;gfx.strokeStyle=stroke;gfx.stroke();
    }
    if(type==="zipline"){
      const cable=116;
      for(const [x,y,flip] of [[start,a,dir<0],[end,b,dir>0]])
        art("mast",x-(flip?11:67),y-cable-15,78,cable+20,flip);
      rail([[start,a-cable],[end,b-cable]],6,"#191b1a");
      rail([[start,a-cable-1],[end,b-cable-1]],2,"#b2a689");
      rail([[start,a-cable+1.5],[end,b-cable+1.5]],1,"#685745");
      const length=Math.abs(end-start);
      for(let span=14;span<length;span+=31){
        const u=span/length,x=start+(end-start)*u,y=a+(b-a)*u-cable;
        rail([[x,y-2],[x+2.6,y+1.3]],.8,"#e3ce9d");
      }
      if(pose.transfer)art("trolley",pose.x-18,pose.floor-cable-8,36,29,dir<0);
    }else if(type==="ladder"){
      const [x]=place(.5);
      const stop=x+dir*43;
      art("landing",Math.min(start,stop)-7,a-4,Math.abs(stop-start)+15,16,dir<0);
      paintAsset(pics[decor.holds.gate],stop-22,b+5,44,a-b-2,dir<0);
      const top=Math.min(a,b),low=Math.max(a,b);
      const lx=Math.min(x,start),rx=Math.max(x,start);
      art("landing",lx-9,a-6,rx-lx+18,18,dir<0);
      art("landing",lx-9,b-6,rx-lx+18,18,dir<0);
      art("ladder",x-19,top-23,38,low-top+28);
    }else{
      const [turnX,turnY]=place(.5);
      const stop=turnX-dir*13;
      art("landing",Math.min(start,stop)-5,a-3,Math.max(14,Math.abs(stop-start)+9),15,dir<0);
      paintAsset(pics[decor.holds.gate],stop-21,turnY+4,42,a-turnY-2,dir<0);
      stairs(place(0),place(.5));
      stairs(place(.5),place(1));
      const [x,y]=place(.5);
      bracket(x,y,dir<0);
    }
    gfx.restore();
  }
  function baseRing(x,stroke,alpha=.72,floor=FLOOR){
    gfx.save();gfx.globalAlpha=alpha;gfx.strokeStyle=stroke;gfx.lineWidth=2;
    gfx.beginPath();gfx.ellipse(x,floor+1,19,5,0,0,Math.PI*2);gfx.stroke();gfx.restore();
  }
  function mouseGlyph(x,y,button,ink){
    cues.save();cues.translate(x-7,y-9);
    cues.fillStyle="#22292a";cues.strokeStyle="#f1dcca";cues.lineWidth=1.15;
    cues.beginPath();cues.roundRect(0,0,14,18,6);cues.fill();cues.stroke();
    if(button==="left"||button==="right"){
      cues.fillStyle=ink;
      cues.beginPath();cues.roundRect(button==="left"?1.5:7.5,1.5,5,6.6,2);cues.fill();
    }
    cues.strokeStyle="#f1dcca9c";cues.beginPath();cues.moveTo(1,8.5);cues.lineTo(13,8.5);cues.stroke();
    cues.fillStyle=button==="wheel"?ink:"#f4ddcabb";
    cues.beginPath();cues.roundRect(6.1,2.4,1.8,5,1);cues.fill();
    for(const [which,at] of [["back",10.5],["forward",14]]){
      cues.fillStyle=button===which?ink:"#7c725f";
      cues.fillRect(1,at,2.8,2);
    }
    cues.restore();
  }
  const paths=Object.fromEntries(Object.entries(INPUT_SHAPES).map(([name,d])=>[name,new Path2D(d)]));
  function inputShape(x,y,name,ink){
    cues.save();cues.translate(x-9,y-9);cues.scale(.75,.75);
    cues.fillStyle=ink;cues.strokeStyle=ink;cues.lineWidth=2.8;cues.lineCap="round";cues.lineJoin="round";
    if(shapeIsFilled(name))cues.fill(paths[name]);else cues.stroke(paths[name]);
    cues.restore();
  }
  function cueBadge(x,y,action,alpha){
    if(x<-45||x>W+45)return;
    const hint=inputHint(action),accent=color[action],glyph=symbol[action];
    const label=hint?.label??glyph;
    const separate=Boolean(hint&&(hint.shape||hint.pad||label!==glyph));
    const stick=hint?.shape&&hint.pad&&/^[LR]S$/.test(hint.label??"");
    cues.save();cues.globalAlpha=alpha;
    cues.font="850 15px system-ui";
    const text=separate&&!hint.button&&!hint.shape?Math.min(83,cues.measureText(label).width):0;
    const width=separate?(hint.button||hint.shape?(stick?74:55):41+text):28;
    const center=clamp(x,width/2+3,W-width/2-3),left=center-width/2;
    markCue(left,y-15,left+width,y+18);
    cues.fillStyle="#101413d6";cues.beginPath();cues.roundRect(left,y-12,width,29,8);cues.fill();
    const shade=cues.createLinearGradient(0,y-14,0,y+14);
    shade.addColorStop(0,"#41352bea");shade.addColorStop(.24,"#242321fa");shade.addColorStop(1,"#181b1cfa");
    cues.fillStyle=shade;cues.strokeStyle=accent;cues.lineWidth=1.25;
    cues.beginPath();cues.roundRect(left,y-14,width,27,8);cues.fill();cues.stroke();
    const sx=separate?left+14:center;
    if(separate){
      cues.fillStyle=accent+"36";cues.beginPath();cues.roundRect(left+3,y-10,23,19,5);cues.fill();
    }
    cues.font="950 17px system-ui";cues.fillStyle=accent;cues.textAlign="center";cues.textBaseline="middle";
    cues.fillText(glyph,sx,y);
    if(separate){
      if(hint.button)mouseGlyph(left+39,y,hint.button,accent);
      else if(hint.shape){
        if(stick){
          cues.fillStyle="#fff6e8";cues.font="850 11px system-ui";cues.fillText(hint.label,left+39,y);
        }
        inputShape(left+(stick?59:40),y,hint.shape,hint.ink??"#fff6e8");
      }else{
        cues.font="850 15px system-ui";cues.fillStyle=hint.ink??"#fff6e8";cues.textAlign="left";
        cues.fillText(label,left+32,y,83);
      }
    }
    cues.restore();
  }
  function holdBadge(x,y,action,alpha,{progress=null,end=null,dir=1}={}){
    if(x<-49||x>W+49)return;
    const accent=color[action],width=105,mid=clamp(x,width/2+4,W-width/2-4),left=mid-width/2;
    const tail=end==null?mid:clamp(end,-20,W+20);
    markCue(Math.min(left,tail-7),y-17,Math.max(left+width,tail+7),y+17);
    cues.save();cues.globalAlpha=alpha;
    if(end!=null){
      const edge=mid+dir*(width/2-2);
      if((end-edge)*dir>1){
        const tail=Math.max(-20,Math.min(W+20,end)),lineY=y-2;
        cues.lineCap="round";
        for(const [stroke,size,offset] of [["#151616ef",12,0],[accent,7,0],["#fff6e8aa",2,-1]]){
          cues.strokeStyle=stroke;cues.lineWidth=size;cues.beginPath();
          cues.moveTo(edge,lineY+offset);cues.lineTo(tail,lineY+offset);cues.stroke();
        }
        cues.fillStyle="#171816";cues.strokeStyle=accent;cues.lineWidth=2;
        cues.beginPath();cues.arc(tail,lineY,5,0,Math.PI*2);cues.fill();cues.stroke();
      }
    }
    cues.fillStyle="#151616e8";cues.beginPath();cues.roundRect(left,y-14,width,31,8);cues.fill();
    cues.fillStyle="#282521";cues.strokeStyle=accent;cues.lineWidth=2;
    cues.beginPath();cues.roundRect(left,y-16,width,29,8);cues.fill();cues.stroke();
    cues.fillStyle=accent;cues.beginPath();cues.roundRect(left+4,y-12,31,21,5);cues.fill();
    cues.strokeStyle="#22251f";cues.lineWidth=2;cues.lineCap="round";
    cues.beginPath();cues.moveTo(left+11,y-1);cues.lineTo(left+28,y-1);
    cues.moveTo(left+11,y-5.5);cues.lineTo(left+11,y+3.5);
    cues.moveTo(left+28,y-5.5);cues.lineTo(left+28,y+3.5);cues.stroke();
    cues.font="950 17px system-ui";cues.fillStyle="#fff6e8";cues.textAlign="center";cues.textBaseline="middle";
    cues.fillText("HOLD",left+68,y-2);
    if(progress!=null){
      cues.fillStyle="#302e28";cues.fillRect(left+5,y+11,width-10,4);
      cues.fillStyle=accent;cues.fillRect(left+5,y+11,(width-10)*clamp(progress,0,1),4);
    }
    cues.restore();
  }
  function heldObstacle(note,t,verdict,activeHold,pose,route){
    const type=holdObstacle(note);
    if(!type)return;
    const {action,hold}=note,dt=note.t-t,other=routePose(route,note.t),floor=other.floor,dir=other.dir;
    const place=when=>worldX(pose,routePose(route,when).distance);
    const start=place(note.t),end=place(note.t+hold);
    const left=Math.min(start,end),right=Math.max(start,end),span=right-left;
    if(right<-150||left>W+150)return;
    const latched=activeHold?.note===note;
    const texture=name=>pics[decor.holds[name]];
    const markerY=type.kind==="pit"?floor-85:type.kind==="duct"?floor-117:floor-86;
    const opaque=latched?1:.75;
    gfx.save();
    if(type.kind==="pit"){
      const mouth=start+dir*24,landing=end-dir*22,l=Math.min(mouth,landing),r=Math.max(mouth,landing);
      const depth=gfx.createLinearGradient(0,floor,0,H);
      depth.addColorStop(0,"#172327");depth.addColorStop(1,"#111918");
      gfx.fillStyle=depth;gfx.fillRect(l,floor,Math.max(0,r-l),H-floor);
      paintAsset(texture("edge"),l-12,floor-3,27,82);
      paintAsset(texture("edge"),r-15,floor-3,27,82,true);
      paintAsset(texture("spring"),start-33,floor-19,66,21,dir<0);
      gfx.strokeStyle=color[action];gfx.globalAlpha=opaque;gfx.lineWidth=2;gfx.setLineDash([12,10]);
      const behind=latched?clamp(pose.x,l,r):mouth;
      gfx.beginPath();gfx.moveTo(behind,floor-73);gfx.lineTo(landing,floor-73);gfx.stroke();
      gfx.setLineDash([]);gfx.globalAlpha=1;
    }else if(type.kind==="duct"){
      const roof=floor-102,unit=96;
      for(let x=left+36;x<right-16;x+=144){
        gfx.fillStyle="#2e3939";gfx.fillRect(x-3,roof-23,6,25);
        gfx.fillStyle="#c99364";gfx.fillRect(x-3,roof-23,6,4);
      }
      gfx.save();gfx.beginPath();gfx.rect(left,roof-4,span,39);gfx.clip();
      for(let x=left;x<right;x+=unit-3)paintAsset(texture("duct"),x,roof,unit,36);
      gfx.restore();
      paintAsset(texture("mouth"),left-8,roof-5,24,49);
      paintAsset(texture("mouth"),right-16,roof-5,24,49,true);
      gfx.fillStyle=latched?"#a3e6e1d6":"#61a9a799";gfx.fillRect(left,roof+29,span,3);
    }else{
      const progress=latched?clamp(t-note.t,0,hold):verdict&&verdict.delta!=null?clamp(verdict.at-note.t,0,hold):0;
      const docked=verdict&&verdict.kind!=="miss"?clamp((t-note.t-hold)/.29,0,1):0;
      const cart=place(note.t+progress)+dir*(101+11*docked);
      artCartRail(left,right,floor,opaque);
      if(docked<1){
        gfx.globalAlpha=1-docked;
        paintAsset(texture("cart"),cart-63,floor-92+docked*47,126,93,dir<0);
        gfx.globalAlpha=1;
      }
      gfx.fillStyle=color[action];gfx.fillRect(end+dir*51-2,floor-24,4,27);
    }
    if(!verdict&&dt>=-.14&&!latched){
      baseRing(start,color[action],dt<=.28?.93:.38,floor);
      const tag=start+dir*38;
      cueBadge(tag,markerY,action,dt<=.38?1:.79);
      holdBadge(tag,markerY-34,action,dt<=.55?1:.90,{end,dir});
    }else if(latched){
      holdBadge(pose.x,markerY-34,action,1,{progress:(t-note.t)/hold,end,dir});
    }
    gfx.restore();
  }
  function artCartRail(left,right,floor,alpha){
    gfx.globalAlpha=alpha;gfx.strokeStyle="#b68e63";gfx.lineWidth=3;
    gfx.beginPath();gfx.moveTo(left,floor-5);gfx.lineTo(right,floor-5);gfx.stroke();
    gfx.fillStyle="#deb988";
    for(let x=left+12;x<right;x+=31)gfx.fillRect(x,floor-7,4,5);
    gfx.globalAlpha=1;
  }
  function approachingCrossing(note,t,pose,route){
    const eta=note.t-t;
    if(eta<0||eta>1.8)return;
    const label=CONNECTORS[note.connector]?.label;
    const at=routePose(route,note.t),x=worldX(pose,at.distance),y=at.floor-105;
    if(!label||x<-70||x>W+70)return;
    baseRing(x,color[note.action],eta<.35?.95:.65,at.floor);
    cueBadge(x,y,note.action,1);
    holdBadge(x,y-34,note.action,1,{end:x+at.dir*note.hold*SPEED,dir:at.dir});
  }
  function crossingProgress(note,t,session){
    const x=W/2,width=166,y=102,percent=clamp((t-note.t)/note.hold,0,1);
    const held=session.activeHold?.note===note,miss=session.feedback.get(note)?.kind==="miss";
    gfx.save();
    gfx.fillStyle="#151918e8";gfx.beginPath();gfx.roundRect(x-width/2,y,width,11,5);gfx.fill();
    gfx.fillStyle=miss?"#a85848":held?color[note.action]:"#987453";gfx.beginPath();
    gfx.roundRect(x-width/2,y,Math.max(4,width*percent),11,5);gfx.fill();
    gfx.restore();
    if(!miss){
      holdBadge(x-56,y+34,note.action,1,{progress:held?percent:null,end:x+Math.max(0,1-percent)*155});
      if(!held)cueBadge(x,y+67,note.action,1);
    }
  }
  function obstacle(note,t,verdict,pose,route,activeHold){
    if(note.connector){if(!verdict)approachingCrossing(note,t,pose,route);return;}
    const {action,variant}=note,dt=note.t-t, age=verdict?t-verdict.at:0;
    const other=routePose(route,note.t);
    if(other.section!==pose.section)return;
    if(note.hold){heldObstacle(note,t,verdict,activeHold,pose,route);return;}
    const place=when=>worldX(pose,routePose(route,when).distance);
    const x=place(note.t),dir=other.dir,floor=other.floor;
    const cx=x+dir*(action==="jump"?45:action==="slide"?27:16);
    if(cx<-160||cx>W+160||(action==="paw"&&verdict?.kind!=="miss"&&verdict&&age>.06))return;
    const img=props[action],h=action==="jump"?41:action==="slide"?53:61,w=widthFor(img,h);
    const ground=action==="slide"?floor-95:floor;
    gfx.save();
    if(verdict&&verdict.kind!=="miss")gfx.globalAlpha=action==="paw"?clamp(1-age*14,0,1):.82;
    if(variant==="gap"){
      const hole=Math.min(cx-31,x+dir*11);
      gfx.fillStyle="#101918";gfx.fillRect(hole,floor,68,39);
      gfx.fillStyle="#d6a168";gfx.fillRect(hole-4,floor,3,26);gfx.fillRect(hole+68,floor,3,26);
    }else{
      gfx.drawImage(img,cx-w/2,ground-h,w,h);
      if(variant==="double-gate")gfx.drawImage(img,cx-w/2+dir*35,ground-h*.76,w*.79,h*.76);
      if(variant==="canopy"||variant==="tunnel"){
        gfx.drawImage(img,cx-w/2+dir*w*.75,ground-h,w,h);
        gfx.fillStyle="#242d2de0";
        gfx.fillRect(Math.min(cx,cx+dir*w*.72)-9,ground-h-7,w*.85,10);
        if(variant==="tunnel")gfx.drawImage(img,cx-w/2+dir*w*1.35,ground-h,w,h);
      }
      if(variant==="stack"||variant==="barricade")gfx.drawImage(img,cx-w/2+dir*w*.63,ground-h*.72,w*.72,h*.72);
      if(variant==="barricade")gfx.drawImage(img,cx-w*.42,ground-h*1.35,w*.75,h*.75);
    }
    gfx.restore();
    if(!verdict&&dt>=-.14){
      baseRing(x,color[action],dt<=.28?.93:.38,floor);
      cueBadge(cx,ground-h-19,action,dt<=.38?1:.76);
    }
  }
  function dog(t,running,pose,held,fall,overPit,render){
    let frame=sprites.runs[1],rise=0,x=pose.x-3*pose.dir,scale=.365,desiredHeight=0;
    if(running&&t>0&&!reduced)frame=sprites.runs[Math.floor(t*13)%4];
    const obstacleHold=held&&!held.note.connector?held:null;
    const current=obstacleHold?{at:obstacleHold.note.t,action:obstacleHold.note.action}:move;
    if(current&&t-current.at>=-.16&&(obstacleHold||t-current.at<timeOf(current.action))){
      const age=Math.max(0,t-current.at),u=clamp(age/timeOf(current.action),0,1);
      const drive=obstacleHold?Math.min(clamp(age/.14,0,1),clamp((obstacleHold.end-t)/.11,0,1)):Math.sin(u*Math.PI);
      if(current.action==="jump"){frame=sprites.jump;rise=drive*91;x+=pose.dir*17*drive;}
      else if(current.action==="slide"){frame=sprites.slide;scale=.30;x+=pose.dir*21;}
      else if(current.action==="paw"){
        if(obstacleHold){frame=sprites.push[Math.floor(t*12)%sprites.push.length];desiredHeight=111;x+=pose.dir*7;}
        else{frame=sprites.paw;scale=.335;x+=pose.dir*22*drive;}
      }
      else {frame=sprites.miss;x-=pose.dir*16*drive;}
    }
    let face=pose.dir,hang=false;
    if(pose.transfer){
      const {point,before,u}=pose.transfer,type=point.connector;
      if(type==="ladder"&&u>.15&&u<.91){
        frame=u>.73?sprites.climb[3]:sprites.climb[Math.min(2,Math.floor((u-.15)*11)%3)];
        face=before.dir;
        const contact=clamp(Math.min((u-.15)*16,(.91-u)*16),0,1);
        x=pose.x-face*20*contact;
        rise=1+contact*3;desiredHeight=133;
      }
      if(type==="zipline"){
        frame=sprites.hang[Math.floor(t*4)%sprites.hang.length];
        x=pose.x-pose.dir*4;hang=true;desiredHeight=137;
      }
    }
    if(fall!=null){frame=sprites.miss;rise=14*Math.sin(Math.min(1,fall/.18)*Math.PI)-fall*fall*410;}
    if(fall==null&&!overPit&&(!pose.transfer||pose.transfer.point.connector==="stairs")){
      gfx.fillStyle="#1718166e";gfx.beginPath();gfx.ellipse(x,pose.floor-1,39,9,0,0,Math.PI*2);gfx.fill();
    }
    const sprite=pics[frame];
    scale=desiredHeight?desiredHeight/sprite.naturalHeight:scale*372/pics[sprites.runs[1]].naturalHeight;
    const w=sprite.naturalWidth*scale,h=sprite.naturalHeight*scale;
    render.save();
    render.translate(x,hang?pose.floor-99:pose.floor-h-rise);
    render.scale(face,1);
    if(fall!=null)render.rotate(Math.min(.45,fall*.72));
    render.drawImage(sprite,-w*.49,0,w,h);
    render.restore();
  }
  function effect(t){
    for(let i=sparks.length-1;i>=0;i--){
      const p=sparks[i],dt=t-p.at;
      if(dt>.42){sparks.splice(i,1);continue;}
      if(dt<0)continue;
      gfx.globalAlpha=1-dt/.42;gfx.fillStyle=p.color;
      gfx.fillRect(p.x+p.vx*dt,p.y+p.vy*dt+180*dt*dt,p.size,p.size);gfx.globalAlpha=1;
    }
  }
  function title(text,x,y,{size=28,fill="#fff3db"}={}){
    gfx.save();gfx.fillStyle=fill;gfx.font=`900 ${size}px system-ui`;
    gfx.textAlign="center";gfx.textBaseline="middle";gfx.lineWidth=5;gfx.strokeStyle="#181812ba";
    gfx.strokeText(text,x,y);gfx.fillText(text,x,y);gfx.restore();
  }
  function draw(t,session,{idle=false,paused=false,fall=null}={}){
    lastFrame=[t,session,{idle,paused,fall}];
    clearCues();
    const route=session?.chart.route??straight,pose=routePose(route,t);
    const vicinity=session?.notes.slice(Math.max(0,session.cursor-3),session.cursor+2)??[];
    const overPit=vicinity.some(note=>holdObstacle(note)?.kind==="pit"&&t>note.t+.06&&t<note.t+note.hold-.06);
    paintBackground(pose);paintCourse(pose);
    if(!pose.transfer&&fall==null&&!overPit)baseRing(pose.x,"#fff3c9",t<0?.3:.61,pose.floor);
    if(session&&(!pose.transfer||pose.transfer.u>.65)){
      const start=Math.max(0,session.cursor-10);
      for(let i=start;i<session.notes.length;i++){
        const note=session.notes[i];
        if(note.t-t>(W-X+220)/SPEED)break;
        obstacle(note,t,session.feedback.get(note),pose,route,session.activeHold);
      }
    }else if(idle){
      for(const [i,action] of actions.entries())obstacle({t:.34+i*.52,action},0,null,pose,route,null);
    }
    dog(t,!idle&&!paused,pose,session?.activeHold,fall,overPit,previewCompanionContext((idle||paused)&&fall==null));
    if(pose.transfer&&fall==null){
      const {point}=pose.transfer,connector=CONNECTORS[point.connector??"stairs"];
      title(connector.label.toUpperCase(),W/2,83,{size:28});
      const cue=vicinity.find(note=>note.transition===point.t);
      if(cue)crossingProgress(cue,t,session);
    }
    effect(t);
    if(t<0&&!idle)title(String(Math.ceil(-t)),W/2,H*.40,{size:96});
    if(message&&t>=message.at&&t-message.at<.62){
      const delta=t-message.at;
      title(message.kind.toUpperCase(),pose.x+6,pose.floor-162-delta*27,{size:27,fill:message.kind==="miss"?"#ffc4b2":"#fff0bd"});
    }
  }
  let destroy=()=>{};
  if(cues!==gfx){
    const changed=()=>{
      cueDirty=true;
      if(lastFrame&&!resizeFrame)resizeFrame=requestAnimationFrame(()=>{
        resizeFrame=0;
        if(cueDirty&&lastFrame)draw(...lastFrame);
      });
    };
    const watch=typeof ResizeObserver==="function"?new ResizeObserver(changed):null;
    watch?.observe(cueCanvas);
    window.addEventListener("resize",changed);
    destroy=()=>{watch?.disconnect();window.removeEventListener("resize",changed);cancelAnimationFrame(resizeFrame);};
  }
  return {
    draw,destroy,
    setArt(art){({decor,sprites,pics,props}=art);},
    reset(){move=null;message=null;sparks.length=0;},
    move(action,at){move={action,at};},
    feedback(note,kind,at,route){
      message={kind,at};
      const atPose=routePose(route,at);
      if(kind==="miss"){move={action:"miss",at};return;}
      if(reduced)return;
      for(let i=0;i<10;i++){
        const theta=i*Math.PI/5+.12;
        sparks.push({x:atPose.x+35*atPose.dir,y:atPose.floor-36,at,color:color[note.action],vx:Math.cos(theta)*(55+i*9),
          vy:Math.sin(theta)*(55+i*7)-90,size:3+i%3});
      }
    }
  };
}
