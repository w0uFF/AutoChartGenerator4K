import test from 'node:test';
import assert from 'node:assert/strict';
import {partyBoardGeometry} from './geometry.mjs';
test('focus gets equal physical gutters at all desktop widths and game views, preserving legacy replays',()=>{
 let checked=0;
 for(const width of [620,740,820,980,1280,1440,1920,2560,3840])for(const height of [350,580,870,1440])for(const direction of ['down','up','left','right','perspective'])for(let count=2;count<5;count++)for(let localIndex=0;localIndex<count;localIndex++){
   const input={width,height,direction,count,localIndex,wide:true};
   const g=partyBoardGeometry(input),center=g.boards[localIndex];
   assert.ok(Math.abs(center.x+center.width/2-width/2)<=.5);
   for(const a of g.boards)assert.ok(a.x>=0&&a.x+a.width<=width&&a.y>=0&&a.y+a.height+a.labelHeight<=height);
   if(g.arrangement!=='sides'||count<3)continue;
   const left=g.boards.filter(b=>b.x<center.x).sort((a,b)=>a.x-b.x);
   const right=g.boards.filter(b=>b.x>center.x).sort((a,b)=>a.x-b.x);
   const a=center.x-left.at(-1).x-left.at(-1).width,b=right[0].x-center.x-center.width;
   assert.equal(a,b);assert.ok(a>=14);
   if(left.length>1)assert.ok(left[1].x-left[0].x-left[0].width<a);
   if(count===4){
     const old=partyBoardGeometry({...input,balancedFocus:false}),l=old.boards[localIndex];
     assert.ok(old.boards.filter(x=>x.x>l.x)[0].x-l.x-l.width>14);
   }
   checked++;
 }
 assert.ok(checked>200);
});

test('spectator dog seats and positions do not move as focus changes',()=>{
  let checked=0;
  for(const [width,height] of [[420,740],[830,640],[1366,668],[1920,970]])for(const direction of ['down','up','left','right','perspective'])for(let count=2;count<5;count++){
    const input={width,height,direction,count,fixedDogOrder:true};
    const initial=partyBoardGeometry({...input,localIndex:0}).companions;
    if(!initial.length)continue;
    assert.deepEqual(initial.map(dog=>dog.seat),Array.from({length:count},(_,i)=>i));
    for(let localIndex=1;localIndex<count;localIndex++)assert.deepEqual(partyBoardGeometry({...input,localIndex}).companions,initial);
    checked++;
  }
  assert.ok(checked>20);
});
