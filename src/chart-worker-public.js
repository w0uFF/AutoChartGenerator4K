import {analyze,allCharts} from './chart-exp3.js';
import {generateMusicalHoldCharts} from './chart-holds-musical.js';

self.onmessage=({data})=>{
 try{
  const pcm=new Float32Array(data.pcm);
  const charts=data.engine==='exp3'
   ?allCharts(analyze(pcm,data.rate))
   :generateMusicalHoldCharts(pcm,data.rate,data.guide?new Float32Array(data.guide):null);
  self.postMessage({charts});
 }catch(error){self.postMessage({error:String(error)});}
};
