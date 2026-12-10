import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGuitarScoring,markPowerPhrases} from './scoring.mjs';
import {createGuitarSession} from './engine.mjs';

const gem=(t,power,edge='')=>({t,frets:[0],kind:'strum',...(power?{power,powerStart:edge==='first',powerEnd:edge==='last'}:{})});
function fill(s){for(let i=1;i<=2;i++){s.hit(gem(i,i,'first'));s.hit(gem(i+.2,i,'last'));}}
test('a ten-gem streak adds a multiplier step, and chords count per fret not per combo',()=>{
  const s=createGuitarScoring();
  for(let i=0;i<9;i++)s.hit(gem(i));
  assert.equal(s.state().multiplier,1);
  s.hit({frets:[0,1]});
  assert.equal(s.state().score,650);
  assert.equal(s.state().streak,10);
  assert.equal(s.state().multiplier,2);
  for(let i=0;i<40;i++)s.hit(gem(i+10));
  assert.equal(s.state().multiplier,4);
});
test('boost requires half charge, doubles the live multiplier, and drains in four bars at half charge',()=>{
  const s=createGuitarScoring(120);
  s.advance(0);
  assert.equal(s.boost(),false);
  fill(s);
  for(let i=0;i<6;i++)s.hit(gem(i));
  assert.equal(s.state().baseMultiplier,2);
  assert.equal(s.boost(),true);
  assert.equal(s.state().multiplier,4);
  s.miss(gem(0));
  assert.equal(s.state().multiplier,2);
  for(let i=0;i<30;i++)s.hit(gem(i));
  assert.equal(s.state().multiplier,8);
  s.advance(7.99);
  assert.equal(s.state().boostActive,true);
  s.advance(8);
  assert.equal(s.state().boostActive,false);
  assert.equal(s.state().multiplier,4);
});
test('miss or overstrum inside a power phrase forfeits that phrase',()=>{
  for(const failure of ['miss','overstrum']){
    const s=createGuitarScoring();
    s.hit(gem(1,1,'first'));
    s[failure](gem(1.25,1));
    s.hit(gem(1.5,1,'last'));
    assert.equal(s.state().charge,0,failure);
  }
  const s=createGuitarScoring();
  const first=gem(1,1,'first');
  s.overstrum(first);s.hit(first);s.hit(gem(2,1,'last'));
  assert.equal(s.state().charge,0);
});
test('whammy only charges during a marked sustain and held chord ticks do not multiply by fret count',()=>{
  const note={...gem(1,1,'last'),frets:[0,1],end:2};
  for(const marked of [false,true]){
    const s=createGuitarScoring(120);
    const hold=marked?note:{...note,power:undefined};
    s.advance(1);s.hit(hold);s.whammy(1);s.advance(2,hold);
    assert.equal(s.state().score,150);
    assert.ok(marked?s.state().charge>.25:s.state().charge===0);
  }
});
test('running guitar session awards power, doubles the next hit, and keeps audio-clock timing',()=>{
  const notes=[gem(1,1,'first'),gem(1.25,1,'last'),gem(2,2,'first'),gem(2.25,2,'last'),gem(3)];
  const s=createGuitarSession({notes,frets:4,bpm:120});
  s.fret(0,true,1);
  for(const note of notes.slice(0,4))s.strum(note.t);
  assert.equal(s.state().charge,.5);
  assert.equal(s.boost(2.3),true);
  s.strum(3);
  assert.equal(s.state().score,300);
  assert.equal(s.state().multiplier,2);
});
test('generated power phrases are contiguous, bracketed and separated',()=>{
  const a=markPowerPhrases(Array.from({length:160},(_,i)=>gem(i*.45)),120);
  const groups=new Map();
  a.forEach((note,index)=>{if(note.power)groups.set(note.power,[...(groups.get(note.power)??[]),[index,note]]);});
  assert.ok(groups.size>2);
  for(const list of groups.values()){
    assert.ok(list.length>=4);
    assert.ok(list[0][1].powerStart);
    assert.ok(list.at(-1)[1].powerEnd);
    assert.equal(list.at(-1)[0]-list[0][0]+1,list.length);
  }
});
