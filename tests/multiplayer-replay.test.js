import test from 'node:test';
import assert from 'node:assert/strict';
import {JudgeEngine} from '../src/engine.js';
import {createReplayQueue} from '../src/run-replay.js';
import {roomReplayPackets,makeRoomReplayReceiver,verifyOpponentReplay} from '../src/multiplayer-replay.js';

const chart={notes:[{lane:0,t:.5},{lane:1,t:.75,end:1.75},{lane:2,t:2}]};
const events=[{type:'input',key:'KeyD',down:true,t:.51},{type:'hit',lane:0,t:.51},
 {type:'release',lane:0,t:.57},{type:'hit',lane:1,t:.79},{type:'advance',t:1.751},
 {type:'release',lane:1,t:1.81},{type:'advance',t:2.17}];
const run={events,nickname:'Test',offset:15,speed:1.7,direction:'left',appearance:{notes:'custom',hud:'vinyl-gold'}};

test('duel replay transfers the opponent’s exact lane events but no hardware keys or custom art',()=>{
 const receive=makeRoomReplayReceiver();
 const replay=[...roomReplayPackets(run)].map(receive).at(-1);
 assert.deepEqual(replay.events,events.slice(1));
 assert.equal(replay.offset,15);
 assert.equal(replay.direction,'left');
 assert.deepEqual(replay.appearance,{notes:'arrow-neon',hud:'vinyl-gold'});
 const engine=new JudgeEngine(chart),queue=createReplayQueue(events,{useRecordedAdvance:true});
 queue.advance(engine,.55);assert.equal(engine.combo,1);
 queue.advance(engine,1);assert.ok(engine.holds[1]);assert.ok(queue.pressed[1]);
 queue.advance(engine,1.8);assert.equal(engine.completedHolds,1);
 queue.advance(engine,Infinity);const score=engine.result();
 assert.equal(score.maxCombo,2);
 assert(verifyOpponentReplay(chart,replay,score));
 assert(!verifyOpponentReplay(chart,replay,{...score,maxCombo:3}));
});

test('the replay accepts an empty run but rejects duplicates, malformed and incomplete streams',()=>{
 const empty=[...roomReplayPackets({...run,events:[]})];
 const preRoll=[...roomReplayPackets({...run,events:[{type:'hit',lane:0,t:-5},{type:'release',lane:0,t:-4.9}]})].map(makeRoomReplayReceiver()).at(-1);
 const missed=new JudgeEngine(chart).result();
 assert(verifyOpponentReplay(chart,preRoll,missed));
 assert.deepEqual(empty.map(makeRoomReplayReceiver()).at(-1).events,[]);
 const packets=[...roomReplayPackets(run)];
 const badData=structuredClone(packets[1]);badData.data[1][2]=7;
 for(const stream of [[packets[0],packets.at(-1)],[packets[0],badData,packets.at(-1)],
  [packets[0],packets[1],packets[1],packets.at(-1)]]){
  assert(stream.map(makeRoomReplayReceiver()).every(x=>x===null));
 }
});

test('every replay packet fits the legacy match control limit',()=>{
 const timeline=Array.from({length:500},(_,i)=>({type:'hit',t:(i-100)*1.234567890123456e-10,lane:i%4}));
 const packets=[...roomReplayPackets({...run,events:timeline})];
 for(const packet of packets)assert(JSON.stringify({kind:'match',op:'replay',key:'a'.repeat(64),difficulty:'expert',id:Number.MAX_SAFE_INTEGER,packet}).length<=1024);
 assert.deepEqual(packets.map(makeRoomReplayReceiver()).at(-1).events,timeline);
});
