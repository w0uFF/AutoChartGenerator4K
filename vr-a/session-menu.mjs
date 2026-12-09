export function createSessionMenu(T,stage){
 const canvas=document.createElement('canvas');canvas.width=960;canvas.height=700;
 const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
 const mesh=new T.Mesh(new T.PlaneGeometry(1.38,1.00),new T.MeshBasicMaterial({map:texture}));
 mesh.position.set(0,-.05,-1.62);mesh.visible=false;stage.add(mesh);
 const ray=new T.Raycaster(),v=new T.Vector3(),f=new T.Vector3(),q=new T.Quaternion();
 let buttons=[],last='';
 function draw(title,subtitle,rows){
  const state=JSON.stringify([title,subtitle,rows]);
  if(state===last)return;
  last=state;buttons=[];
  ctx.fillStyle='#132426';ctx.fillRect(0,0,960,700);
  ctx.strokeStyle='#8cc1a3';ctx.lineWidth=5;ctx.strokeRect(4,4,952,692);
  ctx.fillStyle='#e2f1e7';ctx.font='700 36px system-ui';ctx.fillText('WUFFBEAT / KIBBLE RUN',48,62);
  ctx.font='700 34px system-ui';ctx.fillText(title,48,109);
  ctx.fillStyle='#b8cdc2';ctx.font='23px system-ui';ctx.fillText(subtitle,48,151,864);
  for(const [i,row] of rows.entries()){
   const x=48,y=177+i*71,w=864,h=56;
   ctx.fillStyle=row.primary?'#6da187':'#36584d';ctx.fillRect(x,y,w,h);
   ctx.fillStyle='#fff9ed';ctx.font='700 24px system-ui';
   ctx.fillText(row.label,x+20,y+36,w-40);
   buttons.push({x,y,w,h,action:row.action});
  }
  texture.needsUpdate=true;
 }
 function select(frame,input,space){
  if(!mesh.visible||!frame||!input?.targetRaySpace||!space)return null;
  const pose=frame.getPose(input.targetRaySpace,space);
  if(!pose)return null;
  const {position:p,orientation:r}=pose.transform;v.set(p.x,p.y,p.z);q.set(r.x,r.y,r.z,r.w);
  ray.set(v,f.set(0,0,-1).applyQuaternion(q));mesh.updateWorldMatrix(true,false);
  const hit=ray.intersectObject(mesh,false)[0];if(!hit?.uv)return null;
  const x=hit.uv.x*960,y=(1-hit.uv.y)*700;
  return buttons.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.action??null;
 }
 return {mesh,draw,select};
}
