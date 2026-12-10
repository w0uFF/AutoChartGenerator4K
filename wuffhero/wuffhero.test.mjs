import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {generateGuitarChart} from './chart.mjs';
import {createGuitarSession,matchesFrets} from './engine.mjs';

const song = name => JSON.parse(readFileSync(new URL('../assets/charts/'+name+'.json',import.meta.url)));
test('built-in charts support all eight fret-count and difficulty combinations',()=>{
  for (const name of ['dog-force','dog-good-dog','mon-petit']) {
    const source=song(name);
    for(const frets of [4,5]) {
      let size=0;
      for(const difficulty of ['easy','normal','hard','expert']) {
        const {notes}=generateGuitarChart(source,{frets,difficulty});
        assert.ok(notes.length>size,name+' '+difficulty);
        size=notes.length;
        const onsets=new Set(source[difficulty].notes.map(n=>n.t));
        notes.forEach((n,i)=>{
          assert.ok(onsets.has(n.t));
          assert.ok(n.frets.every(f=>f>=0&&f<frets));
          assert.equal(new Set(n.frets).size,n.frets.length);
          if(n.end) assert.ok(n.end>n.t&&n.end<(notes[i+1]?.t??Infinity));
          if(i) assert.ok(notes[i-1].t<n.t);
          if(difficulty==='easy') assert.equal(n.kind,'strum');
        });
      }
    }
  }
});
test('5-fret Easy introduces sparse isolated orange notes without editing source',()=>{
  const charts=song('dog-force');
  const frozen=JSON.stringify(charts);
  const a=generateGuitarChart(charts,{frets:5,difficulty:'easy'}).notes;
  const times=[];
  a.forEach((note,i)=>{
    if(!note.frets.includes(4))return;
    times.push(note.t);
    assert.deepEqual(note.frets,[4]);
    assert.ok(note.t-a[i-1].t>=.60);
    assert.ok((a[i+1]?.t??charts.easy.duration)-note.t>=.60);
  });
  assert.ok(times.length>1&&times.length<a.length*.10);
  assert.equal(JSON.stringify(charts),frozen);
});
test('single notes allow lower anchors, while chords and opens need exact holds',()=>{
  assert.equal(matchesFrets([2],0b00101),true);
  assert.equal(matchesFrets([2],0b10101),false);
  assert.equal(matchesFrets([1,3],0b01011),false);
  assert.equal(matchesFrets([1,3],0b01010),true);
  assert.equal(matchesFrets([],1),false);
});
function fixture(notes) {
  const events=[];
  const session=createGuitarSession({notes,frets:5},{onEvent:e=>events.push(e.type)});
  return {session,events};
}
test('fret alone never registers a strum note; strum accepts the held chord only once',()=>{
  const {session:s,events}=fixture([{t:1,frets:[1,3],kind:'strum'}]);
  s.fret(1,true,.95); s.fret(3,true,1);
  assert.deepEqual(events,[]);
  s.strum(1.02); s.strum(1.03);
  assert.deepEqual(events,['hit','overstrum']);
});
test('HOPO requires combo, overstrum breaks it, and taps do not require it',()=>{
  const {session:s,events}=fixture([
    {t:1,frets:[0],kind:'strum'}, {t:1.2,frets:[1],kind:'hopo'},
    {t:1.4,frets:[2],kind:'hopo'}, {t:1.6,frets:[3],kind:'tap'}]);
  s.fret(0,true,1); s.strum(1);
  s.fret(1,true,1.2); s.strum(1.25);
  s.fret(2,true,1.4);
  assert.equal(s.state().hits,2);
  s.fret(3,true,1.6);
  assert.deepEqual(events,['hit','hit','overstrum','miss','hit']);
});
test('sustain release is distinct from a missed head; an open only hits without frets',()=>{
  const {session:s,events}=fixture([{t:1,frets:[0],kind:'strum',end:1.5},{t:2,frets:[],kind:'strum'}]);
  s.fret(0,true,1); s.strum(1); s.fret(0,false,1.3);
  s.fret(0,true,1.9); s.strum(2); s.fret(0,false,2); s.strum(2.02);
  assert.deepEqual(events,['hit','sustain-release','overstrum','hit']);
});
test('fast adjacent notes never award two hits from one input',()=>{
  const {session:s}=fixture([{t:1,frets:[0],kind:'strum'},{t:1.09,frets:[0],kind:'strum'}]);
  s.fret(0,true,.98);s.strum(1.065);
  assert.equal(s.state().hits,1);
  s.strum(1.09);
  assert.equal(s.state().hits,2);
});

test('controller strum reacts to edges, arms from neutral and handles disconnect',async()=>{
  const {createGuitarInput}=await import('./controller.mjs');
  const b=index=>({kind:'button',index});
  const input=createGuitarInput({frets:[b(0),b(1),b(2),b(3)],strum:[b(4),b(5)]});
  const f=(...on)=>input({buttons:Array.from({length:6},(_,i)=>on.includes(i)),axes:[]});
  assert.deepEqual(f(3,4),{mask:0,strum:false});
  assert.deepEqual(f(),{mask:0,strum:false});
  assert.deepEqual(f(3,4),{mask:8,strum:true});
  assert.deepEqual(f(3,4),{mask:8,strum:false});
  assert.deepEqual(f(3,5),{mask:8,strum:true});
  assert.deepEqual(input(null),{mask:0,strum:false});
  assert.deepEqual(f(3,5),{mask:0,strum:false});
});
test('controller mapping recognizes opposing axes and rejects duplicate sides',async()=>{
  const {active,findControl,sameControl}=await import('./controller.mjs');
  const neutral={buttons:[false,false],axes:[0]};
  assert.equal(findControl(neutral,{buttons:[true,true],axes:[0]}),null);
  const a=findControl(neutral,{buttons:[false,false],axes:[-1]});
  const b=findControl(neutral,{buttons:[false,false],axes:[1]});
  assert.equal(sameControl(a,b),false);
  assert.equal(active(a,{buttons:[],axes:[0]}),false);
  assert.equal(active(a,{buttons:[],axes:[-1]}),true);
});

test('WuffHero reuses the WuffBeat camera and supports a fully parallel 2D highway',async()=>{
  const {createHighway,highwaySettings}=await import('./highway.mjs');
  const {projectedPlayfield}=await import('../runtime/stage-camera.mjs');
  assert.equal(highwaySettings(undefined),'perspective');
  const old=projectedPlayfield(640,760,'perspective');
  for(const count of [4,5]){
    const perspective=createHighway(640,760,count);
    assert.deepEqual(perspective.lane(count-1,1),old.project((count-.5)/count,1));
    assert.ok(perspective.widthAt(0)<perspective.widthAt(1)*.35);
    const flat=createHighway(640,760,count,'2d');
    assert.equal(flat.widthAt(0),flat.widthAt(1));
    assert.equal(flat.lane(0,0)[0],flat.lane(0,1)[0]);
  }
});

test('legacy 4K keyboard and guitar bindings migrate without moving strum or pause',async()=>{
  const {keyboardDefaults,sharedKeyboard,sharedPad}=await import('./bindings.mjs');
  const {sameControl}=await import('./controller.mjs');
  const old=keyboardDefaults(4).slice(0,7);
  old[0]={code:'KeyG',label:'G'};
  old[4]={code:'KeyZ',label:'Z'};
  const keyboard=sharedKeyboard({'keys:4':old});
  assert.equal(keyboard.length,10);
  assert.notEqual(keyboard[4].code,'KeyG');
  assert.equal(keyboard[5].code,'KeyZ');
  assert.equal(keyboard[7].code,'Escape');
  const pad=Array.from({length:7},(_,index)=>({kind:'button',index}));
  const next=sharedPad({'pad:4:Mock':pad},'Mock',sameControl);
  assert.deepEqual(next,[...pad.slice(0,4),null,...pad.slice(4),null,null]);
});
test('existing 5K bindings take precedence; vacant slots borrow compatible 4K controls',async()=>{
  const {sharedPad}=await import('./bindings.mjs');
  const {sameControl}=await import('./controller.mjs');
  const four=Array.from({length:7},(_,index)=>({kind:"button",index}));
  const five=[null,four[0],null,null,{kind:"button",index:8},null,null,null];
  assert.deepEqual(sharedPad({"pad:4:Mock":four,"pad:5:Mock":five},"Mock",sameControl),
    [null,four[0],four[2],four[3],five[4],four[4],four[5],four[6],null,null]);
});
