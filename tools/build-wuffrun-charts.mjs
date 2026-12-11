import {mkdir,readFile,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {loadRunLibrary} from "../wuffrun/catalog.mjs";
import {DIFFICULTIES,buildRunChart} from "../wuffrun/chart.mjs";

globalThis.self=globalThis;
await import("../runtime/chart-taps-851.js");
const library=await loadRunLibrary(async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,"utf8"))}));
const out=new URL("../wuffrun/charts/",import.meta.url);
await mkdir(out,{recursive:true});
for(const track of library){
  if(process.argv[2]&&track.id!==process.argv[2])continue;
  const bytes=execFileSync("ffmpeg",["-nostdin","-loglevel","error","-i",fileURLToPath(track.audio),"-ac","1","-ar","22050","-f","f32le","pipe:1"],{maxBuffer:90*1024*1024});
  const pcm=new Float32Array(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
  let response;
  self.postMessage=value=>response=value;
  self.onmessage({data:{task:"wuffrun-pulse",pcm:pcm.buffer,rate:22050}});
  if(!response?.pulse)throw Error(track.id+": "+response?.error);
  const charts=Object.fromEntries(Object.keys(DIFFICULTIES).map(level=>[level,buildRunChart(response.pulse,level)]));
  await writeFile(new URL(track.id+".json",out),JSON.stringify(charts)+"\n");
  console.log(track.id,charts.normal.duration,charts.normal.obstacles.length);
}
