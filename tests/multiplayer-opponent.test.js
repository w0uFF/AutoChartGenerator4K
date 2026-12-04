import test from 'node:test';
import assert from 'node:assert/strict';
import {JudgeEngine} from '../src/play-session-exp5.js';
import {firstNote,opponentSnapshot,opponentAccuracy,publicOpponentAppearance,validOpponentSnapshot} from '../src/multiplayer-opponent.js';
import {makeRelayCrypto} from '../src/multiplayer-relay.js';

test('live snapshots contain only bounded gameplay data and reflect both a hit and a held note',()=>{
 const engine=new JudgeEngine({notes:[{t:.5,lane:1},{t:1,lane:3,end:2.1}]});
 const index=new WeakMap(engine.notes.map((note,i)=>[note,i]));
 assert.equal(firstNote(engine.notes,.6),1);
 engine.hit(1,.5);engine.hit(3,1);
 const snapshot=opponentSnapshot(engine,1,[false,false,false,true],10,index);
 assert.deepEqual(snapshot,{t:1000,score:500000,combo:1,accuracy:100,pressed:8,pulses:10,holds:[-1,-1,-1,1],judged:[0]});
 assert.equal(validOpponentSnapshot(snapshot),true);
 assert.equal(validOpponentSnapshot({...snapshot,score:Infinity}),false);
 assert.equal(validOpponentSnapshot({...snapshot,pulses:16}),false);
 assert.equal(validOpponentSnapshot({...snapshot,judged:Array(49).fill(0)}),false);
});
test('opposite directions decrypt and reject repeated or tampered frames',async()=>{
 const h=await makeRelayCrypto('ABCDEF','host'),g=await makeRelayCrypto('ABCDEF','guest');
 await Promise.all([h.accept(g.ownHello),g.accept(h.ownHello)]);
 const first=await h.encrypt('hello');
 assert.equal(await g.decrypt(first),'hello');
 assert.equal(await h.decrypt(await g.encrypt('back')),'back');
 await assert.rejects(()=>g.decrypt(first));
 const frame=new Uint8Array(await g.encrypt('altered'));
 frame[0]^=1;
 await assert.rejects(()=>h.decrypt(frame.buffer));
});

test('live cosmetics send only recognized local presets and degrade cleanly for older clients',()=>{
 const arrow={notes:'arrow-neon',hud:'arrow-neon'};
 for(const value of [undefined,null,{},'classic-bars',{notes:'wb-local-id',hud:'osu-local-id'},
  {notes:'../remote.png',hud:{url:'remote.png'}},{notes:'vinyl-gold',hud:'classic-bars'}]){
  assert.deepEqual(publicOpponentAppearance(value),arrow);
 }
 assert.deepEqual(publicOpponentAppearance({notes:'classic-bars',hud:'vinyl-gold'}),{notes:'classic-bars',hud:'vinyl-gold'});
 assert.deepEqual(publicOpponentAppearance({notes:'copper-signal',hud:'custom-hud'}),{notes:'copper-signal',hud:'arrow-neon'});
 const engine=new JudgeEngine({notes:[{t:.5,lane:1}]});
 const live=opponentSnapshot(engine,0,[false,false,false,false],0,new WeakMap(),{notes:'wb-private-details',hud:'vinyl-gold',name:'Private skin'});
 assert.equal(validOpponentSnapshot(live),true);
 assert.deepEqual(live.appearance,{notes:'arrow-neon',hud:'vinyl-gold'});
 assert.doesNotMatch(JSON.stringify(live),/Private skin|wb-private-details/);
 assert.equal(validOpponentSnapshot({...live,appearance:undefined}),true);
});
