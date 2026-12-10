import {createPanelPointer} from './panel-pointer.mjs?v=2';
const width=960,height=700;
export function createSessionMenu(T,stage){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
 const mesh=new T.Mesh(new T.PlaneGeometry(1.38,1.00),new T.MeshBasicMaterial({map:texture}));
 mesh.position.set(0,-.05,-1.62);mesh.visible=false;stage.add(mesh);
 let buttons=[],last='';
 function draw(title,subtitle,rows){
  const state=JSON.stringify([title,subtitle,rows,[...hovered]]);
  if(state===last)return;
  last=state;buttons=[];
  ctx.fillStyle='#132426';ctx.fillRect(0,0,width,height);
  ctx.strokeStyle='#8cc1a3';ctx.lineWidth=5;ctx.strokeRect(4,4,952,692);
  ctx.fillStyle='#e2f1e7';ctx.font='700 36px system-ui';ctx.fillText('WUFFBEAT / WUFFSABERVR',48,62);
  ctx.font='700 34px system-ui';ctx.fillText(title,48,109);
  ctx.fillStyle='#b8cdc2';ctx.font='23px system-ui';ctx.fillText(subtitle,48,151,864);
  const pitch=rows.length>7?60:71;
  for(const [i,row] of rows.entries()){
   const x=48,y=177+i*pitch,w=864,h=pitch-15;
   const focused=hovered.has(i);
   ctx.fillStyle=focused?'#c6ead5':row.primary?'#6da187':'#36584d';ctx.fillRect(x,y,w,h);
   ctx.fillStyle=focused?'#172d25':'#fff9ed';ctx.font='700 24px system-ui';
   ctx.fillText(row.label,x+20,y+h/2+8,w-40);
   buttons.push({x,y,w,h,action:row.action});
  }
  texture.needsUpdate=true;
 }
 const {select,update,clear,hovered}=createPanelPointer(T,stage,mesh,width,height,()=>buttons);
 function hide(){mesh.visible=false;clear();}
 return {mesh,draw,select,update,hide};
}
