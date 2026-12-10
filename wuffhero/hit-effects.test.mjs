import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGuitarSession} from './engine.mjs';
import {hitSplashOpacity} from '../runtime/stage-hit-effects.mjs';

test('same 180 ms splash as Wuffmania4K',()=>{
  assert.equal(hitSplashOpacity(-Infinity,0),0);
  assert.equal(hitSplashOpacity(0,0),1);
  assert.equal(hitSplashOpacity(0,.09),.5);
  assert.equal(hitSplashOpacity(0,.18),0);
});
test('successful chord flashes only its actual receivers including orange',()=>{
  const s=createGuitarSession({frets:5,notes:[{t:1,frets:[1,4],kind:'strum'}]});
  s.setFrets(18,.94);
  assert.equal(s.hitOpacity(4,1),0);
  s.strum(1);
  assert.equal(s.hitOpacity(1,1),1);
  assert.equal(s.hitOpacity(4,1),1);
  assert.equal(s.hitOpacity(2,1),0);
  assert.equal(s.hitOpacity(4,1.19),0);
  assert.equal(s.state().score,100);
});
test('wrong strum and missed note never flash',()=>{
  const s=createGuitarSession({frets:4,notes:[{t:1,frets:[2],kind:'strum'}]});
  s.strum(1);s.advance(1.2);
  assert.equal(s.hitOpacity(2,1.2),0);
  assert.equal(s.openHitOpacity(1.2),0);
});
test('an open strum lights the line rather than pretending all frets were hit',()=>{
  const s=createGuitarSession({frets:4,notes:[{t:1,frets:[],kind:'strum'}]});
  s.strum(1);
  assert.ok(s.openHitOpacity(1.1)>0);
  for(let i=0;i<4;i++)assert.equal(s.hitOpacity(i,1.1),0);
});
test('accepted tap and HOPO light on fret transitions without strumming',()=>{
  const s=createGuitarSession({frets:4,notes:[{t:1,frets:[0],kind:'tap'},{t:1.2,frets:[1],kind:'hopo'}]});
  s.fret(0,true,1);
  s.fret(1,true,1.2);
  assert.equal(s.hitOpacity(0,1.1)>.4,true);
  assert.equal(s.hitOpacity(1,1.2),1);
  assert.equal(s.state().hits,2);
});

test('countdown frets light without a judgment and cannot auto-hit a tap at GO',()=>{
  const events=[];
  const s=createGuitarSession({frets:5,notes:[{t:.05,frets:[4],kind:'tap'}]}, {onEvent:e=>events.push(e.type)});
  s.previewFrets(16);
  assert.equal(s.state().held,16);
  assert.equal(s.state().score,0);
  assert.equal(s.hitOpacity(4,0),0);
  assert.deepEqual(events,[]);
  s.advance(0);
  s.setFrets(16,.05);
  assert.equal(s.state().hits,0);
  s.previewFrets(0);
  assert.equal(s.state().held,16);
  s.fret(4,false,.06);
  s.fret(4,true,.07);
  assert.equal(s.state().hits,1);
  assert.deepEqual(events,['hit']);
});
