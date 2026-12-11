const artNames=["night-yard","ground","jump","slide","paw","brahtan-run-0","brahtan-run-1","brahtan-run-2","brahtan-run-3","brahtan-jump-dog","brahtan-slide-dog","brahtan-paw-dog","brahtan-stumble"];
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
export async function makeYard(canvas){
  const gfx=canvas.getContext("2d",{alpha:false});
  if(!gfx)throw Error("This browser could not open the playfield.");
  const pics=Object.fromEntries(await Promise.all(artNames.map(image)));
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const glaze=gfx.createLinearGradient(0,0,0,FLOOR);
  glaze.addColorStop(0,"#10202814");glaze.addColorStop(.65,"#111f2830");glaze.addColorStop(1,"#122022a8");
  const soil=gfx.createLinearGradient(0,FLOOR,0,H);
  soil.addColorStop(0,"#42312a");soil.addColorStop(1,"#161a18");
  const sparks=[];
  let move=null,message=null;
  function paintBackground(t){
    const sky=pics["night-yard"],h=H,w=widthFor(sky,h);
    const shift=reduced?10:Math.max(0,t)*32;
    const flap=Math.floor(shift/w),left=-(shift%w);
    for(let i=0;i<2;i++){
      const x=left+i*w;
      gfx.save();
      if((flap+i)%2){gfx.translate(x+w,0);gfx.scale(-1,1);gfx.drawImage(sky,0,0,w,h);}
      else gfx.drawImage(sky,x,0,w+.3,h);
      gfx.restore();
    }
    gfx.fillStyle=glaze;gfx.fillRect(0,0,W,FLOOR);
    gfx.fillStyle=soil;gfx.fillRect(0,FLOOR,W,H-FLOOR);
    const tile=pics.ground,wTile=265,hTile=wTile*tile.naturalHeight/tile.naturalWidth;
    const start=-((Math.max(0,t)*SPEED)%wTile);
    for(let x=start;x<W;x+=wTile)gfx.drawImage(tile,x,FLOOR,wTile+.35,hTile);
    gfx.fillStyle="#a66c3469";gfx.fillRect(0,FLOOR+hTile+22,W,1);
    gfx.fillStyle="#6a48345f";gfx.fillRect(0,FLOOR+hTile+24,W,4);
  }
  function baseRing(x,stroke,alpha=.72){
    gfx.save();gfx.globalAlpha=alpha;gfx.strokeStyle=stroke;gfx.lineWidth=2;
    gfx.beginPath();gfx.ellipse(x,FLOOR+1,19,5,0,0,Math.PI*2);gfx.stroke();gfx.restore();
  }
  function cueBadge(x,y,action,alpha){
    gfx.save();gfx.globalAlpha=alpha;
    gfx.fillStyle="#141b1be8";gfx.strokeStyle=color[action];gfx.lineWidth=1.5;
    gfx.beginPath();gfx.roundRect(x-13,y-12,26,24,7);gfx.fill();gfx.stroke();
    gfx.font="900 19px system-ui";gfx.fillStyle=color[action];gfx.textAlign="center";gfx.textBaseline="middle";
    gfx.fillText(symbol[action],x,y);gfx.restore();
  }
  function obstacle(note,t,verdict){
    const {action}=note,dt=note.t-t, age=verdict?t-verdict.at:0;
    const x=X+SPEED*dt, startOffset=action==="jump"?45:action==="slide"?27:16;
    const cx=x+startOffset;
    if(cx<-140||cx>W+140||(action==="paw"&&verdict?.kind!=="miss"&&verdict&&age>.06))return;
    const img=pics[action],h=action==="jump"?41:action==="slide"?53:61,w=widthFor(img,h);
    const ground=action==="slide"?FLOOR-95:FLOOR;
    gfx.save();
    if(verdict&&verdict.kind!=="miss")gfx.globalAlpha=action==="paw"?clamp(1-age*14,0,1):.82;
    gfx.drawImage(img,cx-w/2,ground-h,w,h);
    gfx.restore();
    if(!verdict&&dt>=-.14){
      baseRing(x,color[action],dt<=.28?.93:.38);
      cueBadge(cx,ground-h-19,action,dt<=.38?1:.76);
    }
  }
  function dog(t,running){
    let frame="brahtan-run-1",rise=0,x=X-3,scale=.365;
    if(running&&t>0&&!reduced)frame="brahtan-run-"+(Math.floor(t*13)%4);
    if(move&&t-move.at>=0&&t-move.at<timeOf(move.action)){
      const age=t-move.at,u=age/timeOf(move.action);
      if(move.action==="jump"){frame="brahtan-jump-dog";rise=Math.sin(u*Math.PI)*91;x+=17*Math.sin(u*Math.PI);}
      else if(move.action==="slide"){frame="brahtan-slide-dog";scale=.30;x+=21;}
      else if(move.action==="paw"){frame="brahtan-paw-dog";scale=.335;x+=22*Math.sin(u*Math.PI);}
      else {frame="brahtan-stumble";x-=16*Math.sin(u*Math.PI);}
    }
    gfx.save();
    gfx.fillStyle="#1718166e";gfx.beginPath();gfx.ellipse(x,FLOOR-1,39,9,0,0,Math.PI*2);gfx.fill();
    const sprite=pics[frame],w=sprite.naturalWidth*scale,h=sprite.naturalHeight*scale;
    gfx.drawImage(sprite,x-w*.49,FLOOR-h-rise,w,h);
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
  function draw(t,session,{idle=false,paused=false}={}){
    paintBackground(t);
    baseRing(X,"#fff3c9",t<0?.3:.61);
    if(session){
      const start=Math.max(0,session.cursor-10);
      for(let i=start;i<session.notes.length;i++){
        const note=session.notes[i];
        if(note.t-t>(W-X+140)/SPEED)break;
        obstacle(note,t,session.feedback.get(note));
      }
    }else if(idle){
      for(const [i,action] of actions.entries())obstacle({t:.34+i*.52,action},0);
    }
    dog(t,!idle&&!paused);
    effect(t);
    if(t<0&&!idle)title(String(Math.ceil(-t)),W/2,H*.40,{size:96});
    if(message&&t>=message.at&&t-message.at<.62){
      const delta=t-message.at;
      title(message.kind.toUpperCase(),X+6,FLOOR-162-delta*27,{size:27,fill:message.kind==="miss"?"#ffc4b2":"#fff0bd"});
    }
  }
  return {
    draw,
    reset(){move=null;message=null;sparks.length=0;},
    move(action,at){move={action,at};},
    feedback(note,kind,at){
      message={kind,at};
      if(kind==="miss"){move={action:"miss",at};return;}
      if(reduced)return;
      for(let i=0;i<10;i++){
        const theta=i*Math.PI/5+.12;
        sparks.push({x:X+35,y:FLOOR-36,at,color:color[note.action],vx:Math.cos(theta)*(55+i*9),
          vy:Math.sin(theta)*(55+i*7)-90,size:3+i%3});
      }
    }
  };
}
