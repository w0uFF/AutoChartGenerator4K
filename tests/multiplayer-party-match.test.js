import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomMatch} from '../src/multiplayer-match.js';

const key='a'.repeat(64),result={score:300,accuracy:75,maxCombo:3};
const spin=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(predicate){
 const until=performance.now()+1200;
 while(!predicate()&&performance.now()<until)await spin(10);
 assert.equal(Boolean(predicate()),true);
}
function peers(){
 const all={host:{starts:[],results:[],changes:[],aborts:[],replays:[],progress:[],sent:[]},guest:{starts:[],results:[],changes:[],aborts:[],replays:[],progress:[],sent:[]}};
 for(const role of Object.keys(all)){
  const peer=all[role],other=all[role==='host'?'guest':'host'];
  peer.match=createRoomMatch({party:true,role,clock:()=>performance.now()+(role==='guest'?875:0),
   send(message){peer.sent.push(message);queueMicrotask(()=>other.match.receive(message));},
   onChange(message){peer.changes.push(message);},
   onStart(started){peer.starts.push(started);},onResult(value){peer.results.push(value);},
   onAbort(aborted){peer.aborts.push(aborted);},onReplay(value){peer.replays.push(value);},onProgress(value){peer.progress.push(value);}
  });
  peer.state=()=>peer.changes.at(-1);
 }
 return all;
}

test('independent level selection, synced start, validated result levels and repeated round',async()=>{
 const {host,guest}=peers(),allowed=['easy','normal','expert'];
 host.match.select(key,'normal',allowed);
 guest.match.select(key,'easy',allowed);guest.match.loaded();
 await spin(0);
 assert.equal(host.state().opponentDifficulty,'easy');
 assert.equal(guest.state().opponentDifficulty,'normal');
 host.match.ready(true);
 guest.match.configure('hard');
 assert.equal(guest.state().difficulty,'easy');
 guest.match.configure('expert');
 await spin(0);
 assert.equal(host.state().local,true);
 assert.equal(host.state().remote,false);
 host.match.schedule();assert.equal(host.state().busy,false);
 guest.match.ready(true);
 await spin(0);host.match.schedule();
 await waitFor(()=>guest.starts.length===1);
 assert.equal(host.starts[0].difficulty,'normal');assert.equal(host.starts[0].opponentDifficulty,'expert');
 assert.equal(guest.starts[0].difficulty,'expert');assert.equal(guest.starts[0].opponentDifficulty,'normal');
 assert.ok(Math.abs(host.starts[0].deadline+875-guest.starts[0].deadline)<25);
 const first=host.sent.find(packet=>packet.op==='start').id;
 guest.match.receive({kind:'match',party:2,key,op:'result',difficulty:'expert',id:first,result});
 assert.equal(guest.results.length,0);
 guest.match.report(result);host.match.report({...result,score:400});
 await spin(0);
 assert.deepEqual(host.results,[result]);assert.deepEqual(guest.results,[{...result,score:400}]);
 assert.equal(host.state().localDone,true);assert.equal(host.state().remoteDone,true);
 assert.equal(host.state().running,true);
 host.match.ready(true);await spin(0);
 assert.equal(guest.state().running,false);
 assert.equal(guest.state().remote,true);
 guest.match.configure('easy');guest.match.ready(true);await spin(0);host.match.schedule();
 await waitFor(()=>guest.starts.length===2);
 assert.equal(guest.starts[1].difficulty,'easy');
 const second=host.sent.filter(packet=>packet.op==='start').at(-1).id;assert.ok(second>first);
 const stale={kind:'match',party:2,key,id:first,difficulty:'easy'};
 host.match.receive({...stale,op:'result',result});
 host.match.receive({...stale,op:'abort'});
 assert.equal(host.results.length,1);assert.equal(host.state().running,true);
 host.match.close();guest.match.close();
});

test('abort resets both players without dropping the map and stale packets cannot re-ready or restart it',async()=>{
 const {host,guest}=peers(),allowed=['easy','expert'];
 host.match.select(key,'easy',allowed);guest.match.select(key,'expert',allowed);guest.match.loaded();
 host.match.ready(true);guest.match.ready(true);await spin(0);host.match.schedule();
 await waitFor(()=>guest.starts.length===1);
 const first=host.sent.find(packet=>packet.op==='start');
 assert.equal(guest.match.abort(),true);
 await spin(0);
 assert.equal(host.state().running,false);assert.equal(guest.state().running,false);
 assert.deepEqual(host.aborts,[{id:first.id}]);assert.equal(guest.aborts.length,0);
 host.match.receive({kind:'match',party:2,key,op:'ready',after:0,difficulty:'expert',value:true});
 guest.match.receive(first);
 assert.equal(host.state().remote,false);assert.equal(guest.starts.length,1);
 host.match.ready(true);guest.match.ready(true);await spin(0);host.match.schedule();
 await waitFor(()=>guest.starts.length===2);
 assert.equal(host.starts[1].opponentDifficulty,'expert');
 host.match.close();guest.match.close();
});

test('opponent level scopes progress and replay, and replay can arrive after both results',async()=>{
 const {host,guest}=peers(),allowed=['easy','expert'];
 host.match.select(key,'easy',allowed);guest.match.select(key,'expert',allowed);guest.match.loaded();
 host.match.ready(true);guest.match.ready(true);await spin(0);host.match.schedule();
 await waitFor(()=>guest.starts.length===1);
 const id=host.sent.find(packet=>packet.op==='start').id;
 const snapshot={t:1000,score:400,combo:3,pressed:3,pulses:1,holds:[-1,-1,-1,-1],judged:[2]};
 host.match.receive({kind:'match',party:2,key,op:'progress',id,difficulty:'easy',snapshot});
 assert.equal(host.progress.length,0);
 guest.match.progress(snapshot);await spin(0);
 assert.deepEqual(host.progress,[snapshot]);
 host.match.report(result);guest.match.report(result);await spin(0);
 const timeline=Array.from({length:300},(_,i)=>({type:'hit',lane:i%4,t:i*.0724567891234568}));
 await guest.match.sendReplay({events:timeline,nickname:'Guest',speed:1.55,offset:0});
 await waitFor(()=>host.replays.length===1);
 assert.deepEqual(host.replays[0].events,timeline);
 for(const packet of guest.sent.filter(packet=>packet.op==='replay')){
  assert.equal(packet.difficulty,'expert');
  assert.ok(JSON.stringify({...packet,id:Number.MAX_SAFE_INTEGER}).length<=1024);
 }
 assert.equal(host.match.end(),true);await spin(0);
 assert.equal(guest.state().running,false);
 host.match.close();guest.match.close();
});
