import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNativeChart, readNativeEvents} from '../runtime/native-chart-editor.mjs';
import {createGuitarSession} from '../wuffhero/engine.mjs';
import {validLocalTrack} from '../vr-a/local-library.mjs';

const parameters={mode:'wuffhero',level:'hard',lanes:5,bpm:140,duration:20};
test('manual guitar events reach the real strum engine',()=>{
  const chart=makeNativeChart({...parameters,events:[
    {t:1,frets:[4,0],kind:'strum',end:1.75},{t:2,frets:[3],kind:'tap'},{t:3,frets:[],kind:'strum'}
  ]});
  assert.deepEqual(chart.notes.map(n=>n.frets),[[0,4],[3],[]]);
  assert.equal(chart.notes[0].end,1.75);
  const game=createGuitarSession(chart);
  game.setFrets(17,1);
  game.strum(1);
  game.setFrets(8,2);
  game.setFrets(0,3);
  game.strum(3);
  assert.equal(game.state().hits,3);
  assert.throws(()=>makeNativeChart({...parameters,lanes:4,events:[chart.notes[0]]}),/outside/);
});

test('manual paw notes preserve hand, coordinate, arrows and chosen tier',()=>{
  const events=[{t:1,hand:0,column:3,row:1,arrow:'down-left'},{t:1,hand:1,column:0,row:2,arrow:'any'}];
  const chart=makeNativeChart({...parameters,mode:'kibble-run',level:'insane',events});
  assert.deepEqual(readNativeEvents('kibble-run',chart).map(({native,...event})=>event),events);
  assert.deepEqual(makeNativeChart({...parameters,mode:'kibble-run',level:'insane',events:readNativeEvents('kibble-run',chart)}),chart);
  assert.ok(chart[0].crossover&&chart[1].crossover&&chart[1].anyDirection);
  assert.throws(()=>makeNativeChart({...parameters,mode:'kibble-run',events:[events[0],events[0]]}),/same paw/);
  const charts=Object.fromEntries(['easy','normal','hard','expert'].map(level=>[level,{duration:20,bpm:140,notes:[]}]));
  const record={id:'vr-local-'+'a'.repeat(64),title:'VR',file:new Blob(['audio']),charts,manualDifficulty:'insane',vrCharts:{insane:chart}};
  assert.equal(validLocalTrack(record),true);
  assert.equal(validLocalTrack({...record,manualDifficulty:'hard'}),false);
});
