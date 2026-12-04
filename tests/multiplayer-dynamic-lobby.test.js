import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomMatch} from '../src/multiplayer-match.js';
import {createRoomTrackExchange,ROOM_CHUNK_BYTES} from '../src/multiplayer-track.js';

const key='a'.repeat(64),pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),result={score:50,accuracy:75,maxCombo:1};
async function waitFor(predicate){
 const deadline=performance.now()+1200;
 while(!predicate()&&performance.now()<deadline)await pause(10);
 assert.ok(predicate());
}
function matchPeers(){
 const former={role:'host',start:[],packets:[]},latter={role:'guest',start:[],packets:[]};
 for(const [a,b] of [[former,latter],[latter,former]]){
  a.match=createRoomMatch({party:true,role:a.role,
   send(packet){a.packets.push(packet);queueMicrotask(()=>b.match.receive(packet));},
   onStart(value){a.start.push(value);},onChange(value){a.state=value;}
  });
 }
 return [former,latter];
}
test('role transfer preserves levels and round identity, discards old readiness, and starts from the new host',async()=>{
 const [a,b]=matchPeers();
 a.match.select(key,'hard',['easy','hard']);b.match.select(key,'easy',['easy','hard']);b.match.loaded();
 a.match.ready(true);b.match.ready(true);await pause(0);a.match.schedule();
 await waitFor(()=>a.start.length===1&&b.start.length===1);
 assert.equal(a.match.setRole('guest'),false);
 a.match.report(result);b.match.report(result);await pause(0);
 assert.equal(a.match.end(),true);await pause(0);
 const oldId=a.packets.find(packet=>packet.op==='start').id;
 b.match.ready(true);
 const stale=b.packets.at(-1);
 assert.equal(a.match.setRole('guest'),true);assert.equal(b.match.setRole('host'),true);
 assert.equal(a.match.setRole('guest'),true);
 await pause(0);a.match.receive(stale);
 assert.equal(a.state.difficulty,'hard');assert.equal(b.state.difficulty,'easy');
 assert.equal(a.state.remote,false);assert.equal(b.state.local,false);
 assert.equal(a.state.opponentDifficulty,'easy');assert.equal(b.state.opponentDifficulty,'hard');
 b.match.ready(true);a.match.ready(true);await pause(0);
 a.match.schedule();assert.equal(a.state.busy,false);
 b.match.schedule();assert.equal(b.state.busy,true);
 await waitFor(()=>a.start.length===2&&b.start.length===2);
 const start=b.packets.find(packet=>packet.op==='start');
 assert.ok(start.id>oldId);assert.equal(start.after,oldId);assert.equal(start.roleEpoch,1);
 assert.equal(a.start[1].difficulty,'hard');assert.equal(b.start[1].difficulty,'easy');
 a.match.close();b.match.close();
});

function channels(){
 class Channel extends EventTarget{
  readyState='open';out=[];bufferedAmount=0;
  send(data){this.out.push(data);queueMicrotask(()=>this.peer.dispatchEvent(new MessageEvent('message',{data})));}
  close(){this.readyState='closed';this.dispatchEvent(new Event('close'));}
 }
 const first=new Channel(),second=new Channel();
 first.peer=second;second.peer=first;return [first,second];
}
const packageFile=new File([new Uint8Array(ROOM_CHUNK_BYTES+7).fill(10)],'Test.pfmap');
const proposalId='request-a2';
test('the signaling guest can send only a granted proposal; stale accept is ignored',async()=>{
 const [a,b]=channels();
 const accepted=[],received=[];
 const host=createRoomTrackExchange(a,{role:'host',party:true,allowPeerOffer:meta=>meta.proposalId===proposalId,onOffer:meta=>accepted.push(meta),onTrack:(blob,meta)=>received.push([blob,meta])});
 const guest=createRoomTrackExchange(b,{role:'guest',party:true,canOffer:meta=>meta.proposalId===proposalId});
 assert.throws(()=>guest.offer(packageFile,null,{proposalId:'not-approved'}),/not authorized/);
 guest.offer(packageFile,null,{proposalId});
 await pause(0);
 assert.equal(accepted[0].proposalId,proposalId);
 assert.equal(host.busy(),true);assert.equal(guest.busy(),true);
 assert.throws(()=>host.offer(packageFile,null,{proposalId}),/finish the previous transfer/);
 a.send(JSON.stringify({kind:'accept',proposalId:'old-request'}));await pause(0);
 assert.equal(b.out.filter(data=>data instanceof ArrayBuffer).length,0);
 host.accept();await waitFor(()=>received.length===1);
 assert.equal(received[0][1].proposalId,proposalId);
 assert.deepEqual(new Uint8Array(await received[0][0].arrayBuffer()),new Uint8Array(await packageFile.arrayBuffer()));
 assert.equal(host.busy(),false);assert.equal(guest.busy(),false);
});

test('unexpected valid offers are declined without dropping the party, while legacy guest cannot send',async()=>{
 const [a,b]=channels();
 let offers=0,declined=null;
 createRoomTrackExchange(a,{role:'host',party:true,allowPeerOffer:()=>false,onOffer:()=>offers++});
 const guest=createRoomTrackExchange(b,{role:'guest',party:true,canOffer:()=>true,onDecline:id=>declined=id});
 guest.offer(packageFile,null,{proposalId});
 await waitFor(()=>declined===proposalId);
 assert.equal(offers,0);assert.equal(a.readyState,'open');assert.equal(b.readyState,'open');
 assert.equal(guest.busy(),false);
 assert.throws(()=>guest.offer(packageFile,null,{proposalId:'not valid!'}),/invalid proposal ID/);
 const [legacy]=channels();
 assert.throws(()=>createRoomTrackExchange(legacy,{role:'guest'}).offer(packageFile),/Wait for the guest/);
});
