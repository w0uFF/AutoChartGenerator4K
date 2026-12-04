import test from 'node:test';
import assert from 'node:assert/strict';
import {GAMEPLAY_MODIFIERS,gameplayModifier,modifierAdjustedScore} from '../src/gameplay-modifiers.js';
import {JudgeEngine,HOLD_RELEASE_GRACE,HOLD_REGRIP_GRACE,WINDOWS} from '../src/play-session-exp5.js';

const standard='standard',strict='strict-timing',lenient='lenient-timing';
const tap={notes:[{lane:0,t:1}]};
function hit(modifier,offset){
 const engine=new JudgeEngine(tap,{modifier});
 return engine.hit(0,1+offset);
}

test('standard is the default and invalid selectors retain the existing timing baseline',()=>{
 for(const id of [null,undefined,'bad','constructor','__proto__',{}])assert.equal(gameplayModifier(id),standard);
 assert.deepEqual(Object.keys(GAMEPLAY_MODIFIERS),[standard,strict,lenient]);
 assert.deepEqual(WINDOWS.map(([judge,window])=>[judge,window]),
  [['Marvelous',.025],['Perfect',.050],['Great',.085],['Good',.120],['Bad',.160]]);
 for(const offset of [0,.03,.07,.10,.14,.18,-.18]){
  const baseline=new JudgeEngine(tap);
  assert.equal(hit(standard,offset),baseline.hit(0,1+offset));
  assert.equal(hit('unknown',offset),hit(standard,offset));
 }
});

test('each scaled window changes tap judgments symmetrically for early and late hits',()=>{
 for(const sign of [-1,1]){
  const judgment=(mode,ms)=>hit(mode,sign*ms/1000);
  assert.deepEqual([standard,strict,lenient].map(mode=>judgment(mode,20)),['Marvelous','Perfect','Marvelous']);
  assert.deepEqual([standard,strict,lenient].map(mode=>judgment(mode,51)),['Great','Great','Perfect']);
  assert.deepEqual([standard,strict,lenient].map(mode=>judgment(mode,89)),['Good','Good','Great']);
  assert.deepEqual([standard,strict,lenient].map(mode=>judgment(mode,132)),['Bad',null,'Good']);
  assert.deepEqual([standard,strict,lenient].map(mode=>judgment(mode,184)),[null,null,'Bad']);
 }
});

test('late misses use the corresponding scaled cutoff, not the baseline cutoff',()=>{
 for(const [mode,inside,outside] of [[strict,.119,.121],[standard,.159,.161],[lenient,.199,.201]]){
  const engine=new JudgeEngine(tap,{modifier:mode});
  engine.advance(1+inside);
  assert.equal(engine.counts.Miss,0,mode);
  engine.advance(1+outside);
  assert.equal(engine.counts.Miss,1,mode);
  assert.equal(engine.hit(0,1+outside),null,mode);
 }
});

test('hold heads scale while tail release and pause regrip grace remain identical',()=>{
 const chart={notes:[{lane:0,t:1,end:2}]};
 assert.equal(new JudgeEngine(chart,{modifier:strict}).hit(0,1.14),null);
 assert.equal(new JudgeEngine(chart,{modifier:lenient}).hit(0,1.18),'Hold');
 for(const modifier of [standard,strict,lenient]){
  const valid=new JudgeEngine(chart,{modifier});
  assert.equal(valid.hit(0,1),'Hold');
  assert.equal(valid.release(0,2-HOLD_RELEASE_GRACE),'Marvelous');
  assert.equal(valid.result().completedHolds,1);
  const early=new JudgeEngine(chart,{modifier});
  early.hit(0,1);
  assert.equal(early.release(0,2-HOLD_RELEASE_GRACE-.001),'Miss');
  const regrip=new JudgeEngine(chart,{modifier});
  regrip.hit(0,1);
  regrip.resume(1.3,[false,false,false,false]);
  assert.equal(regrip.hit(0,1.3+HOLD_REGRIP_GRACE-.001),'Hold');
  assert.equal(regrip.release(0,2),'Marvelous');
  const missedRegrip=new JudgeEngine(chart,{modifier});
  missedRegrip.hit(0,1);
  missedRegrip.resume(1.3,[false,false,false,false]);
  missedRegrip.advance(1.3+HOLD_REGRIP_GRACE);
  assert.equal(missedRegrip.counts.Miss,1);
 }
});

test('adjusted score is separate, bounded and proportional, and does not change accuracy',()=>{
 const engine=new JudgeEngine(tap,{modifier:strict});
 assert.equal(engine.hit(0,1),'Marvelous');
 const result=engine.result();
 assert.equal(result.score,1_000_000);
 assert.equal(result.accuracy,100);
 assert.deepEqual([standard,strict,lenient].map(mode=>modifierAdjustedScore(1_000_000,mode)),[1_000_000,1_030_000,970_000]);
 assert.deepEqual([standard,strict,lenient].map(mode=>modifierAdjustedScore(500_000,mode)),[500_000,515_000,485_000]);
 assert.equal(modifierAdjustedScore(10_000_000,strict),1_030_000);
 assert.equal(modifierAdjustedScore(76.4,'unavailable'),76);
 for(const bad of [0,-5,Infinity,NaN,null,undefined,'123'])assert.equal(modifierAdjustedScore(bad,strict),0);
});
