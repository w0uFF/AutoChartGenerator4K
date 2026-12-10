import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rumble,contactPulse} from './haptics.mjs';
test('uses XR pulse first and does not vibrate twice',async()=>{
 const calls=[];
 const gamepad={hapticActuators:[{pulse:(...args)=>{calls.push(args);return true;}}],
  vibrationActuator:{playEffect:()=>{calls.push('unexpected');}}};
 assert.equal(await rumble({gamepad},.68,150),'sent');
 assert.deepEqual(calls,[[.68,150]]);
});
test('falls back to dual rumble when XR pulse fails',async()=>{
 const calls=[];
 const gamepad={hapticActuators:[{pulse:async()=>false}],vibrationActuator:{playEffect:(...args)=>{calls.push(args);return 'complete';}}};
 assert.equal(await rumble({gamepad},.4,40),'sent');
 assert.deepEqual(calls,[['dual-rumble',{duration:40,startDelay:0,strongMagnitude:.4,weakMagnitude:.4}]]);
});
test('reports absent and rejected rather than promising vibration',async()=>{
 assert.equal(await rumble({},.5,50),'unavailable');
 assert.equal(await rumble({gamepad:{hapticActuators:[{pulse:async()=>{throw Error('rejected');}}]}},.5,50),'rejected');
});
test('paw contact has hysteresis and only pulses on entry',()=>{
 let state=contactPulse(null,.1);assert.equal(state.pulse,true);
 state=contactPulse(state,.12);assert.equal(state.pulse,false);
 state=contactPulse(state,.18);assert.equal(state.near,false);
 assert.equal(contactPulse(state,.09).pulse,true);
});
