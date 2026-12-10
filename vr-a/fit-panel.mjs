import {createPanelPointer} from './panel-pointer.mjs?v=2';
import {calibrationFields} from './calibration.mjs?v=2';
export function createFitPanel(T,stage){
  const canvas=document.createElement('canvas');canvas.width=960;canvas.height=624;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);
  const mesh=new T.Mesh(new T.PlaneGeometry(1.40,.91),new T.MeshBasicMaterial({map:texture}));
  mesh.position.set(0,-.10,-1.62);mesh.visible=false;stage.add(mesh);
  const labels=['reach','height','diagonal','leftPitch','rightPitch'];
  let zones=[],previous='';
  const {select,update,clear,hovered}=createPanelPointer(T,stage,mesh,960,624,()=>zones);
  function draw(fit,status,vibrationStatus){
    const key=JSON.stringify([fit,status,vibrationStatus,[...hovered]]);
    if(key===previous)return;
    previous=key;zones=[];
    ctx.fillStyle='#132426';ctx.fillRect(0,0,960,624);
    ctx.strokeStyle='#8cc1a3';ctx.lineWidth=5;ctx.strokeRect(4,4,952,616);
    ctx.fillStyle='#edf6ee';ctx.font='700 37px system-ui';ctx.fillText('VR Calibration',48,58);
    ctx.font='24px system-ui';ctx.fillStyle='#c2d7cd';ctx.fillText(status,48,100,864);
    function button(x,y,w,h,label,action){
      const focused=hovered.has(zones.length);
      ctx.fillStyle=focused?'#c6ead5':'#365e51';ctx.fillRect(x,y,w,h);
      ctx.fillStyle=focused?'#172d25':'#f6faf3';ctx.font='700 25px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(label,x+w/2,y+h/2);ctx.textAlign='start';ctx.textBaseline='alphabetic';
      zones.push({x,y,w,h,action});
    }
    button(48,124,232,55,'Auto Calibrate',{type:'auto'});
    button(292,124,164,55,'Recenter',{type:'center'});
    button(468,124,228,55,'Test Vibration',{type:'rumble'});
    button(708,124,204,55,'Save & Exit',{type:'done'});
    labels.forEach((name,index)=>{
      const y=205+index*73,field=calibrationFields[name];
      ctx.fillStyle='#e3eee6';ctx.font='25px system-ui';ctx.fillText(field.label,50,y+30);
      ctx.fillStyle='#eccb89';ctx.fillText(fit[name]+' '+field.unit,493,y+30);
      button(671,y,105,48,'−',{type:'step',name,delta:-field.step});
      button(807,y,105,48,'+',{type:'step',name,delta:field.step});
    });
    ctx.fillStyle='#243a32';ctx.fillRect(48,560,864,48);
    ctx.fillStyle=vibrationStatus?'#fff5d8':'#c2d7cd';ctx.font='700 21px system-ui';
    ctx.fillText(vibrationStatus||'Vibration test: point at Test Vibration with either controller.',64,590,830);
    texture.needsUpdate=true;
  }
  function hide(){mesh.visible=false;clear();}
  return {mesh,draw,select,update,hide};
}
