import {test} from "node:test";
import assert from "node:assert/strict";
import {cleanBuild,compareBuild,lobbyBuildStatus,publishedLobbyBuild} from "./lobby-build.mjs";
const doc=text=>({querySelector:()=>({textContent:text})});
test("compares numeric version components and rejects invalid values",()=>{
 assert.equal(compareBuild("7.100","7.99"),1);
 assert.equal(compareBuild("8.0","7.999"),1);
 assert.equal(cleanBuild("7.95 Beta"),null);
 assert.equal(cleanBuild("<img>"),null);
});
test("identifies older and unknown connected peers separately",()=>{
 const r=lobbyBuildStatus([
  {name:"fresh",build:"7.95",connected:true},{name:"old",build:"7.94",connected:true},
  {name:"legacy",build:null,connected:true},{name:"offline",build:"7.92",connected:false}
 ]);
 assert.equal(r.latest,"7.95");
 assert.deepEqual(r.older.map(x=>x.name),["old"]);
 assert.deepEqual(r.unknown.map(x=>x.name),["legacy"]);
});
test("fetches the uncached home page without sending the invitation",async()=>{
 const build=await publishedLobbyBuild("https://wuffbeat.org/invite/#group=PRIVATE",{
  request:async(url,options)=>{
   assert.equal(url.pathname,"/");assert.equal(url.hash,"");
   assert.ok(url.searchParams.has("wbLobbyCheck"));
   assert.equal(options.cache,"no-store");assert.equal(options.credentials,"omit");
   return {ok:true,text:async()=>"raw"};
  },parse:()=>doc("v7.95 Beta")
 });
 assert.equal(build,"7.95");
 assert.equal(await publishedLobbyBuild("https://wuffbeat.org/",{request:async()=>{throw Error("offline");}}),null);
});
