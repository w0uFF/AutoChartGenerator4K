import {createServer} from "node:http";
import {createReadStream} from "node:fs";
import {stat} from "node:fs/promises";
import {Readable} from "node:stream";
import {resolve,dirname,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
import worker from "./server/worker.mjs";
import {memoryBinding} from "./server/memory-worker.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"../..");
const port=Number(process.env.PORT??8789);
if(!Number.isInteger(port)||port<1||port>65535)throw Error("Invalid PORT.");
const url="http://127.0.0.1:"+port;
const rooms=memoryBinding();
const env={ROOMS:rooms,ALLOWED_ORIGINS:url};
const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".json":"application/json",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",
  ".avif":"image/avif",".svg":"image/svg+xml",".ogg":"audio/ogg",".mp3":"audio/mpeg",".wav":"audio/wav",".woff2":"font/woff2",
  ".wasm":"application/wasm",".ico":"image/x-icon"};
const visibleTop=new Set(["index.html","style.css","assets","runtime","beta","node_modules","favicon.ico","patch-notes.html","downloads"]);
createServer(async(req,res)=>{
  try{
    const parsed=new URL(req.url,url);
    if(parsed.pathname==="/v2/room"){
      const body=["GET","HEAD"].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:"half"};
      const response=await worker.fetch(new Request(url+parsed.pathname,{method:req.method,headers:req.headers,...body}),env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
      return;
    }
    if(!["GET","HEAD"].includes(req.method)){res.writeHead(405).end();return;}
    const name=decodeURIComponent(parsed.pathname).replace(/^\/+/, "")||"index.html";
    if(!visibleTop.has(name.split("/")[0])||name.split("/").some(part=>part.startsWith("."))||/[\\\u0000]/.test(name)){
      res.writeHead(404).end();return;
    }
    const filename=resolve(root,name);
    if(!filename.startsWith(root+sep)){res.writeHead(404).end();return;}
    const file=await stat(filename).catch(()=>null);
    if(!file?.isFile()){res.writeHead(404).end();return;}
    res.writeHead(200,{"content-type":types[extname(filename)]??"application/octet-stream","content-length":file.size,"cache-control":"no-store"});
    if(req.method==="HEAD")res.end();else createReadStream(filename).pipe(res);
  }catch{if(!res.headersSent)res.writeHead(500);res.end();}
}).listen(port,"127.0.0.1",()=>console.log("Group test: "+url+
  "/?preview=multiplayer&group-beta=1"+(port!==8789?"&group-room-server="+encodeURIComponent(url+"/v2/room"):"")));
setInterval(()=>void rooms.alarms(),1000).unref();
