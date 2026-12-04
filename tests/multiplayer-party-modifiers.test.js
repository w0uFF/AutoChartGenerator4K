import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomMatch} from '../src/multiplayer-match.js';

const key='a'.repeat(64),result={score:330,accuracy:83,maxCombo:4};
const tick=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(predicate){
 const until=performance.now()+1200;
 while(!predicate()&&performance.now()<until)await tick(10);
 assert.ok(predicate());
}
function peers({legacyGuest=false}={}){
 const host={sent:[],started:[],results:[],changes:[],replays:[]},guest={sent:[],started:[],results:[],changes:[],replays:[]};
 for(const [a,b,role] of [[host,guest,'host'],[guest,host,'guest']]){
  a.match=createRoomMatch({party:true,role,send:packet=>{
   const outgoing={...packet};
   if(legacyGuest&&role==='guest')delete outgoing.modifier;
   a.sent.push(outgoing);queueMicrotask(()=>b.match.receive(outgoing));
  },onStart:round=>a.started.push(round),onResult:value=>a.results.push(value),onChange:change=>a.changes.push(change),onReplay:replay=>a.replays.push(replay)});
  a.state=()=>a.changes.at(-1);
 }
 host.match.select(key,'hard',['normal','hard']);
 guest.match.select(key,'normal',['normal','hard']);
 guest.match.loaded();
 return {host,guest};
}
test('modifier changes reset own readiness and mutually bind distinct modes through the whole round',async()=>{
 const {host,guest}=peers();
 host.match.ready(true);guest.match.ready(true);await tick(0);
 host.match.configureModifier('strict-timing');
 guest.match.configureModifier('lenient-timing');
 assert.equal(host.state().local,false);assert.equal(guest.state().local,false);
 await tick(0);
 assert.equal(host.state().opponentModifier,'lenient-timing');assert.equal(guest.state().opponentModifier,'strict-timing');
 host.match.configureModifier('not-a-mode');assert.equal(host.state().modifier,'strict-timing');
 host.match.ready(true);guest.match.ready(true);await tick(0);host.match.schedule();
 await waitFor(()=>guest.started.length===1);
 assert.equal(host.started[0].modifier,'strict-timing');assert.equal(host.started[0].opponentModifier,'lenient-timing');
 assert.equal(guest.started[0].modifier,'lenient-timing');assert.equal(guest.started[0].opponentModifier,'strict-timing');
 const id=host.sent.find(packet=>packet.op==='start').id;
 guest.match.configureModifier('standard');assert.equal(guest.state().modifier,'lenient-timing');
 host.match.receive({kind:'match',party:2,op:'result',key,id,difficulty:'normal',modifier:'strict-timing',result});
 assert.equal(host.results.length,0);
 guest.match.report(result);host.match.report(result);await tick(0);
 assert.deepEqual(host.results,[result]);
 await guest.match.sendReplay({events:[{type:'hit',lane:0,t:.11234567890123457}],nickname:'Guest',speed:1.55,offset:0});
 await waitFor(()=>host.replays.length===1);
 assert.equal(guest.sent.filter(packet=>packet.op==='replay').every(packet=>packet.modifier==='lenient-timing'),true);
 assert.equal(host.match.end(),true);await tick(0);
 assert.equal(host.state().modifier,'strict-timing');assert.equal(guest.state().modifier,'lenient-timing');
 host.match.close();guest.match.close();
});

test('missing modifier fields default to Standard; negotiated nonstandard matches require a compatible peer',async()=>{
 const {host,guest}=peers({legacyGuest:true});
 host.match.configureModifier('strict-timing');guest.match.ready(true);host.match.ready(true);
 await tick(0);host.match.schedule();
 assert.match(host.state().error,/does not support/);assert.equal(host.state().running,false);
 host.match.configureModifier('standard');host.match.ready(true);await tick(0);host.match.schedule();
 await waitFor(()=>guest.started.length===1);
 assert.equal(host.state().opponentModifier,'standard');assert.equal(guest.state().modifier,'standard');
 guest.match.report(result);await tick(0);
 assert.deepEqual(host.results,[result]);
 host.match.close();guest.match.close();
});

test('role handoff retains picks but invalidates stale Ready packets and starts only with fresh preferences',async()=>{
 const {host,guest}=peers();
 host.match.configureModifier('strict-timing');guest.match.configureModifier('lenient-timing');await tick(0);
 guest.match.ready(true);const stale=guest.sent.at(-1);await tick(0);
 assert.equal(host.match.setRole('guest'),true);assert.equal(guest.match.setRole('host'),true);
 await tick(0);
 host.match.receive(stale);
 assert.equal(host.state().remote,false);assert.equal(host.state().opponentModifier,'lenient-timing');
 host.match.ready(true);guest.match.ready(true);await tick(0);guest.match.schedule();
 await waitFor(()=>host.started.length===1);
 assert.equal(host.started[0].modifier,'strict-timing');assert.equal(guest.started[0].modifier,'lenient-timing');
 host.match.close();guest.match.close();
});

test('guest declines a Start with incomplete or mismatched timing presets before gameplay',async()=>{
 const {host,guest}=peers();
 guest.match.configureModifier('strict-timing');
 host.match.ready(true);guest.match.ready(true);await tick(0);
 guest.match.receive({kind:'match',party:2,op:'start',key,id:1,after:0,difficulty:'hard',
  opponentDifficulty:'normal',modifier:'standard',opponentModifier:'lenient-timing',deadline:performance.now()+6000});
 assert.equal(guest.started.length,0);
 assert.equal(guest.state().running,false);
 assert.equal(guest.state().local,false);
 assert.match(guest.state().error,/timing/);
 assert.equal(guest.sent.at(-1).op,'abort');
 host.match.close();guest.match.close();
});
