import test from "node:test";
import assert from "node:assert/strict";
import {highwayReadAhead} from "../runtime/highway-read-ahead-855.mjs";
import {partyBoardGeometry} from "../beta/group/layout/geometry.mjs";

test("zoom out reveals more time without modifying the saved setting; neutral view stays identical",()=>{
  const seconds=1.55;
  assert.equal(highwayReadAhead(seconds,200,true),seconds);
  assert.equal(highwayReadAhead(seconds,100,false),seconds);
  assert.ok(highwayReadAhead(seconds,80,true)>highwayReadAhead(seconds,100,true));
  assert.ok(highwayReadAhead(seconds,100,true)>highwayReadAhead(seconds,200,true));
  assert.ok(highwayReadAhead(seconds,65,false)>seconds);
  assert.ok(highwayReadAhead(seconds,120,false)<seconds);
  assert.equal(highwayReadAhead(3,80,true),4.5);
  assert.equal(highwayReadAhead(seconds,undefined,true),seconds);
});

test("Perspective downsizing exposes the original span for depth without changing the timing-axis rectangle or peers",()=>{
  for(const [width,height] of [[320,568],[1280,720],[2560,1440]])
  for(const count of [2,3,4]){
    const opts={width,height,count,wide:true,direction:"perspective",opponentZoom:110};
    const near=partyBoardGeometry({...opts,localZoom:200}),far=partyBoardGeometry({...opts,localZoom:80});
    assert.deepEqual(near,partyBoardGeometry(opts));
    const [max]=near.boards,[own]=far.boards;
    if(own.width<max.width) assert.equal(own.referenceWidth,max.width);
    assert.equal(own.y,max.y);
    assert.equal(own.height,max.height);
    assert.deepEqual(far.boards.slice(1),near.boards.slice(1));
  }
});
