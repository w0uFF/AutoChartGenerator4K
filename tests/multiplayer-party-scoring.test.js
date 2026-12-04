import test from 'node:test';
import assert from 'node:assert/strict';
import {partyCoopCleared,partyDuelScore} from '../src/multiplayer-party-scoring.js';

const levels=['easy','normal','hard','expert'];

test('perfect charts increase by one modest step at each difficulty',()=>{
 assert.deepEqual(levels.map(level=>partyDuelScore(1_000_000,level)),[1_000_000,1_010_000,1_020_000,1_030_000]);
 for(let lower=0;lower<levels.length;lower++){
  for(let higher=lower+1;higher<levels.length;higher++){
   assert.ok(partyDuelScore(1_000_000,levels[higher])>partyDuelScore(1_000_000,levels[lower]));
   assert.ok(partyDuelScore(1_000_000,levels[lower])>partyDuelScore(965_000,levels[higher]));
  }
 }
});

test('same difficulty preserves raw-score order and identical normalized scores tie',()=>{
 for(const level of levels){
  assert.ok(partyDuelScore(984_321,level)>partyDuelScore(984_320,level));
  assert.equal(partyDuelScore(984_321.01,level),partyDuelScore(984_321,level));
 }
});

test('perfect Easy ties Expert at the exact rounded break-even score',()=>{
 assert.equal(partyDuelScore(970_873,'expert'),999_999);
 assert.equal(partyDuelScore(970_874,'expert'),partyDuelScore(1_000_000,'easy'));
 assert.equal(partyDuelScore(970_875,'expert'),1_000_001);
});

test('duel scoring clamps valid inputs and never grants a bonus for an invalid difficulty or zero score',()=>{
 for(const level of levels){
  for(const raw of [0,-5,NaN,-Infinity,Infinity,'999999',null,undefined])assert.equal(partyDuelScore(raw,level),0);
 }
 assert.equal(partyDuelScore(9_000_000_000,'expert'),1_030_000);
 for(const level of [undefined,'Expert','modified','constructor',{},null])assert.equal(partyDuelScore(512_345,level),512_345);
});

test('co-op requires both final accuracies to reach the 75% target, without comparing scores',()=>{
 assert.equal(partyCoopCleared({accuracy:75,score:10},{accuracy:75,score:999_000}),true);
 assert.equal(partyCoopCleared({accuracy:88.6,finished:true},{accuracy:100}),true);
 assert.equal(partyCoopCleared({accuracy:74.999},{accuracy:100}),false);
 assert.equal(partyCoopCleared({accuracy:100},{accuracy:74.999}),false);
 assert.equal(partyCoopCleared({accuracy:100,finished:false},{accuracy:90}),false);
 assert.equal(partyCoopCleared({accuracy:100},{accuracy:100,finished:false}),false);
 for(const bad of [null,undefined,75,{},[],{accuracy:'75'},{accuracy:101},{accuracy:-1},{accuracy:NaN},{accuracy:Infinity}])
  assert.equal(partyCoopCleared({accuracy:100},bad),false);
});
