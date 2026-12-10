import test from 'node:test';
import assert from 'node:assert/strict';
import {projectedPlayfield} from './stage-camera.mjs';
import {drawAlt3DMarker, HOPO_RING_DARK, HOPO_RING_LIGHT, perspectiveNoteFinish} from './stage-perspective-style.mjs';

const stage=projectedPlayfield(640,760,'perspective');
function marker(lane, lanes, kind='strum') {
  const calls=[];
  const painter={poly:(points,color,alpha)=>calls.push({points,color,alpha})};
  drawAlt3DMarker(painter,stage,(lane+.5)/lanes,.94,lane,'note',1,false,'stadium-frets-3d',{lanes,kind});
  return calls;
}

test('five Stadium Frets have distinct guitar finishes',()=>{
  const keys=Array.from({length:5},(_,i)=>perspectiveNoteFinish('stadium-frets-3d',i)[2]);
  assert.deepEqual(keys,['#92bd48','#de6574','#d5a841','#549ccc','#ec8839']);
  for(let i=0;i<5;i++){
    const [left,right]=[stage.project(i/5,.94)[0],stage.project((i+1)/5,.94)[0]];
    const crest=marker(i,5).at(-1).points;
    assert.ok(crest.every(([x,y])=>Number.isFinite(y)&&x>left&&x<right));
  }
});
test('Stadium Frets keep the geometry but distinguish strum, HOPO and tap centers',()=>{
  const variants=['strum','hopo','tap'].map(kind=>marker(0,4,kind));
  assert.deepEqual(variants[0].slice(0,-1),variants[1].slice(0,-3));
  assert.deepEqual(variants[0].slice(0,-1),variants[2].slice(0,-1));
  assert.deepEqual(variants[1].slice(-3).map(face=>face.color),[HOPO_RING_DARK,HOPO_RING_LIGHT,HOPO_RING_DARK]);
  const span=points=>Math.max(...points.map(([x])=>x))-Math.min(...points.map(([x])=>x));
  assert.ok(span(variants[1].at(-2).points)>span(variants[1].at(-1).points)*1.75);
  assert.ok(variants[0].every(face=>face.color!==HOPO_RING_LIGHT));
  assert.equal(variants[2].at(-1).points.length,4);
  assert.notDeepEqual(variants[0].at(-1).points,variants[1].at(-1).points);
});
