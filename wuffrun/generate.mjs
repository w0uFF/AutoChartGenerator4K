import {DIFFICULTIES,buildRunChart} from "./chart.mjs?v=repeat-limit-1026";

export function downmix(buffer,rate=22050){
  const shape=buffer.sampleRate/rate,len=Math.floor(buffer.length/shape);
  const pcm=new Float32Array(len),channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  for(let i=0;i<len;i++){
    const from=Math.floor(i*shape),to=Math.min(buffer.length,Math.max(from+1,Math.floor((i+1)*shape)));
    let sum=0;
    for(const channel of channels)for(let s=from;s<to;s++)sum+=channel[s];
    pcm[i]=sum/((to-from)*channels.length);
  }
  return pcm;
}

export async function generateRunCharts(buffer){
  const pcm=downmix(buffer),rate=22050;
  const pulse=await new Promise((resolve,reject)=>{
    const worker=new Worker(new URL("../runtime/chart-taps-851.js?v=wuffrun-phrases-4",import.meta.url),{type:"module"});
    const finish=(error,value)=>{clearTimeout(timer);worker.terminate();if(error)reject(error);else resolve(value);};
    const timer=setTimeout(()=>finish(Error("Beat analysis took too long.")),120000);
    worker.onerror=()=>finish(Error("Beat analysis could not start."));
    worker.onmessage=({data})=>finish(data.pulse?null:Error(data.error||"Beat analysis failed."),data.pulse);
    worker.postMessage({task:"wuffrun-pulse",pcm:pcm.buffer,rate},[pcm.buffer]);
  });
  return Object.fromEntries(Object.keys(DIFFICULTIES).map(level=>[level,buildRunChart(pulse,level)]));
}
