import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directionalMenuTarget,makeMenuRepeat,menuGamepadActions} from '../src/gamepad-menu.js';

test('standard D-pad, south/east buttons and left-stick hysteresis, not arbitrary raw layouts',()=>{
 const pad={mapping:'standard',buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,0]};
 pad.buttons[14].pressed=true;pad.buttons[0].pressed=true;
 assert.deepEqual(menuGamepadActions(pad),['left','confirm']);
 pad.buttons[14].pressed=false;pad.buttons[0].pressed=false;pad.buttons[1].pressed=true;pad.axes[1]=.55;
 assert.deepEqual(menuGamepadActions(pad),['back']);
 assert.deepEqual(menuGamepadActions(pad,'down'),['down','back']);
 pad.axes[1]=.82;pad.buttons[1].pressed=false;
 assert.deepEqual(menuGamepadActions(pad),['down']);
 assert.deepEqual(menuGamepadActions({...pad,mapping:''}),[]);
});

test('direction holds repeat but confirm/back can only hit once until released',()=>{
 const repeat=makeMenuRepeat({delay:300,interval:100});
 assert.deepEqual(repeat.update('pad',['down','confirm'],0),['down','confirm']);
 assert.deepEqual(repeat.update('pad',['down','confirm'],200),[]);
 assert.deepEqual(repeat.update('pad',['down','confirm'],300),['down']);
 assert.deepEqual(repeat.update('pad',['down','confirm'],380),[]);
 assert.deepEqual(repeat.update('pad',['down','confirm'],400),['down']);
 assert.deepEqual(repeat.update('pad',[],410),[]);
 assert.deepEqual(repeat.update('pad',['back'],450),['back']);
 assert.deepEqual(repeat.update('pad',['back'],1500),[]);
 repeat.clear();
 assert.deepEqual(repeat.update('pad',['confirm'],1510,{seed:true}),[]);
 assert.deepEqual(repeat.update('pad',['confirm'],2700),[]);
});

test('directional selection prefers controls in the same row or column',()=>{
 const item=(target,x,y)=>({target,rect:{x,y,width:75,height:38}});
 const anchor=item('center',200,200).rect;
 const candidates=[item('diagonal',245,292),item('right',310,205),item('left',90,205),item('down',198,305)];
 assert.equal(directionalMenuTarget(anchor,candidates,'right'),'right');
 assert.equal(directionalMenuTarget(anchor,candidates,'down'),'down');
 assert.equal(directionalMenuTarget(anchor,candidates,'left'),'left');
 assert.equal(directionalMenuTarget(anchor,candidates,'up'),null);
});
