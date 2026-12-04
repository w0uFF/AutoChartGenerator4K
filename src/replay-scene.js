const visible=style=>style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)!==0;
const transparent=value=>!value||value==='transparent'||value==='rgba(0, 0, 0, 0)';
const urlFrom=value=>/url\((?:"([^"]*)"|'([^']*)'|([^)]*))\)/.exec(value??'')?.slice(1).find(Boolean);
const number=(value,fallback=0)=>Number.parseFloat(value)||fallback;
const rect=(x,y,w,h)=>({x,y,width:w,height:h});
export const hallwayHud=value=>Object.fromEntries(Object.entries(value??{}).filter(([id])=>id==='combo'||id==='judgment'));

export function containReplayScene(sourceWidth,sourceHeight,width,height){
 const scale=Math.min(width/sourceWidth,height/sourceHeight);
 return {scale,x:(width-sourceWidth*scale)/2,y:(height-sourceHeight*scale)/2};
}

function containArt(ctx,image,box,fit='contain',x=.5,y=.5){
 const iw=image?.naturalWidth??image?.width,ih=image?.naturalHeight??image?.height;
 if(!iw||!ih||!box.width||!box.height)return;
 const scale=Math[fit==='cover'?'max':'min'](box.width/iw,box.height/ih);
 const width=iw*scale,height=ih*scale;
 ctx.drawImage(image,box.x+(box.width-width)*x,box.y+(box.height-height)*y,width,height);
}

function boxBackground(ctx,style,box){
 if(!box.width||!box.height)return;
 const border=number(style.borderTopWidth),leftBorder=number(style.borderLeftWidth);
 const gradient=style.backgroundImage?.startsWith('linear-gradient(')?[...style.backgroundImage.matchAll(/rgba?\([^)]*\)|transparent/g)].map(m=>m[0]):[];
 if(!border&&!leftBorder&&transparent(style.backgroundColor)&&gradient.length<2)return;
 const radius=number(style.borderTopLeftRadius);
 ctx.save();
 ctx.beginPath();
 if(radius&&typeof ctx.roundRect==='function')ctx.roundRect(box.x,box.y,box.width,box.height,Math.min(radius,box.height/2,box.width/2));
 else ctx.rect(box.x,box.y,box.width,box.height);
 if(!transparent(style.backgroundColor)){ctx.fillStyle=style.backgroundColor;ctx.fill();}
 if(gradient.length>1){
  const angle=(Number.parseFloat(style.backgroundImage.match(/^linear-gradient\(([\d.]+)deg/)?.[1]??'180'))*Math.PI/180;
  const dx=Math.sin(angle),dy=-Math.cos(angle),length=(Math.abs(dx*box.width)+Math.abs(dy*box.height))/2;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const stops=ctx.createLinearGradient(x-dx*length,y-dy*length,x+dx*length,y+dy*length);
  gradient.forEach((value,i)=>stops.addColorStop(i/(gradient.length-1),value));ctx.fillStyle=stops;ctx.fill();
 }
 if(border&&!transparent(style.borderTopColor)){ctx.lineWidth=border;ctx.strokeStyle=style.borderTopColor;ctx.stroke();}
 if(!border&&leftBorder&&!transparent(style.borderLeftColor)){ctx.fillStyle=style.borderLeftColor;ctx.fillRect(box.x,box.y,leftBorder,box.height);}
 ctx.restore();
}

function paintText(ctx,node,style,owner){
 if(transparent(style.color)||!node.textContent.trim()||number(style.fontSize)===0)return;
 const range=owner.createRange();
 range.selectNodeContents(node);
 const bounds=range.getBoundingClientRect();
 const value=node.textContent.trim();
 if(!bounds.width||!bounds.height)return;
 ctx.font=[style.fontStyle,style.fontWeight,style.fontSize,style.fontFamily].join(' ');
 if('letterSpacing' in ctx)ctx.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
 ctx.fillStyle=style.color;
 ctx.textAlign='left';ctx.textBaseline='middle';
 const lines=Array.from(range.getClientRects()).filter(box=>box.width&&box.height);
 if(lines.length<=1){ctx.fillText(value,bounds.x,bounds.y+bounds.height/2,bounds.width+1);return;}
 let start=0,previous=null;
 for(let i=0;i<node.length;i++){
  range.setStart(node,i);range.setEnd(node,i+1);
  const position=range.getBoundingClientRect();
  if(previous&&Math.abs(position.y-previous.y)>1){
   ctx.fillText(node.substringData(start,i-start).trim(),previous.x,previous.y+previous.height/2);
   start=i;previous=position;
  }
  previous??=position;
 }
 if(previous)ctx.fillText(node.substringData(start,node.length-start).trim(),previous.x,previous.y+previous.height/2);
}

// The recorder owns audio and muxing; this scene paints only the visible game content,
// excluding capture chrome, using the same DOM geometry as live/replay gameplay.
export async function makeReplayScene(root,{sprites=[],stageSource,update}={}){
 const doc=root.ownerDocument,view=doc.defaultView,images=new Map(sprites);
 async function load(url){
  if(!url||images.has(url))return;
  const image=new view.Image();
  images.set(url,image);
  image.src=url;
  await Promise.race([image.decode().catch(()=>{}),new Promise(resolve=>view.setTimeout(resolve,2500))]);
 }
 const rules=view.getComputedStyle(root,'::before');
 await load(urlFrom(rules.backgroundImage));
 await Promise.all([...root.querySelectorAll('.opponent-stat-label')].map(element=>load(urlFrom(view.getComputedStyle(element).backgroundImage))));

 function background(ctx,width,height){
  const body=view.getComputedStyle(root),style=view.getComputedStyle(root,'::before');
  ctx.fillStyle=body.backgroundColor;ctx.fillRect(0,0,width,height);
  if(!visible(style))return;
  const url=urlFrom(style.backgroundImage),image=images.get(url);
  const direction=root.dataset.direction,turn=direction==='left'||direction==='right';
  const sw=turn?height:width,sh=turn?width:height;
  const zoom=number(style.scale,1);
  const [offsetX,offsetY]=style.translate.split(' ').map((value,index)=>number(value)*(value.endsWith('%')?(index===0?sw:sh)/100:1));
  ctx.save();
  ctx.globalAlpha=number(style.opacity,1);
  ctx.translate(width/2+(offsetX||0),height/2+(offsetY||0));
  if(turn)ctx.rotate(direction==='right'?-Math.PI/2:Math.PI/2);
  ctx.scale(zoom,zoom);
  if(image?.naturalWidth){
   const imageSize=style.backgroundSize.split(',').at(-1).trim();
   if(imageSize.startsWith('185%')){
    const w=sw*1.85,h=w*image.naturalHeight/image.naturalWidth;
    ctx.drawImage(image,-w/2,-sh/2+(sh-h)*.09,w,h);
   }else containArt(ctx,image,rect(-sw/2,-sh/2,sw,sh),'cover');
  }
  const shade=ctx.createLinearGradient(0,-sh/2,0,sh/2);
  shade.addColorStop(0,'#0a121529');shade.addColorStop(.42,'transparent');shade.addColorStop(1,'#06090c73');
  ctx.fillStyle=shade;ctx.fillRect(-sw/2,-sh/2,sw,sh);
  ctx.restore();
 }
 function paint(ctx,element){
  const style=view.getComputedStyle(element);
  if(!visible(style))return;
  const box=element.getBoundingClientRect();
  ctx.save();ctx.globalAlpha*=number(style.opacity,1);
  boxBackground(ctx,style,box);
  const source=element.tagName==='CANVAS'?(element.closest('#renderHost')?(stageSource??element):element):null;
  if(source?.width&&source?.height&&box.width&&box.height){
   ctx.drawImage(source,box.x,box.y,box.width,box.height);
   ctx.restore();return;
  }
  const image=images.get(urlFrom(style.backgroundImage));
  if(image)containArt(ctx,image,box);
  const before=element.id==='score'||element.id==='combo'?view.getComputedStyle(element,'::before'):null;
  const sprite=images.get(urlFrom(before?.backgroundImage));
  if(sprite&&visible(before)){
   const w=number(before.width),h=number(before.height);
   containArt(ctx,sprite,rect(box.x+(style.textAlign==='center'?(box.width-w)/2:0),box.y,w,h));
  }
  for(const node of element.childNodes){
   if(node.nodeType===3)paintText(ctx,node,style,doc);
   else if(node.nodeType===1&&!node.matches('button,[data-replay-action],.game-bottom'))paint(ctx,node);
  }
  ctx.restore();
 }
 return (ctx,width,height,state)=>{
  update?.(state);
  const sourceWidth=view.innerWidth,sourceHeight=view.innerHeight;
  const {scale,x,y}=containReplayScene(sourceWidth,sourceHeight,width,height);
  ctx.fillStyle='#160f11';ctx.fillRect(0,0,width,height);
  ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
  ctx.beginPath();ctx.rect(0,0,sourceWidth,sourceHeight);ctx.clip();
  background(ctx,sourceWidth,sourceHeight);
  for(const selector of ['.game-layout','.game-top',':scope > .input-overlay','.custom-hud-layer']){
   const element=root.querySelector(selector);if(element)paint(ctx,element);
  }
  ctx.restore();
 };
}
