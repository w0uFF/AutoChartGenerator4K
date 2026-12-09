const width=960,height=700;
const rayLength=2.8;
export function createSessionMenu(T,stage){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
 const mesh=new T.Mesh(new T.PlaneGeometry(1.38,1.00),new T.MeshBasicMaterial({map:texture}));
 mesh.position.set(0,-.05,-1.62);mesh.visible=false;stage.add(mesh);
 const ray=new T.Raycaster(),v=new T.Vector3(),f=new T.Vector3(),q=new T.Quaternion(),localTip=new T.Vector3();
 const pointers=[0x75ddfc,0xfbca83].map(color=>{
  const geometry=new T.BufferGeometry(),positions=new T.BufferAttribute(new Float32Array(6),3);
  geometry.setAttribute('position',positions);
  const beam=new T.Line(geometry,new T.LineBasicMaterial({color,transparent:true,opacity:.8,depthTest:false}));
  beam.frustumCulled=false;beam.renderOrder=10;beam.visible=false;stage.add(beam);
  const dot=new T.Mesh(new T.SphereGeometry(.009,8,6),new T.MeshBasicMaterial({color,depthTest:false}));
  dot.renderOrder=11;dot.visible=false;stage.add(dot);
  return {beam,dot,positions};
 });
 let buttons=[],hovered=new Set(),last='';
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
 function trace(frame,input,space){
  if(!mesh.visible||!frame||!input?.targetRaySpace||!space)return null;
  let pose;
  try{pose=frame.getPose(input.targetRaySpace,space);}catch{return null;}
  if(!pose)return null;
  const {position:p,orientation:r}=pose.transform;v.set(p.x,p.y,p.z);q.set(r.x,r.y,r.z,r.w);
  ray.set(v,f.set(0,0,-1).applyQuaternion(q));mesh.updateWorldMatrix(true,false);
  const hit=ray.intersectObject(mesh,false)[0];
  const x=hit?.uv?.x*width,y=(1-hit?.uv?.y)*height;
  const index=buttons.findIndex(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
  return {hit,index};
 }
 function select(frame,input,space){
  const traceHit=trace(frame,input,space);
  return buttons[traceHit?.index]?.action??null;
 }
 function update(frame,space){
  hovered=new Set();for(const p of pointers)p.beam.visible=p.dot.visible=false;
  if(!mesh.visible||!frame||!space)return;
  stage.updateWorldMatrix(true,false);
  let slot=0;
  for(const input of frame.session.inputSources){
   if(input.targetRayMode!=='tracked-pointer'||slot>=pointers.length)continue;
   const result=trace(frame,input,space);
   if(!result)continue;
   const {hit,index}=result,{beam,dot,positions}=pointers[slot++];
   if(index>=0)hovered.add(index);
   localTip.copy(hit?.point??ray.ray.at(rayLength,localTip));stage.worldToLocal(localTip);
   dot.position.copy(localTip);dot.visible=Boolean(hit);
   stage.worldToLocal(v);positions.setXYZ(0,v.x,v.y,v.z);positions.setXYZ(1,localTip.x,localTip.y,localTip.z);
   positions.needsUpdate=true;beam.visible=true;
  }
 }
 function hide(){mesh.visible=false; hovered.clear();for(const p of pointers)p.beam.visible=p.dot.visible=false;}
 return {mesh,draw,select,update,hide};
}
