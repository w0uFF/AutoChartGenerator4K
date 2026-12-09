const profiles=Object.freeze([
  {id:"auto-2d",label:"Classic 2D · Auto",renderer:"auto",direction:"down"},
  {id:"canvas-2d",label:"Classic 2D · Canvas",renderer:"canvas",direction:"down"},
  {id:"perspective",label:"3D Perspective",renderer:"canvas",direction:"perspective"}
]);
const rounded=value=>Math.round(value*100)/100;

function summary(samples){
  if(!samples.length)return {frames:0,fps:null,p95Ms:null,p99Ms:null,over33Ms:0,over50Ms:0,worstMs:null};
  const sorted=[...samples].sort((a,b)=>a-b);
  const nearest=percentage=>sorted[Math.ceil(percentage*sorted.length)-1];
  return {frames:sorted.length,fps:rounded(1000*sorted.length/sorted.reduce((a,b)=>a+b,0)),
    p95Ms:rounded(nearest(.95)),p99Ms:rounded(nearest(.99)),over33Ms:sorted.filter(ms=>ms>33.34).length,
    over50Ms:sorted.filter(ms=>ms>50).length,worstMs:rounded(sorted.at(-1))};
}

export function captureRenderPass(profile,{duration=12,warmup=2}={}){
  const startup=[],steady=[];
  let previous=null,actualRenderer=null,webglBacking=null,finished=false;
  return {
    ...profile,
    frame(seconds,stamp,kind,visible,backing){
      if(finished||!visible){previous=null;return false;}
      if(!Number.isFinite(seconds)||!Number.isFinite(stamp)||seconds<0)return false;
      if(typeof kind==="string")actualRenderer=kind.slice(0,80);
      if(["software-webgl","unknown-webgl","other-webgl","not-webgl"].includes(backing))webglBacking=backing;
      const delta=previous===null?null:stamp-previous;
      previous=stamp;
      const bucket=seconds<warmup?startup:steady;
      if(delta>0&&bucket.length<8000)bucket.push(delta);
      finished=seconds>=warmup+duration;
      return finished;
    },
    result(){return {id:profile.id,label:profile.label,requestedRenderer:profile.renderer,actualRenderer,webglBacking,
      startup:summary(startup),steady:summary(steady),complete:finished};}
  };
}

export async function runRendererBenchmark({runPass,screen,load,signal}){
  const passes=[];
  for(const profile of profiles){
    signal?.throwIfAborted();
    const capture=captureRenderPass(profile);
    await runPass(capture);
    signal?.throwIfAborted();
    const result=capture.result();
    if(!result.complete||!result.steady.frames)throw Error("Keep WuffBeat visible until all passes finish.");
    passes.push(result);
  }
  return {schema:1,test:"wuffbeat-renderer-comparison",load:["gpu-load","software-browser"].includes(load)?load:"baseline",
    screen:{width:Math.round(screen.width),height:Math.round(screen.height),pixelRatio:rounded(screen.pixelRatio)},
    sampleSeconds:12,startupSeconds:2,passes};
}
