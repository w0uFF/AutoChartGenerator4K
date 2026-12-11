import {assertRunChart} from "../wuffrun/chart.mjs?v=repeat-limit-1026";
export const WUFFRUN_DIFFICULTIES = ["easy","normal","hard","expert"];
const BUILTIN_IDS=new Set(["dog-a-la-meute", "dog-doggo-eye-joe", "dog-force", "dog-good-dog", "dog-goofy-dog", "dog-sweet-home-dogabama", "empire-gaming-01", "empire-gaming-02", "empire-gaming-03", "empire-gaming-04", "empire-gaming-05", "empire-gaming-06", "empire-gaming-07", "empire-gaming-08", "empire-gaming-09", "empire-gaming-10", "empire-gaming-11", "empire-gaming-12", "empire-gaming-13", "empire-gaming-14", "maman-est-en-haut-06", "maman-est-en-haut-12", "maman-est-en-haut-16", "maman-est-en-haut-20", "maman-est-en-haut-30", "maman-est-en-haut-40", "mon-petit", "quel-luxe-final", "quel-luxe-original", "the-funeral"]);
const root=new URL("../wuffrun/",import.meta.url);
const existing = new Map(), pending = new Map();
export function wuffRunTrackSupported(track){
  if(!track)return false;
  if(track.official)return BUILTIN_IDS.has(track.id);
  return track.chartTarget==="wuffrun"&&WUFFRUN_DIFFICULTIES.some(level=>track.runCharts?.[level]?.obstacles?.length>0);
}
export function readyWuffRunCharts(track) {
  return track?.official?existing.get(track.id):track?.runCharts;
}
export function loadWuffRunCharts(track,fetcher=fetch){
  if(!wuffRunTrackSupported(track))return Promise.reject(new Error("This song has no WuffRun chart."));
  const ready=readyWuffRunCharts(track);
  if(ready)return Promise.resolve(ready);
  if(!pending.has(track.id)){
    const loading=fetcher(new URL("charts/"+track.id+".json?v=repeat-limit-1026",root)).then(async response=>{
      if(!response.ok)throw Error("The WuffRun chart could not be loaded.");
      const charts=await response.json();
      for(const level of WUFFRUN_DIFFICULTIES){
        assertRunChart(charts[level]);
        if(charts[level].difficulty!==level)throw Error("The WuffRun chart difficulty did not match.");
      }
      existing.set(track.id,charts);
      return charts;
    }).finally(()=>pending.delete(track.id));
    pending.set(track.id,loading);
  }
  return pending.get(track.id);
}
export function wuffRunFrameURL({controls=false,track,difficulty}={}){
  const href=new URL(root);
  href.searchParams.set("embed",controls?"controls":"1");
  if(track?.official)href.searchParams.set("track",track.id);
  if(WUFFRUN_DIFFICULTIES.includes(difficulty))href.searchParams.set("difficulty",difficulty);
  return href;
}
