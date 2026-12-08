import test from "node:test";
import assert from "node:assert/strict";
import {createCoopLobbyMusic} from "./coop-lobby-music.mjs";

const owned = "a".repeat(64), privateTrack = "b".repeat(64);
const builtIn = "official:starter";
function room(count, {random=()=>.99, until=0}={}) {
  const members=Array.from({length:count},(_,seat)=>({seat,id:"player-"+seat,connected:true}));
  const view={mode:"coop",phase:"lobby",members};
  let time=until;
  const packets=[];
  const music=members.map(({seat})=>createCoopLobbyMusic({
    now:()=>time,random,send(to,packet){packets.push([seat,to,packet]);return true;}
  }));
  function tick(state=view){
    for(const [seat,player] of music.entries())player.update(state,seat);
    for(let i=0;i<2;++i){
      for(const player of music)player.tick();
      for(const [from,to,packet] of packets.splice(0))music[to].receive(from,packet);
    }
    return music.map(player=>player.key());
  }
  return {music,view,tick,advance:value=>{time+=value;}};
}
function library(player, keys, ready=true){
  player.setLibrary(new Map(keys.map(key=>[key,{title:key}])),ready);
}

for(const count of [2,3,4]){
  test(`picks a shared import for ${count} players; ignores route changes`,()=>{
    const r=room(count);
    r.music.forEach((player,i)=>library(player,i===0?[builtIn,owned,privateTrack]:[builtIn,owned]));
    assert.deepEqual(r.tick(),r.music.map(()=>owned));
    assert.deepEqual(r.tick({...r.view,track:"song-5",campaign:{collection:"route-all",index:3}}),r.music.map(()=>owned));
    assert.deepEqual(r.tick({...r.view,phase:"playing"}),r.music.map(()=>owned));
    assert.deepEqual(r.tick(),r.music.map(()=>owned));
  });
}
test("does not play an import when any player only has a different chart",()=>{
  const r=room(3);
  library(r.music[0],[builtIn,owned]);library(r.music[1],[builtIn,owned]);library(r.music[2],[builtIn,privateTrack]);
  assert.deepEqual(r.tick(),[builtIn,builtIn,builtIn]);
});
test("waits briefly for peer inventories and falls back without leaking a private import",()=>{
  const r=room(3);
  library(r.music[0],[builtIn,owned]);library(r.music[1],[builtIn,owned]);library(r.music[2],[builtIn],false);
  assert.deepEqual(r.tick(),[null,null,null]);
  r.advance(3000);
  assert.deepEqual(r.tick(),[builtIn,builtIn,builtIn]);
  library(r.music[2],[builtIn,owned]);
  assert.deepEqual(r.tick(),[owned,owned,owned]);
});
test("drops a shared import as soon as a new listener has not confirmed it",()=>{
  const r=room(2);
  r.music.forEach(player=>library(player,[builtIn,owned]));
  assert.deepEqual(r.tick(),[owned,owned]);
  r.view.members.push({seat:2,id:"new-peer",connected:false});
  assert.deepEqual(r.tick(),[null,null]);
  r.advance(3000);
  assert.deepEqual(r.tick(),[builtIn,builtIn]);
});
test("multi-packet inventories intersect completely; FFA clears the choice",()=>{
  const r=room(2,{random:()=>.999});
  const items=Array.from({length:285},(_,i)=>(i+1).toString(16).padStart(64,"0"));
  library(r.music[0],[builtIn,...items,owned]);library(r.music[1],[builtIn,...items.slice(1),owned]);
  assert.deepEqual(r.tick(),[owned,owned]);
  assert.deepEqual(r.tick({...r.view,mode:"ffa"}),[null,null]);
});

test("only the co-op lobby host can shuffle and all peers receive the new shared track",()=>{
  const r=room(3);
  const other="official:encore";
  r.music.forEach((player,i)=>library(player,i===0?[builtIn,other,owned,privateTrack]:[builtIn,other,owned]));
  assert.deepEqual(r.tick(),[owned,owned,owned]);
  assert.equal(r.music[1].canShuffle(),false);
  assert.equal(r.music[1].shuffle(),false);
  assert.equal(r.music[0].canShuffle(),true);
  assert.equal(r.music[0].shuffle(),true);
  assert.deepEqual(r.tick(),[other,other,other]);
  assert.deepEqual(r.tick({...r.view,track:"campaign-stage",campaign:{collection:"route-all",index:3}}),[other,other,other]);
  r.tick({...r.view,phase:"playing"});
  assert.equal(r.music[0].shuffle(),false);
  r.tick({...r.view,mode:"ffa"});
  assert.equal(r.music[0].shuffle(),false);
});

test("manual shuffle sticks when peer libraries finish syncing",()=>{
  const r=room(2);
  const other="official:encore";
  library(r.music[0],[builtIn,other,owned]);
  library(r.music[1],[builtIn,other,owned],false);
  r.advance(3000);
  r.tick();
  r.advance(3000);
  assert.deepEqual(r.tick(),[other,other]);
  assert.equal(r.music[0].shuffle(),true);
  assert.deepEqual(r.tick(),[builtIn,builtIn]);
  library(r.music[1],[builtIn,other,owned]);
  assert.deepEqual(r.tick(),[builtIn,builtIn]);
});

test("shuffle disabled if there is no distinct shared track",()=>{
  const r=room(2);
  library(r.music[0],[builtIn,privateTrack]);
  library(r.music[1],[builtIn]);
  assert.deepEqual(r.tick(),[builtIn,builtIn]);
  assert.equal(r.music[0].canShuffle(),false);
  assert.equal(r.music[0].shuffle(),false);
});
