import init,{Beatmap,Difficulty} from '../assets/vendor/rosu-pp-4.0.1/rosu_pp_js.js';

const ready=init().then(()=>true,()=>false);
self.onmessage=async({data:{id,charts}})=>{
 if(!await ready){self.postMessage({id,unavailable:true});return;}
 let calculator;
 const ratings=[];
 try{
  calculator=new Difficulty({lazer:true});
  for(const [slot,source] of charts){
   let map,attributes;
   try{
    map=new Beatmap(source);
    if(map.isSuspicious())continue;
    attributes=calculator.calculate(map);
    if(Number.isFinite(attributes.stars)&&attributes.stars>=0)ratings.push({slot,stars:Math.round(attributes.stars*100)/100});
   }catch{}finally{attributes?.free();map?.free();}
  }
  self.postMessage({id,ratings});
 }catch{self.postMessage({id,unavailable:true});}
 finally{calculator?.free();}
};
