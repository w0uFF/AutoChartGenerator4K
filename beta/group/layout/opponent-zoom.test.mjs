import test from "node:test";
import assert from "node:assert/strict";
import {normalizeOpponentHighwayZoom,partyBoardGeometry} from "./geometry.mjs";

test("opponent zoom has a safe default and clamps finite values",()=>{
  assert.deepEqual([undefined,NaN,Infinity,"80",60,95.3,136].map(normalizeOpponentHighwayZoom),[100,100,100,100,80,95,110]);
});

test("only opponent lanes change and physical gutters survive 2–4 lanes",()=>{
  let grew=0,shrunk=0;
  for(const [width,height] of [[320,568],[390,844],[740,390],[810,430],[1024,768],[1600,900],[2560,1440]])
  for(const direction of ["left","right","up","down","perspective"])
  for(const count of [2,3,4])
  for(let localIndex=0;localIndex<count;localIndex++)
  for(const wide of [false,true]){
    const opts={width,height,direction,count,localIndex,wide};
    const base=partyBoardGeometry(opts),local=base.boards[localIndex];
    assert.deepEqual(partyBoardGeometry({...opts,opponentZoom:100}),base);
    for(const opponentZoom of [80,95,105,110]){
      const current=partyBoardGeometry({...opts,opponentZoom});
      assert.deepEqual(current.boards[localIndex],local);
      for(const peer of current.boards.filter(b=>b.seat!==localIndex)){
        const original=base.boards[peer.seat];
        assert.ok(peer.x>=0&&peer.x+peer.width<=current.width);
        assert.ok(peer.y+peer.height+peer.labelHeight<=current.height);
        assert.ok(peer.width<local.width);
        if(peer.width>original.width)grew++;
        if(peer.width<original.width)shrunk++;
        for(const other of current.boards.filter(b=>b.seat!==peer.seat)) {
          assert.ok(peer.x+peer.width<=other.x || other.x+other.width<=peer.x || peer.y+peer.height+peer.labelHeight<=other.y || other.y+other.height+other.labelHeight<=peer.y);
        }
      }
      if(current.arrangement==="sides"&&count>=3){
        const left=current.boards.filter(b=>b.x<local.x),right=current.boards.filter(b=>b.x>local.x);
        assert.equal(local.x-Math.max(...left.map(b=>b.x+b.width)),Math.min(...right.map(b=>b.x))-local.x-local.width);
      }
    }
  }
  assert.ok(grew>0&&shrunk>0);
});
