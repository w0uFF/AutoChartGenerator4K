import {execFileSync} from "node:child_process";
import {copyFile,mkdir,rm,lstat} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,resolve,sep} from "node:path";
const dir=dirname(fileURLToPath(import.meta.url)),root=resolve(dir,"../..");
const output=resolve(dir,".beta-output");
const tracked=execFileSync("git",["ls-files","-z"],{cwd:root,maxBuffer:16*1024*1024}).toString().split("\0");
const allowedBeta=new Set([
  "integration/group-beta-ui.mjs","integration/group-beta.css","integration/group-board.mjs","integration/group-board.css",
  "layout/geometry.mjs","match/group-match.mjs","transport/group-transport.mjs"
]);
const scripts=new Set(["runtime/game-exp6-81.js","runtime/note-studio-718.js","runtime/menu-dogs-6061.js","runtime/chart-exp5-16.js","runtime/chart-layered-568.js","runtime/video-index-cadence.js"]);
const pages=new Set(["index.html","style.css","patch-notes.html","404.html","favicon.ico","robots.txt"]);
const options=tracked.filter(name=>{
  if(!name||name.includes("\\")||name.split("/").some(part=>part.startsWith(".")))return false;
  if(pages.has(name)||scripts.has(name)||name.startsWith("assets/")||name.startsWith("node_modules/"))return true;
  return name.startsWith("beta/group/")&&allowedBeta.has(name.slice(11));
});
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
for(const file of options){
  const source=resolve(root,file),target=resolve(output,file);
  if(!source.startsWith(root+sep)||!target.startsWith(output+sep))throw Error("Invalid beta asset path.");
  const stat=await lstat(source);
  if(!stat.isFile()||stat.size>25*1024*1024)throw Error("Not a regular asset under 25 MiB: "+file);
  await mkdir(dirname(target),{recursive:true});
  await copyFile(source,target);
}
for(const must of [...scripts,"index.html",...Array.from(allowedBeta,file=>"beta/group/"+file)]){
  if(!options.includes(must))throw Error("Missing required beta asset "+must);
}
console.log("Prepared "+options.length+" versioned assets for beta.wuffbeat.org.");
