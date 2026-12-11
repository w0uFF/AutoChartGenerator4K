import {CONNECTORS,connectorRadius} from "./chart.mjs?v=connectors3";

import {THEMES,COMPANIONS} from "./packs.mjs?v=connector-art";

const straight=[{t:0,dir:1,level:0}];
const W=960,H=540,X=220,FLOOR=421,SPEED=405;
const symbol={jump:"↑",slide:"↓",paw:"✦"};
const color={jump:"#ffd387",slide:"#a3e6e1",paw:"#ffac91"};
const timeOf = action => action==="jump"?.50:action==="slide"?.38:action==="paw"?.28:.28;
const actions=["jump","slide","paw"];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function image(name){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve([name,img]);
    img.onerror=()=>reject(Error("The Night Training Yard artwork could not load."));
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

export async function makeYard(canvas,{theme="night-yard",companion="brahtan"}={}){
  const gfx=canvas.getContext("2d",{alpha:false});
  if(!gfx)throw Error("This browser could not open the playfield.");
  const decor=THEMES[theme],sprites=COMPANIONS[companion];
  if(!decor||!sprites)throw Error("This world or companion is not available in the preview.");
  const assetNames=[...[decor.background,decor.ground,decor.jump,decor.slide,decor.paw],...Object.values(decor.connectors),...sprites.runs,...sprites.climb,...sprites.hang,sprites.jump,sprites.slide,sprites.paw,sprites.miss];
  const pics=Object.fromEntries(await Promise.all(assetNames.map(image)));
  const props={jump:pics[decor.jump],slide:pics[decor.slide],paw:pics[decor.paw]};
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
      const texture=pics[kit[kind]];
      gfx.save();gfx.translate(x+(mirror?w:0),y);
      if(mirror)gfx.scale(-1,1);
      gfx.drawImage(texture,0,0,w,h);
      gfx.restore();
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
      const top=Math.min(a,b),low=Math.max(a,b);
      const lx=Math.min(x,start),rx=Math.max(x,start);
      art("landing",lx-9,a-6,rx-lx+18,18,dir<0);
      art("landing",lx-9,b-6,rx-lx+18,18,dir<0);
      art("ladder",x-19,top-23,38,low-top+28);
    }else{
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
  function cueBadge(x,y,action,alpha){
    gfx.save();gfx.globalAlpha=alpha;
    gfx.fillStyle="#141b1be8";gfx.strokeStyle=color[action];gfx.lineWidth=1.5;
    gfx.beginPath();gfx.roundRect(x-13,y-12,26,24,7);gfx.fill();gfx.stroke();
    gfx.font="900 19px system-ui";gfx.fillStyle=color[action];gfx.textAlign="center";gfx.textBaseline="middle";
    gfx.fillText(symbol[action],x,y);gfx.restore();
  }
  function obstacle(note,t,verdict,pose,route,activeHold){
    const {action,variant}=note,dt=note.t-t, age=verdict?t-verdict.at:0;
    const other=routePose(route,note.t);
    if(other.section!==pose.section)return;
    const place=when=>worldX(pose,routePose(route,when).distance);
    const x=place(note.t),dir=other.dir,floor=other.floor;
    const xEndUnclamped=note.hold?place(note.t+note.hold):x;
    const xEnd=clamp(xEndUnclamped,-250,W+250);
    const cx=x+dir*(action==="jump"?45:action==="slide"?27:16);
    if((cx<-160&&xEnd<-160||cx>W+160&&xEnd>W+160)||
      (!note.hold&&action==="paw"&&verdict?.kind!=="miss"&&verdict&&age>.06))return;
    const img=props[action],h=action==="jump"?41:action==="slide"?53:61,w=widthFor(img,h);
    const ground=action==="slide"?floor-95:floor;
    if(note.hold&&!verdict){
      const latched=activeHold?.note===note;
      const tailStart=latched?pose.x:x;
      const from=Math.min(tailStart,xEnd),span=Math.abs(tailStart-xEnd);
      const y=action==="jump"?floor-62:action==="slide"?floor-96:floor-18;
      gfx.fillStyle=latched?color[action]:"#242d2de6";
      gfx.strokeStyle=color[action];gfx.lineWidth=2;
      gfx.beginPath();gfx.roundRect(from,y,Math.max(6,span),12,5);gfx.fill();gfx.stroke();
      for(let mark=from+9;mark<from+span-7;mark+=28){
        gfx.fillStyle=latched?"#201a16a8":color[action];gfx.fillRect(mark,y+4,10,4);
      }
      gfx.fillStyle=color[action];gfx.fillRect(xEnd-2,y-5,4,22);
      if(!latched&&dt>-.15)title("HOLD",cx,ground-h-40,{size:17,fill:color[action]});
    }
    gfx.save();
    if(verdict&&verdict.kind!=="miss")gfx.globalAlpha=action==="paw"?clamp(1-age*14,0,1):.82;
    if(variant==="gap"&&!note.hold){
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
  function dog(t,running,pose,held,fall){
    let frame=sprites.runs[1],rise=0,x=pose.x-3*pose.dir,scale=.365;
    if(running&&t>0&&!reduced)frame=sprites.runs[Math.floor(t*13)%4];
    const current=held?{at:held.note.t,action:held.note.action}:move;
    if(current&&t-current.at>=-.16&&(held||t-current.at<timeOf(current.action))){
      const age=Math.max(0,t-current.at),u=clamp(age/timeOf(current.action),0,1);
      const drive=held?Math.min(clamp(age/.14,0,1),clamp((held.end-t)/.11,0,1)):Math.sin(u*Math.PI);
      if(current.action==="jump"){frame=sprites.jump;rise=drive*91;x+=pose.dir*17*drive;}
      else if(current.action==="slide"){frame=sprites.slide;scale=.30;x+=pose.dir*21;}
      else if(current.action==="paw"){frame=sprites.paw;scale=.335;x+=pose.dir*22*drive;}
      else {frame=sprites.miss;x-=pose.dir*16*drive;}
    }
    let face=pose.dir,hang=false,desiredHeight=0;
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
    gfx.save();
    if(fall==null&&(!pose.transfer||pose.transfer.point.connector==="stairs")){
      gfx.fillStyle="#1718166e";gfx.beginPath();gfx.ellipse(x,pose.floor-1,39,9,0,0,Math.PI*2);gfx.fill();
    }
    const sprite=pics[frame];
    if(desiredHeight)scale=desiredHeight/sprite.naturalHeight;
    const w=sprite.naturalWidth*scale,h=sprite.naturalHeight*scale;
    gfx.translate(x,hang?pose.floor-99:pose.floor-h-rise);
    gfx.scale(face,1);
    if(fall!=null)gfx.rotate(Math.min(.45,fall*.72));
    gfx.drawImage(sprite,-w*.49,0,w,h);
    gfx.restore();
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
    const route=session?.chart.route??straight,pose=routePose(route,t);
    paintBackground(pose);paintCourse(pose);
    if(!pose.transfer&&fall==null)baseRing(pose.x,"#fff3c9",t<0?.3:.61,pose.floor);
    if(session&&(!pose.transfer||pose.transfer.u>.65)&&fall==null){
      const start=Math.max(0,session.cursor-10);
      for(let i=start;i<session.notes.length;i++){
        const note=session.notes[i];
        if(note.t-t>(W-X+220)/SPEED)break;
        obstacle(note,t,session.feedback.get(note),pose,route,session.activeHold);
      }
    }else if(idle){
      for(const [i,action] of actions.entries())obstacle({t:.34+i*.52,action},0,null,pose,route,null);
    }
    dog(t,!idle&&!paused,pose,session?.activeHold,fall);
    if(pose.transfer&&fall==null){
      const {point}=pose.transfer,connector=CONNECTORS[point.connector??"stairs"];
      title(connector.label.toUpperCase(),W/2,83,{size:28});
    }
    effect(t);
    if(t<0&&!idle)title(String(Math.ceil(-t)),W/2,H*.40,{size:96});
    if(message&&t>=message.at&&t-message.at<.62){
      const delta=t-message.at;
      title(message.kind.toUpperCase(),pose.x+6,pose.floor-162-delta*27,{size:27,fill:message.kind==="miss"?"#ffc4b2":"#fff0bd"});
    }
  }
  return {
    draw,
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
