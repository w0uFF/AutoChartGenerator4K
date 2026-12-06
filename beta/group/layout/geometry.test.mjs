import assert from "node:assert/strict";
import { partyBoardGeometry, DOG_ASPECT } from "./geometry.mjs";
const viewports=[[1440,810],[390,711],[740,325],[360,630],[320,460]];
const directions=["down","up","left","right","perspective"];
function overlap(a,b) { return a.x < b.x+b.width && a.x+a.width > b.x && a.y < b.y+b.height && a.y+a.height > b.y; }
for (const [width,height] of viewports) for (const direction of directions) {
  let prev;
  for (const count of [2,3,4]) {
    const input={width,height,count,direction};
    const layout=partyBoardGeometry(input);
    assert.equal(layout.boards.length,count);
    assert.equal(layout.dogScale,count===2?1:count===3?.8:.65);
    const boxes=layout.boards.map(b=>({...b,height:b.height+b.labelHeight}));
    const dogs=layout.companions.map(d=>({...d,height:d.height+d.plateHeight}));
    assert.ok(layout.trackWidth>=72 && layout.trackHeight>=44,JSON.stringify(input));
    assert.deepEqual(layout.boards.map(x=>x.seat),Array.from({length:count},(_,i)=>i));
    for (const [i,a] of [...boxes,...dogs].entries()) {
      assert.ok(a.x>=0&&a.y>=0&&a.x+a.width<=width&&a.y+a.height<=height,JSON.stringify({input,a,layout}));
      for(const b of [...boxes,...dogs].slice(i+1)) assert.ok(!overlap(a,b),JSON.stringify({input,a,b,layout}));
    }
    for (const dog of layout.companions) assert.ok(Math.abs(dog.width/dog.height-DOG_ASPECT)<1e-8);
    if(prev?.companions.length&&layout.companions.length)assert.ok(layout.companions[0].width<=prev.companions[0].width,JSON.stringify({input,layout,prev}));
    prev=layout;
    assert.equal(partyBoardGeometry({...input,dogs:false}).companions.length,0);
  }
}
console.log("PASS geometry · 75 combinations plus dogs-off checks");
