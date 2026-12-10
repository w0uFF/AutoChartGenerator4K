const rayLength=2.8;
export function createPanelPointer(T,stage,mesh,width,height,getZones){
 const ray=new T.Raycaster(),v=new T.Vector3(),f=new T.Vector3(),q=new T.Quaternion(),localTip=new T.Vector3();
 const beamGeometry=new T.CylinderGeometry(.0026,.0026,1,6),axis=new T.Vector3(0,1,0),delta=new T.Vector3();
 const pointers=[0x75ddfc,0xfbca83].map(color=>{
  const beam=new T.Mesh(beamGeometry,new T.MeshBasicMaterial({color,transparent:true,opacity:.8,depthTest:false}));
  beam.frustumCulled=false;beam.renderOrder=10;beam.visible=false;stage.add(beam);
  const dot=new T.Mesh(new T.SphereGeometry(.009,8,6),new T.MeshBasicMaterial({color,depthTest:false}));
  dot.renderOrder=11;dot.visible=false;stage.add(dot);
  return {beam,dot};
 });
 const hovered=new Set();
 function trace(frame,input,space){
  if(!mesh.visible||!frame||!input||!space)return null;
  let pose;
  for(const candidate of [input.targetRaySpace,input.gripSpace]){
   if(!candidate)continue;
   try{pose=frame.getPose(candidate,space);}catch{}
   if(pose)break;
  }
  if(!pose)return null;
  const {position:p,orientation:r}=pose.transform;v.set(p.x,p.y,p.z);q.set(r.x,r.y,r.z,r.w);
  ray.set(v,f.set(0,0,-1).applyQuaternion(q));mesh.updateWorldMatrix(true,false);
  const hit=ray.intersectObject(mesh,false)[0];
  const x=hit?.uv?.x*width,y=(1-hit?.uv?.y)*height;
  const index=getZones().findIndex(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);
  return {hit,index};
 }
 function select(frame,input,space){
  const traceHit=trace(frame,input,space);
  return getZones()[traceHit?.index]?.action??null;
 }
 function update(frame,space){
  hovered.clear();for(const p of pointers)p.beam.visible=p.dot.visible=false;
  if(!mesh.visible||!frame||!space)return;
  stage.updateWorldMatrix(true,false);
  let slot=0;
  for(const input of frame.session.inputSources){
   if(input.targetRayMode!=='tracked-pointer'||slot>=pointers.length)continue;
   const result=trace(frame,input,space);
   if(!result)continue;
   const {hit,index}=result,{beam,dot}=pointers[slot++];
   if(index>=0)hovered.add(index);
   localTip.copy(hit?.point??ray.ray.at(rayLength,localTip));stage.worldToLocal(localTip);
   dot.position.copy(localTip);dot.visible=Boolean(hit);
   stage.worldToLocal(v);delta.copy(localTip).sub(v);
   const length=delta.length();if(length<.015)continue;
   beam.position.copy(v).lerp(localTip,.5);beam.scale.y=length;
   beam.quaternion.setFromUnitVectors(axis,delta.multiplyScalar(1/length));beam.visible=true;
  }
 }
 function clear(){hovered.clear();for(const p of pointers)p.beam.visible=p.dot.visible=false;}
 return {select,update,clear,hovered};
}
