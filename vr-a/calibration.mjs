export const calibrationKey='wuffbeat.kibble-run.calibration.v1';
export const calibrationFields=Object.freeze({
  reach:{label:'Target distance',min:42,max:82,step:2,defaultValue:58,unit:'cm'},
  width:{label:'Playfield width',min:80,max:115,step:5,defaultValue:100,unit:'%'},
  height:{label:'Target height',min:-20,max:20,step:2,defaultValue:0,unit:'cm'},
  diagonal:{label:'Diagonal angle',min:0,max:100,step:25,defaultValue:100,unit:'%'},
  leftX:{label:'Left paw X',min:-12,max:12,step:1,defaultValue:0,unit:'cm'},
  leftY:{label:'Left paw Y',min:-12,max:12,step:1,defaultValue:0,unit:'cm'},
  leftZ:{label:'Left paw Z',min:-12,max:12,step:1,defaultValue:0,unit:'cm'},
  leftPitch:{label:'Left paw tilt',min:-40,max:40,step:5,defaultValue:0,unit:'°'},
  rightX:{label:'Right paw X',min:-12,max:12,step:1,defaultValue:0,unit:'cm'},
  rightY:{label:'Right paw Y',min:-12,max:12,step:1,defaultValue:0,unit:'cm'},
  rightZ:{label:'Right paw Z',min:-12,max:12,step:1,defaultValue:0,unit:'cm'},
  rightPitch:{label:'Right paw tilt',min:-40,max:40,step:5,defaultValue:0,unit:'°'}
});
export function normalizeCalibration(input){
  return Object.fromEntries(Object.entries(calibrationFields).map(([key,{min,max,defaultValue}])=>{
    const value=input?.[key];
    return [key,typeof value==='number'&&Number.isFinite(value)?Math.min(max,Math.max(min,Math.round(value))):defaultValue];
  }));
}
export function autoCalibration(samples,previous){
  if(samples.length<8||samples.at(-1).time-samples[0].time<750)return null;
  const start=samples[0].hands;
  if(samples.some(({hands})=>hands.some((point,i)=>point.length!==3||!point.every(Number.isFinite)||
    Math.hypot(...point.map((v,j)=>v-start[i][j]))>.065)))return null;
  const samplesInFront=samples.every(({hands})=>hands.every(([,y,z])=>y<-.12&&y>-.85&&z<-.26&&z>-.95)&&hands[0][0]<hands[1][0]);
  if(!samplesInFront)return null;
  const count=samples.length*2;
  const [y,z]=samples.reduce((sum,{hands})=>{
    for(const point of hands){sum[0]+=point[1];sum[1]+=point[2];}
    return sum;
  },[0,0]);
  return normalizeCalibration({...previous,reach:-100*z/count,height:100*(y/count+.35)});
}
export function fitNotes(notes,fit){
  const radians=fit.diagonal/100;
  return notes.map(note=>{
    const horizontal=note.dy===0;
    const angle=Math.asin(Math.max(-1,Math.min(1,note.dx??0)))*radians;
    const x=note.x*(fit.width??100)/100;
    if(horizontal)return {...note,x,y:note.y+fit.height/100,depth:-fit.reach/100};
    return {...note,x,y:note.y+fit.height/100,depth:-fit.reach/100,dx:Math.sin(angle),dy:Math.sign(note.dy)*Math.cos(angle)};
  });
}
