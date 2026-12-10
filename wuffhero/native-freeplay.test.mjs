import test from 'node:test';
import assert from 'node:assert/strict';
import {createHighway} from './highway.mjs';
import {guitarGameChart,strumFrets} from './freeplay-run.mjs';

test('an expanded 5K deck preserves 4K lane width and adds a right lane at equal height',()=>{
  for(const view of ['2d','perspective']){
    const four=createHighway(560,640,4,view,true);
    const five=createHighway(700,640,5,view,true);
    for(const depth of [.15,.55,1]){
      assert.ok(Math.abs(four.widthAt(depth)-five.widthAt(depth))<.001);
      assert.equal(four.lane(0,depth)[1],five.lane(0,depth)[1]);
      assert.ok(five.lane(4,depth)[0]>five.lane(3,depth)[0]);
    }
    assert.equal(five.frame.w,four.frame.w*1.25);
  }
});
test('library guitar charts are independent of their 4K mania source',()=>{
  const base={bpm:120,duration:12,notes:[{t:1,lane:0},{t:2,lane:1},{t:3,lane:2}]};
  const track={charts:{hard:base}};
  const source=structuredClone(track);
  assert.equal(guitarGameChart(track,'hard',4).frets,4);
  assert.equal(guitarGameChart(track,'hard','5').frets,5);
  assert.equal(strumFrets('unknown'),4);
  assert.deepEqual(track,source);
});
