import assert from "node:assert/strict";
const { Miniflare,convertV4MiniflareOptions } = await import(process.env.MINIFLARE || "miniflare");
const options = {
 modules: [{type:"ESModule",path:"worker.mjs"},{type:"ESModule",path:"room-limits.mjs"}], durableObjects: { ROOMS: {className:"WuffRoomV2",useSQLite:true} },
 compatibilityDate: "2026-03-01", host: "127.0.0.1", port: 8793
};
const runtime = new Miniflare(convertV4MiniflareOptions ? convertV4MiniflareOptions(options) : options);
async function req(body){
 const r=await runtime.dispatchFetch("http://local.invalid/v2/room",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
 return [r.status,await r.json()];
}
try{
 const [code,host]=await req({op:"create",name:"Host"});assert.equal(code,201);
 const next=await Promise.all([1,2,3,4].map(i=>req({op:"join",code:host.code,name:"Guest "+i})));
 assert.deepEqual(next.map(r=>r[0]).sort(),[200,200,200,409]);
 const guest=next.find(r=>r[0]===200)[1];
 assert.equal((await req({op:"signal",code:host.code,token:host.token,to:guest.seat,peerId:guest.id,type:"ice",data:null}))[0],200);
 assert.equal((await req({op:"status",code:host.code,token:guest.token,after:guest.cursor}))[1].signals.length,1);
 assert.equal((await req({op:"leave",code:host.code,token:host.token}))[0],200);
 assert.equal((await req({op:"status",code:host.code,token:guest.token}))[0],404);
 console.log("PASS actual local Cloudflare workerd + SQLite Durable Object");
} finally{await runtime.dispose();}
