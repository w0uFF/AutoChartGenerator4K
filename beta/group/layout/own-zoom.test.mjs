import test from "node:test";
import assert from "node:assert/strict";
import {normalizeGroupHighwayZoom,partyBoardGeometry} from "./geometry.mjs";

test("group own zoom has an independent 80–200 range with compact 100 default",()=>{
  assert.deepEqual([undefined,NaN,Infinity,"80",60,95.3,136,250].map(normalizeGroupHighwayZoom),[100,100,100,100,80,95,136,200]);
});

test("200% preserves old geometry, 100% is compact, peers/dogs stay put at 2–4",()=>{
  let desktopEvidence=0,compactEvidence=0;
  for(const [width,height] of [[320,568],[390,844],[740,390],[810,430],[1024,768],[1366,668],[1600,900],[2560,1440]])
  for(const direction of ["left","right","up","down","perspective"])
  for(const count of [2,3,4])
  for(let localIndex=0;localIndex<count;localIndex++)
  for(const opponentZoom of [80,100,110]){
    const opts={width,height,direction,count,localIndex,wide:true,opponentZoom};
    const baseline=partyBoardGeometry(opts), full=partyBoardGeometry({...opts,localZoom:200});
    assert.deepEqual(full,baseline,"Absent geometry key leaves older recordings alone");
    const local=baseline.boards[localIndex];
    const horizontal=direction==="left"||direction==="right", scale=horizontal?"height":"width", axis=horizontal?"y":"x";
    let previousLocal;
    for(const localZoom of [80,90,100,150,200]){
      const current=partyBoardGeometry({...opts,localZoom});
      const own=current.boards[localIndex], peers=current.boards.filter(b=>b.seat!==localIndex);
      assert.deepEqual(peers,baseline.boards.filter(b=>b.seat!==localIndex));
      assert.deepEqual(current.companions,baseline.companions);
      assert.ok(Math.abs((local[axis]+local[scale]/2) - (own[axis]+own[scale]/2)) <= .5);
      assert.equal(own[horizontal?"width":"height"],local[horizontal?"width":"height"]);
      assert.equal(own[horizontal?"x":"y"],local[horizontal?"x":"y"],"Keep the timing axis stable");
      assert.ok(own[scale]<=local[scale]);
      if(previousLocal!==undefined)assert.ok(own[scale]>=previousLocal);
      if(!horizontal) assert.ok(own.width>Math.max(...peers.map(p=>p.width)));
      assert.ok(own.width*own.height >= Math.max(...peers.map(p=>p.width*p.height)));
      if(localZoom===100&&own[scale]<local[scale]&&width>=1300)desktopEvidence++;
      if(localZoom===100&&own[scale]<local[scale]&&width<800)compactEvidence++;
      for(const peer of peers){
        assert.ok(peer.x+peer.width<=own.x||own.x+own.width<=peer.x||peer.y+peer.height+peer.labelHeight<=own.y||own.y+own.height+own.labelHeight<=peer.y);
      }
      previousLocal=own[scale];
    }
  }
  assert.ok(desktopEvidence>0&&compactEvidence>0);
});
