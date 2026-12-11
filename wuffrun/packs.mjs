import {EXTRA_THEMES,EXTRA_COMPANIONS} from "./pack-art.mjs?v=worlds-restored";

export const THEMES={
  "night-yard":{label:"Night Training Yard",background:"night-yard",ground:"ground",jump:"jump",slide:"slide",paw:"paw",
    connectors:{stairs:"yard-stair-flight",ladder:"yard-ladder",mast:"yard-zip-mast",trolley:"yard-zip-trolley",landing:"yard-landing",brace:"yard-brace"},
    holds:{spring:"yard-hold-spring",edge:"yard-hold-pit-edge",duct:"yard-hold-duct",mouth:"yard-hold-duct-mouth",
      cart:"yard-hold-cart",gate:"yard-path-gate"}},
  ...EXTRA_THEMES
};
export const COMPANIONS={
  brahtan:{label:"Brahtan",runs:["brahtan-run-0","brahtan-run-1","brahtan-run-2","brahtan-run-3"],
    jump:"brahtan-jump-dog",slide:"brahtan-slide-dog",paw:"brahtan-paw-dog",miss:"brahtan-stumble",
    climb:["brahtan-climb-0","brahtan-climb-1","brahtan-climb-2","brahtan-climb-top"],
    hang:["brahtan-zip-0","brahtan-zip-1"],push:["brahtan-push-0","brahtan-push-1","brahtan-push-2"]},
  ...EXTRA_COMPANIONS
};

export function pickRunPacks({theme,companion,previousTheme}={}, {themes=THEMES,companions=COMPANIONS,random=Math.random}={}){
  const worldIds=Object.keys(themes),dogIds=Object.keys(companions);
  if(!worldIds.length||!dogIds.length)throw Error("No WuffRun worlds or companions are available.");
  const pool=worldIds.length>1?worldIds.filter(id=>id!==previousTheme):worldIds;
  return {
    theme:theme==="random"?pool[Math.floor(random()*pool.length)]??pool[0]:Object.hasOwn(themes,theme)?theme:worldIds[0],
    companion:Object.hasOwn(companions,companion)?companion:dogIds[0]
  };
}
