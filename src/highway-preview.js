import {highwayPalette, HIGHWAY_SKINS} from './highway-skin.js';
import {spriteSize} from './skins.js';

const WIDTH=320,HEIGHT=144,LANE=WIDTH/4,HIT=HEIGHT*.82;
const DEFAULT_COLORS=['#77ddf7','#a59bff','#a59bff','#77ddf7'];

export function paintHighwayPreview(canvas,id,skin){
 const doc=canvas.ownerDocument;
 const d=Math.min(2,Math.max(1,doc.defaultView.devicePixelRatio||1));
 canvas.width=Math.round(WIDTH*d);canvas.height=Math.round(HEIGHT*d);
 const ctx=canvas.getContext('2d');if(!ctx)return;
 ctx.setTransform(canvas.width/WIDTH,0,0,canvas.height/HEIGHT,0,0);
 const colors=skin?.colors??DEFAULT_COLORS,p=highwayPalette(id,{skinned:Boolean(skin&&!skin.native)});
 ctx.fillStyle='#101317';ctx.fillRect(0,0,WIDTH,HEIGHT);
 {
  for(let i=0;i<4;i++){
   ctx.fillStyle=p.surface[i%2];ctx.globalAlpha=p.opacity[i%2];ctx.fillRect(i*LANE,0,LANE,HEIGHT);
   ctx.fillStyle=i===0&&p.edgeAlpha?p.edge:p.rail??colors[i];ctx.globalAlpha=i===0&&p.edgeAlpha?p.edgeAlpha:p.railAlpha;
   ctx.fillRect(i*LANE,0,1.5,HEIGHT);
  }
  ctx.globalAlpha=1;
  if(p.edgeAlpha){ctx.fillStyle=p.edge;ctx.fillRect(WIDTH-1.5,0,1.5,HEIGHT);}
 }
 ctx.fillStyle=p.hit;ctx.globalAlpha=.78;ctx.fillRect(0,HIT,WIDTH,1);ctx.globalAlpha=1;
 if(skin){
  const [baseW,baseH]=skin.native?[44,15]:spriteSize(skin,LANE);
  const factor=Math.min(1,48/baseW,32/baseH);
  const nw=baseW*factor,nh=baseH*factor;
  function draw(role,i,x,y){
   const sprite=skin.sprites?.[skin[role]?.[i]];
   if(sprite){ctx.drawImage(sprite,x-nw/2,y-nh/2,nw,nh);return;}
   if(!skin.native)return;
   ctx.strokeStyle=ctx.fillStyle=colors[i];
   if(role==='idle')ctx.strokeRect(x-nw/2,y-6,nw,12);
   else ctx.fillRect(x-nw/2,y-5,nw,10);
  }
  for(let i=0;i<4;i++){
   const x=(i+.5)*LANE;
   draw('idle',i,x,HIT);
   draw('tap',i,x,[47,71,35,62][i]);
  }
 }
 canvas.dataset.previewHighway=id;
 canvas.dataset.previewNoteSkin=skin?.id??'';
 canvas.setAttribute('aria-label',skin?`${HIGHWAY_SKINS[id].label} highway preview with ${skin.name} notes and receptors`:'Highway preview, loading note skin');
}
