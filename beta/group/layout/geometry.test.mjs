import assert from "node:assert/strict";
import { partyBoardGeometry, DOG_ASPECT } from "./geometry.mjs";

const viewports = [[1920,970],[1440,810],[820,660],[390,711],[740,325],[360,630],[320,460],[320,248]];
const directions = ["down","up","left","right","perspective"];
function overlap(a,b) { return a.x < b.x+b.width && a.x+a.width > b.x && a.y < b.y+b.height && a.y+a.height > b.y; }

let variants=0;
for (const [width,height] of viewports) for (const direction of directions) {
  let prev;
  for (const count of [2,3,4]) {
    const input={width,height,count,direction};
    for (let localIndex=0;localIndex<count;localIndex++) {
      const layout=partyBoardGeometry({...input,localIndex});
      const local=layout.boards[localIndex], peers=layout.boards.filter(board=>board!==local);
      assert.equal(layout.boards.length,count);
      assert.equal(layout.dogScale,count===2?1:count===3?.91:.83);
      const note=JSON.stringify({...input,localIndex,layout});
      assert.ok(Math.abs((local.x + local.width/2) - width/2)<=.5,note);
      assert.ok(peers.every(board => board.width < local.width && board.height <= local.height+1),note);
      assert.ok(peers.every(board => board.width >= 72 && board.height >=44),note);
      assert.ok(peers.every(board => board.width===peers[0].width && board.height===peers[0].height),note);
      const sorted = [...peers].sort((a,b)=>a.y-b.y||a.x-b.x);
      assert.deepEqual(sorted.map(board=>board.seat),peers.map(board=>board.seat));
      if (layout.arrangement==="sides") {
        assert.ok(peers.every(board=>local.y<=board.y && (board.x < local.x || board.x > local.x+local.width)),note);
        const focus = direction === "perspective" ? 2.08 : 1.76;
        assert.ok(local.width/peers[0].width <= focus && local.width/peers[0].width >= focus-.025,note);
        const remoteFraction = direction === "perspective" ? (width < 520 || height < 410 ? .8 : .72) : (width < 520 || height < 410 ? .87 : .81);
        assert.equal(peers[0].height, Math.floor(local.height * remoteFraction), note);
      } else {
        assert.ok(peers.every(board=>board.y>=local.y+local.labelHeight+local.height),note);
        assert.ok(local.width/peers[0].width >= 1.3, note);
      }
      const boxes=layout.boards.map(b=>({...b,height:b.height+b.labelHeight}));
      const dogs=layout.companions.map(d=>({...d,height:d.height+d.plateHeight}));
      assert.deepEqual(layout.boards.map(x=>x.seat),Array.from({length:count},(_,i)=>i));
      for (const [i,a] of [...boxes,...dogs].entries()) {
        assert.ok(a.x>=0&&a.y>=0&&a.x+a.width<=width&&a.y+a.height<=height,note);
        for (const b of [...boxes,...dogs].slice(i+1)) assert.ok(!overlap(a,b),note);
      }
      if (dogs.length) {
        assert.equal(dogs.length,count,note);
        assert.ok(dogs.every(d=>d.x>=local.x && d.x+d.width<=local.x+local.width && d.y+d.height<=local.y),note);
        assert.ok(dogs.every((d,i)=>i===0||d.x>dogs[i-1].x+dogs[i-1].width),note);
        if (layout.arrangement==="sides") assert.deepEqual(dogs.map(d=>d.seat),[...layout.boards].sort((a,b)=>a.x-b.x).map(b=>b.seat),note);
      }
      for (const dog of layout.companions) assert.ok(Math.abs(dog.width/dog.height-DOG_ASPECT)<1e-8);
      assert.equal(partyBoardGeometry({...input,localIndex,dogs:false}).companions.length,0);
      variants++;
    }
    const layout = partyBoardGeometry(input);
    if(prev?.companions.length&&layout.companions.length)assert.ok(layout.companions[0].width<=prev.companions[0].width,JSON.stringify({input,layout,prev}));
    prev=layout;
  }
}
assert.throws(()=>partyBoardGeometry({width:1280,height:700,count:4,direction:"up",localIndex:4}),RangeError);
console.log("PASS geometry ·",variants,"size/count/direction/seat combinations plus dogs-off checks");
