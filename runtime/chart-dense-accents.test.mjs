import test from 'node:test';
import assert from 'node:assert/strict';
import { addHardAccents } from './chart-hard-accents-854.mjs';

const peak = t => ({t,s:19,bands:[15,7,0,10,0]});
const extra = Array.from({length:36},(_,i)=>({t:20+i*.5,lane:i%4}));
const chart = (notes,duration=44) => ({difficulty:'hard',duration,notes:[...extra,...notes].sort((a,b)=>a.t-b.t)});
const width = (out,t) => out.notes.filter(n=>n.t===t).length;
test('strongly accented sparse sections keep a triple; a held key replaces the third finger',()=>{
  const base=chart([{t:4,lane:0},{t:8,lane:0}]);
  const sparse=addHardAccents(base,[peak(4),peak(8)]);
  assert.equal(width(sparse,4),3);
  const holding=chart([{t:3,lane:3,end:5},{t:4,lane:0},{t:8,lane:0}]);
  const result=addHardAccents(holding,[peak(4),peak(8)]);
  assert.equal(width(result,4),2);
  assert.deepEqual(result.notes.filter(n=>n.end),[{t:3,lane:3,end:5}]);
  assert.ok(result.notes.filter(n=>n.t===4).every(n=>n.lane!==3));
  assert.equal(width(result,8),3);
});
test('dense tracks and dense passages cannot manufacture triple taps',()=>{
  const denseRiff=Array.from({length:18},(_,i)=>({t:1+i*.25,lane:i%4}));
  const fromDensePassage=addHardAccents(chart([...denseRiff,{t:11,lane:0}],90),[peak(3),peak(11)]);
  assert.equal(width(fromDensePassage,3),2);
  assert.equal(width(fromDensePassage,11),3);
  const denseSong={difficulty:'hard',duration:23,notes:[...denseRiff,...Array.from({length:72},(_,i)=>({t:5.5+i*.23,lane:i%4}))]};
  const result=addHardAccents(denseSong,[peak(3)]);
  assert.equal(width(result,3),2);
  assert.deepEqual([...new Set(result.notes.map(n=>n.t))],denseSong.notes.map(n=>n.t));
});
