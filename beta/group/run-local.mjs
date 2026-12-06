import {createServer} from "node:http";
import {createReadStream} from "node:fs";
import {realpath,stat} from "node:fs/promises";
import {randomBytes,timingSafeEqual} from "node:crypto";
import {spawn} from "node:child_process";
import {Readable} from "node:stream";
import {resolve,dirname,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
import worker from "./server/worker.mjs";
import {memoryBinding} from "./server/memory-worker.mjs";

const root=await realpath(resolve(dirname(fileURLToPath(import.meta.url)),"../.."));
const port=Number(process.env.PORT??8789);
if(!Number.isInteger(port)||port<1||port>65535)throw Error("Invalid PORT.");
const url="http://127.0.0.1:"+port;
const rooms=memoryBinding();
const env={ROOMS:rooms,ALLOWED_ORIGINS:url};
const share=process.argv.includes("--share");
const secret=share?randomBytes(24).toString("base64url"):"";
const testPath="/?preview=multiplayer&group-beta=1";
let publicOrigin=null,tunnel=null;
function secretMatches(value){
  if(typeof value!=="string"||value.length!==secret.length)return false;
  const bytes=Buffer.from(value);
  return bytes.length===secret.length && timingSafeEqual(bytes,Buffer.from(secret));
}
function cookieValue(req){
  return String(req.headers.cookie??"").split(";").map(part=>part.trim()).find(part=>part.startsWith("wuff_group_invite="))?.slice("wuff_group_invite=".length);
}
function startTunnel(){
  tunnel=spawn("cloudflared",["tunnel","--no-autoupdate","--url",url],{stdio:["ignore","pipe","pipe"],windowsHide:true});
  const timer=setTimeout(()=>{if(!publicOrigin){console.error("The temporary tunnel did not start. Check cloudflared and try again.");shutdown(1);}},45000);
  let output="";
  const scan=chunk=>{
    output=(output+chunk).slice(-4096);
    const matches=output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/ig)??[];
    const chosen=matches.find(entry=>entry!=="https://www.trycloudflare.com");
    if(publicOrigin||!chosen)return;
    const origin=new URL(chosen).origin;
    publicOrigin=origin;
    env.ALLOWED_ORIGINS=url+","+origin;
    clearTimeout(timer);
    console.log("\nSend this link only to your test players:");
    console.log(origin+testPath+"&test-invite="+encodeURIComponent(secret));
    console.log("\nEveryone uses that same link. Keep this window open; Ctrl+C shuts it down.");
  };
  tunnel.stdout.on("data",scan);
  tunnel.stderr.on("data",scan);
  tunnel.on("error",error=>{
    clearTimeout(timer);
    console.error(error.code==="ENOENT"?"cloudflared is not installed or is not in PATH. Install it, then reopen this launcher.":error.message);
    shutdown(1);
  });
  tunnel.on("exit",()=>{clearTimeout(timer);if(!closing){console.error("The temporary tunnel stopped.");shutdown(1);}});
}
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".json":"application/json",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",
  ".avif":"image/avif",".svg":"image/svg+xml",".ogg":"audio/ogg",".mp3":"audio/mpeg",".wav":"audio/wav",".woff2":"font/woff2",
  ".wasm":"application/wasm",".ico":"image/x-icon"};
const visibleTop=new Set(["index.html","style.css","assets","runtime","beta","node_modules","favicon.ico","patch-notes.html","downloads"]);
let closing=false;
function shutdown(code=0){
  if(closing)return;
  closing=true;tunnel?.kill();
  server.close(()=>process.exit(code));
  setTimeout(()=>process.exit(code),1500).unref();
}
const server=createServer(async(req,res)=>{
  try{
    const parsed=new URL(req.url,url);
    const loopback=req.headers.host==="127.0.0.1:"+port || req.headers.host==="localhost:"+port;
    if(!loopback){
      if(!publicOrigin || req.headers.host!==new URL(publicOrigin).host){
        res.writeHead(404).end();return;
      }
      res.setHeader("Referrer-Policy","no-referrer");
      res.setHeader("Cache-Control","no-store");
      if(req.method==="GET"&&parsed.pathname==="/"&&secretMatches(parsed.searchParams.get("test-invite"))){
        res.writeHead(303,{"Set-Cookie":"wuff_group_invite="+secret+"; HttpOnly; Secure; SameSite=Lax; Path=/","Location":testPath}).end();
        return;
      }
      if(!secretMatches(cookieValue(req))){
        res.writeHead(403,{"Content-Type":"text/plain; charset=utf-8"}).end("Open the full WuffBeat Group Test invite link.");
        return;
      }
    }
    if(parsed.pathname==="/v2/room"){
      const body=["GET","HEAD"].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:"half"};
      const response=await worker.fetch(new Request(url+parsed.pathname,{method:req.method,headers:req.headers,...body}),env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
      return;
    }
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return;}
    const name=decodeURIComponent(parsed.pathname).replace(/^\/+/, "")||"index.html";
    if(!loopback&&(name.startsWith("downloads/") || name.startsWith("beta/")&&!/^beta\/group\/(?:integration\/(?:group-beta-ui\.mjs|group-beta\.css|group-board\.(?:mjs|css))|layout\/geometry\.mjs|match\/group-match\.mjs|transport\/group-transport\.mjs)$/.test(name))){
      res.writeHead(404).end();return;
    }
    if(!visibleTop.has(name.split("/")[0])||name.split("/").some(part=>part.startsWith("."))||/[\\\u0000]/.test(name)){
      res.writeHead(404).end();return;
    }
    const filename=resolve(root,name);
    if(!filename.startsWith(root+sep)){res.writeHead(404).end();return;}
    const actual=await realpath(filename).catch(()=>null);
    if(!actual?.startsWith(root+sep)){res.writeHead(404).end();return;}
    const file=await stat(actual).catch(()=>null);
    if(!file?.isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{"content-type":types[extname(filename)]??"application/octet-stream","content-length":file.size,"cache-control":"no-store"});
    if(req.method==="HEAD")res.end();else createReadStream(actual).pipe(res);
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
}).listen(port,"127.0.0.1",()=>{
  console.log("Group test: "+url+testPath);
  if(share)startTunnel();
});
server.on("error",error=>{console.error(error.message);process.exit(1);});
process.once("SIGINT",()=>shutdown());
process.once("SIGTERM",()=>shutdown());
setInterval(()=>void rooms.alarms(),1000).unref();
