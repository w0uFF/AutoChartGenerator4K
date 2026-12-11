export function cueBackingSize(cssWidth,cssHeight,deviceRatio,objectFit="contain"){
  const fit=objectFit==="cover"?Math.max:Math.min;
  const scale=fit(cssWidth/960,cssHeight/540)*(deviceRatio||1);
  const steps=Math.max(60,Math.min(160,Math.ceil(scale*60)));
  return {width:16*steps,height:9*steps};
}
