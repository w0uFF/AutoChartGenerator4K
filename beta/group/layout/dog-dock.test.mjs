import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDogDock, placeDogDock } from './dog-dock.mjs';
test('old settings and malformed coordinates keep legacy placement',()=>{
  assert.equal(normalizeDogDock(),null);assert.equal(normalizeDogDock({x:NaN,y:0}),null);
  assert.deepEqual(normalizeDogDock({x:120,y:-5,size:700,turn:180}),{x:100,y:0,size:175,turn:180});
  assert.equal(placeDogDock([],320,480,{x:50,y:0}),null);
});
test('preserves tile order, angle, aspect and scales to viewport without clipping',()=>{
  const strips=Array.from({length:4},(_,i)=>({seat:i,x:i*62,y:0,width:54,height:68,plateHeight:18}));
  for(const width of [240,390,800,1920])for(const height of [212,320,720])for(const turn of [0,90,180,270])for(const x of [0,50,100])for(const y of [0,50,100]){
    const p=placeDogDock(strips,width,height,{x,y,size:175,turn});
    assert.ok(p.x>=6&&p.y>=6&&p.x+p.width<=width-5.999&&p.y+p.height<=height-5.999);
    assert.deepEqual(p.tiles.map(t=>t.seat),[0,1,2,3]);
    const cos=Math.round(Math.cos(turn*Math.PI/180)),sin=Math.round(Math.sin(turn*Math.PI/180));
    for(const t of p.tiles){
      assert.ok(Math.abs(t.width/t.height-54/68)<1e-8);
      assert.equal(t.turn,turn);
      for(const rx of [-t.width/2,t.width/2])for(const ry of [-t.height/2,t.height/2+t.plateHeight]){
        const px=t.x+t.width/2+cos*rx-sin*ry,py=t.y+t.height/2+sin*rx+cos*ry;
        assert.ok(px>=5.999&&py>=5.999&&px<=width-5.999&&py<=height-5.999);
      }
    }
  }
});
