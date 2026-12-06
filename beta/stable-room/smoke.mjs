import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {createRequire} from "node:module";
import {stableRoomFactory} from "./client.mjs";

const require=createRequire(process.env.WUFFBEAT_TEST_DEPS??import.meta.url);
const {Miniflare}=require("miniflare");
const WS=require("ws");
const here=fileURLToPath(new URL(".",import.meta.url));
const mf=new Miniflare({modules:true,modulesRoot:here,scriptPath:here+"worker.mjs",compatibilityDate:"2026-03-01",
  durableObjects:{ROOMS:{className:"WuffStableRoom",useSQLite:true}},bindings:{ALLOW_LOCAL_ORIGIN:"true"}});
const sockets=[];
globalThis.location={href:"http://localhost:8000/"};
class TestSocket extends EventTarget{
 constructor(url,protocols){
  super();this.raw=new WS(url,protocols,{headers:{origin:"http://localhost:8000"}});sockets.push(this);
  this.raw.on("message",(data,isBinary)=>this.dispatchEvent(new MessageEvent("message",{data:isBinary?data.buffer:data.toString()})));
  this.raw.on("close",()=>this.dispatchEvent(new Event("close")));
  this.raw.on("error",()=>this.dispatchEvent(new Event("error")));
 }
 get readyState(){return this.raw.readyState;}
 get bufferedAmount(){return this.raw.bufferedAmount;}
 close(){this.raw.close();}
 send(value){this.raw.send(value);}
}
const wait=async(fn,label,max=9000)=>{
 for(let attempt=0;attempt<max/30;attempt++){if(fn())return;await new Promise(r=>setTimeout(r,30));}
 throw Error("Timed out: "+label);
};
async function cryptoBox(salt,role){
 const subtle=crypto.subtle, enc=new TextEncoder(),dec=new TextDecoder();
 const local=await subtle.generateKey({name:"ECDH",namedCurve:"P-256"},false,["deriveBits"]);
 const ownHello="k:"+Buffer.from(await subtle.exportKey("raw",local.publicKey)).toString("base64");
 let incoming,outgoing,sendCount=0n,receiveCount=0n;
 const nonce=n=>{const b=new ArrayBuffer(12);new DataView(b).setBigUint64(4,n);return b;};
 return {
   ownHello,
   async accept(value){
    const raw=Buffer.from(value.slice(2),"base64");
    const remote=await subtle.importKey("raw",raw,{name:"ECDH",namedCurve:"P-256"},false,[]);
    const seed=await subtle.deriveBits({name:"ECDH",public:remote},local.privateKey,256);
    const key=await subtle.importKey("raw",seed,"HKDF",false,["deriveKey"]);
    const make=(from,usage)=>subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:enc.encode(salt),info:enc.encode(from)},key,{name:"AES-GCM",length:256},false,[usage]);
    [outgoing,incoming]=await Promise.all([make(role,"encrypt"),make(role==="host"?"guest":"host","decrypt")]);
   },
   encrypt:value=>subtle.encrypt({name:"AES-GCM",iv:nonce(sendCount++)},outgoing,enc.encode(value)),
   decrypt:async value=>dec.decode(await subtle.decrypt({name:"AES-GCM",iv:nonce(receiveCount++)},incoming,value))
 };
}
try{
 const addr=await mf.ready, endpoint=new URL("/v3/room",addr);
 const create=stableRoomFactory({endpoint,makeCrypto:cryptoBox,Socket:TestSocket,request:(url,opts)=>
  fetch(url,{...opts,headers:{...opts.headers,origin:"http://localhost:8000"}})});
 const bindClient=()=>{
  const obs={roster:null,events:[],packets:[],reconnect:null,terminal:null};
  const link=create({onRoster:r=>obs.roster=r,onPeerState:(s,state)=>obs.events.push([s,state]),onData:(s,d)=>obs.packets.push([s,d]),
   onReconnect:r=>obs.reconnect=r,onTerminal:r=>obs.terminal=r});
  return {link,obs};
 };
 const host=bindClient();await host.link.create("Host");await wait(()=>host.obs.roster,"host room");
 const invite=host.obs.roster.invites[0];
 const guest=bindClient();await guest.link.join(invite,"Guest");
 await wait(()=>host.link.getOpenSeats().length===1&&guest.link.getOpenSeats().length===1,"encrypted handshake");
 const guestId=guest.obs.roster.peers.find(p=>p.seat===1).id;
 assert.equal(host.link.send(1,{text:"before"}),true);
 await wait(()=>guest.obs.packets.length===1,"encrypted frame");
 sockets[1].raw.terminate();
 await wait(()=>guest.obs.reconnect,"guest reconnect prompt");
 guest.link.reconnect();
 await wait(()=>!guest.obs.reconnect&&host.link.getOpenSeats().length===1&&guest.link.getOpenSeats().length===1,"guest retained seat");
 assert.equal(guest.obs.roster.peers.find(p=>p.seat===1).id,guestId);
 assert.equal(host.link.send(1,{text:"after guest reconnect"}),true);
 await wait(()=>guest.obs.packets.some(([,m])=>m.text==="after guest reconnect"),"rekey after guest reconnect");
 sockets[0].raw.terminate();
 await wait(()=>host.obs.reconnect&&guest.obs.reconnect?.waitingForHost,"host reconnect prompt");
 host.link.reconnect();
 await wait(()=>!host.obs.reconnect&&!guest.obs.reconnect&&host.link.getOpenSeats().length===1,"host returned");
 assert.equal(host.obs.roster.invites[0],invite);
 for(let i=0;i<4;i++){
   const toKick=host.obs.roster.peers.find(p=>p.seat===1);
   assert.ok(toKick);
   host.link.remove(1);
   await wait(()=>host.obs.roster.peers.length===1,"seat reopened");
   const replacement=bindClient();await replacement.link.join(invite,"Guest "+i);
   await wait(()=>replacement.link.getOpenSeats().length===1,"replacement joined on identical link");
 }
 const roleNow=(client,name)=>client.obs.roster?.peers.find(x=>x.name===name)?.role;
 const fill=bindClient();await fill.link.join(invite,"Switcher");
 await wait(()=>fill.link.getOpenSeats().length===1,"switcher encryption");
 const identity=fill.obs.roster.peers.find(p=>p.name==="Switcher");
 await fill.link.setRole("spectator");
 await wait(()=>roleNow(host,"Switcher")==="spectator","role switch published");
 assert.equal(fill.obs.roster.peers.find(p=>p.name==="Switcher").id,identity.id);
 assert.equal(fill.obs.roster.peers.find(p=>p.name==="Switcher").binding,identity.binding);
 const watcher=bindClient();await watcher.link.join(invite,"Watcher",null,()=>"spectator");
 await wait(()=>watcher.link.getOpenSeats().length===1,"last watcher connected");
 const third=bindClient();await third.link.join(invite,"Third player");
 const fourth=bindClient();await fourth.link.join(invite,"Fourth player");
 await wait(()=>host.link.getOpenSeats().length===5,"all five guest connections");
 assert.equal(host.obs.roster.peers.filter(p=>p.role==="player").length,4);
 assert.equal(host.obs.roster.peers.filter(p=>p.role==="spectator").length,2);
 await assert.rejects(fill.link.setRole("player"),/all four playing/i);
 await assert.rejects(third.link.setRole("spectator"),/both spectator/i);
 assert.equal(roleNow(host,"Switcher"),"spectator");
 assert.equal(roleNow(host,"Third player"),"player");
 await assert.rejects(bindClient().link.join(invite,"No spare player"),/all four playing/i);
 await assert.rejects(bindClient().link.join(invite,"No spare watcher",null,()=>"spectator"),/both spectator/i);
 console.log("PASS Worker: all 4+2 connected, full roles cannot be joined or switched into, same authenticated connection remains.");
 await host.link.close();
 await assert.rejects(bindClient().link.join(invite,"late"),/closed/i);
 console.log("PASS local Durable Object: same invite, encrypted traffic, guest and host reconnect, four kick/rejoin cycles, explicit close invalidates link.");
}finally{for(const socket of sockets)socket.raw.terminate();await mf.dispose();}
