import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guitarPreviewGeometry} from './mode-appearance.mjs';
import {createHighway} from '../wuffhero/highway.mjs';

test('WuffHero 4K and 5K previews hold each lane and track height constant',()=>{
  const a=guitarPreviewGeometry(4), b=guitarPreviewGeometry(5);
  assert.equal(b.width/a.width,1.25);
  assert.equal(a.height,b.height);
  for(const view of ['2d','perspective']){
    const four=createHighway(a.width,a.height,4,view,true);
    const five=createHighway(b.width,b.height,5,view,true);
    for(const depth of [.15,.55,1]){
      assert.ok(Math.abs(four.widthAt(depth)-five.widthAt(depth))<.001);
      assert.equal(four.lane(0,depth)[1],five.lane(0,depth)[1]);
    }
  }
});
