import test from 'node:test';
import assert from 'node:assert/strict';
import {partyBoardGeometry} from '../beta/group/layout/geometry.mjs';

test('physical nameplate fits above every default local rail while keeping historical rail framing',()=>{
 for(const width of [320,393,520,790,1024,1440,1920])
 for(const height of [212,320,405,540,680,820])
 for(const count of [2,3,4])
 for(const direction of ["down","up","left","right","perspective"]){
   for(const localIndex of [0,count-1]){
     const opts={width,height,count,direction,localIndex,dogs:true,dogSize:100};
     const geometry=partyBoardGeometry(opts);
     const legacy=partyBoardGeometry({...opts,safeDogNames:false});
     assert.deepEqual(geometry.boards,legacy.boards,"dog clearance must not affect any notes or played lanes");
     if(geometry.companions.length)assert.deepEqual(geometry.dogStrip,legacy.dogStrip);
     const headTop=geometry.boards[localIndex].y;
     for(const tile of geometry.companions){
       assert.equal(tile.plateHeight,tile.nameplateHeight+tile.nameplateGap);
       assert.ok(headTop-tile.y-tile.height-tile.plateHeight>=11.9,JSON.stringify({opts,headTop,tile}));
     }
   }
 }
});
