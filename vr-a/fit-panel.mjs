import {calibrationFields} from './calibration.mjs';
export function createFitPanel(T,stage){
  const canvas=document.createElement('canvas');canvas.width=960;canvas.height=624;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  const mesh=new T.Mesh(new T.PlaneGeometry(1.40,.91),new T.MeshBasicMaterial({map:texture}));
  mesh.position.set(0,-.10,-1.62);mesh.visible=false;stage.add(mesh);
  const labels=['reach','height','diagonal','leftPitch','rightPitch'];
  const raycaster=new T.Raycaster(),position=new T.Vector3(),forward=new T.Vector3(),q=new T.Quaternion();
  let zones=[],previous='';
  function draw(fit,status){
    const key=JSON.stringify(fit)+status;
    if(key===previous)return;
    previous=key;zones=[];
    ctx.fillStyle='#132426';ctx.fillRect(0,0,960,624);
    ctx.strokeStyle='#8cc1a3';ctx.lineWidth=5;ctx.strokeRect(4,4,952,616);
    ctx.fillStyle='#edf6ee';ctx.font='700 37px system-ui';ctx.fillText('VR Calibration',48,58);
    ctx.font='24px system-ui';ctx.fillStyle='#c2d7cd';ctx.fillText(status,48,100);
    function button(x,y,w,h,label,action){
      ctx.fillStyle='#365e51';ctx.fillRect(x,y,w,h);
      ctx.fillStyle='#f6faf3';ctx.font='700 25px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(label,x+w/2,y+h/2);ctx.textAlign='start';ctx.textBaseline='alphabetic';
      zones.push({x,y,w,h,action});
    }
    button(48,124,352,55,'Auto Calibrate',{type:'auto'});
    button(421,124,209,55,'Recenter',{type:'center'});
    button(654,124,258,55,'Save & Exit',{type:'done'});
    labels.forEach((name,index)=>{
      const y=205+index*73,field=calibrationFields[name];
      ctx.fillStyle='#e3eee6';ctx.font='25px system-ui';ctx.fillText(field.label,50,y+30);
      ctx.fillStyle='#eccb89';ctx.fillText(fit[name]+' '+field.unit,493,y+30);
      button(671,y,105,48,'−',{type:'step',name,delta:-field.step});
      button(807,y,105,48,'+',{type:'step',name,delta:field.step});
    });
    ctx.fillStyle='#b8cdc2';ctx.font='21px system-ui';
    ctx.fillText('Point and press either trigger. Per-paw X/Y/Z offsets are on the web page.',48,589);
    texture.needsUpdate=true;
  }
  function select(frame,input,space){
    if(!mesh.visible||!frame||!input?.targetRaySpace||!space)return null;
    const pose=frame.getPose(input.targetRaySpace,space);
    if(!pose)return null;
    const {position:p,orientation:r}=pose.transform;
    position.set(p.x,p.y,p.z);q.set(r.x,r.y,r.z,r.w);
    raycaster.set(position,forward.set(0,0,-1).applyQuaternion(q));
    mesh.updateWorldMatrix(true,false);
    const hit=raycaster.intersectObject(mesh,false)[0];
    if(!hit?.uv)return null;
    const x=hit.uv.x*960,y=(1-hit.uv.y)*624;
    return zones.find(z=>x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h)?.action??null;
  }
  return {mesh,draw,select};
}
