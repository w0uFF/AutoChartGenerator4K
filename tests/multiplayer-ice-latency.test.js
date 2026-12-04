import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoomPeer,hasLocalCandidates} from '../src/multiplayer-peer.js';

const SDP='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
const CANDIDATE={host:'a=candidate:1 1 udp 2122260223 example-device.local 45789 typ host generation 0\r\n',
 srflx:'a=candidate:2 1 UDP 1686052607 203.0.113.8 33000 typ srflx raddr 0.0.0.0 rport 0\r\n'};
const offer=JSON.stringify({v:1,type:'offer',sdp:SDP+CANDIDATE.host});
const answer=JSON.stringify({v:1,type:'answer',sdp:SDP+CANDIDATE.host});

function fixture(options={}){
 let pc;
 class FakePeerConnection extends EventTarget{
  iceGatheringState='new';
  signalingState='stable';
  localDescription=null;
  remoteCalls=0;
  constructor(config){super();pc=this;this.config=config;}
  createDataChannel(label){return {label,ordered:true,maxPacketLifeTime:null,maxRetransmits:null,close(){}};}
  async createOffer(){return {type:'offer',sdp:SDP};}
  async createAnswer(){return {type:'answer',sdp:SDP};}
  async setLocalDescription(description){
   this.localDescription={...description};
   this.iceGatheringState='gathering';
   this.signalingState=description.type==='offer'?'have-local-offer':'stable';
  }
  async setRemoteDescription(description){
   this.remoteCalls++;
   this.signalingState=description.type==='offer'?'have-remote-offer':'stable';
  }
  add(type){
   this.localDescription={...this.localDescription,sdp:this.localDescription.sdp+CANDIDATE[type]};
   this.dispatchEvent(new Event('icecandidate'));
  }
  complete(){
   this.iceGatheringState='complete';
   this.dispatchEvent(new Event('icegatheringstatechange'));
  }
  close(){this.signalingState='closed';}
 }
 const peer=createRoomPeer({...options,PeerConnection:FakePeerConnection});
 return {pc,peer};
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
async function start(peer,t,invite){
 t.mock.timers.enable({apis:['setTimeout']});
 const promise=invite?peer.join(invite):peer.host();
 const result={promise,settled:false};
 void promise.then(()=>{result.settled=true;},()=>{result.settled=true;});
 await flush();
 return result;
}
const code=async p=>JSON.parse(await p);

test('completed ICE returns immediately and includes an mDNS LAN address',async t=>{
 const {pc,peer}=fixture({internetDiscovery:true});
 const run=await start(peer,t);
 pc.add('host');pc.add('srflx');
 assert.equal(run.settled,false);
 pc.complete();
 assert.equal((await code(run.promise)).sdp,SDP+CANDIDATE.host+CANDIDATE.srflx);
 assert.equal(run.settled,true);
});

test('direct-only LAN can publish useful local candidates without a complete event',async t=>{
 const {pc,peer}=fixture();
 const run=await start(peer,t);
 pc.add('host');
 t.mock.timers.tick(2399);await flush();
 assert.equal(run.settled,false);
 t.mock.timers.tick(1);
 assert.equal((await code(run.promise)).sdp,SDP+CANDIDATE.host);
});

test('STUN snapshot preserves Internet candidates that become available after the soft deadline',async t=>{
 const {pc,peer}=fixture({internetDiscovery:true,allowRelayFallback:true});
 const run=await start(peer,t,offer);
 pc.add('host');
 t.mock.timers.tick(2500);await flush();
 assert.equal(run.settled,false);
 pc.add('srflx');
 assert.deepEqual(await code(run.promise),{v:1,type:'answer',sdp:SDP+CANDIDATE.host+CANDIDATE.srflx});
});

test('relay-compatible host-only SDP returns within 3 seconds, without waiting forever for STUN',async t=>{
 const {pc,peer}=fixture({internetDiscovery:true,allowRelayFallback:true});
 const run=await start(peer,t);
 pc.add('host');
 t.mock.timers.tick(2949);await flush();
 assert.equal(run.settled,false);
 t.mock.timers.tick(1);
 assert.equal((await code(run.promise)).sdp,SDP+CANDIDATE.host);
});

test('Internet discovery without any relay waits longer rather than discarding viable STUN candidates',async t=>{
 const {pc,peer}=fixture({internetDiscovery:true});
 const run=await start(peer,t);
 pc.add('host');
 t.mock.timers.tick(3300);await flush();
 assert.equal(run.settled,false);
 pc.add('srflx');
 assert.equal((await code(run.promise)).sdp,SDP+CANDIDATE.host+CANDIDATE.srflx);
});

test('absent candidates cannot produce a direct-only code, but fallback remains available',async t=>{
 const {pc,peer}=fixture();
 const run=await start(peer,t);
 t.mock.timers.tick(2999);await flush();
 assert.equal(run.settled,false);
 pc.complete();
 await assert.rejects(run.promise,/could not find a direct connection/);
 const stalled=fixture();
 const timed=stalled.peer.host();void timed.catch(()=>{});await flush();
 t.mock.timers.tick(9000);await assert.rejects(timed,/Could not prepare a direct connection/);
 const fallback=fixture({internetDiscovery:true,allowRelayFallback:true});
 const fallbackCode=fallback.peer.host();let fallbackSettled=false;
 void fallbackCode.then(()=>{fallbackSettled=true;});
 await flush();
 t.mock.timers.tick(4499);await flush();
 assert.equal(fallbackSettled,false);
 t.mock.timers.tick(1);
 assert.deepEqual(await code(fallbackCode),{v:1,type:'offer',sdp:SDP});
});

test('closing a gathering peer cancels promptly rather than returning a stale fallback code',async t=>{
 const {peer}=fixture({allowRelayFallback:true});
 const run=await start(peer,t);
 peer.close();
 await assert.rejects(run.promise,/Room closed/);
});

test('repeated delivery of the accepted answer still applies remote description only once',async t=>{
 const {pc,peer}=fixture();
 const run=await start(peer,t);
 pc.add('host');pc.complete();await run.promise;
 await Promise.all([peer.accept(answer),peer.accept(answer)]);
 await peer.accept(answer);
 assert.equal(pc.remoteCalls,1);
});

test('candidate presence check distinguishes real SDP addresses from invalid and missing components',()=>{
 assert.equal(hasLocalCandidates({sdp:SDP+CANDIDATE.host}),true);
 assert.equal(hasLocalCandidates({sdp:SDP+CANDIDATE.srflx}),true);
 assert.equal(hasLocalCandidates({sdp:SDP+'a=end-of-candidates\r\n'}),false);
 assert.equal(hasLocalCandidates({sdp:SDP+'a=candidate:0 1 udp 555 0.0.0.0 0 typ host\r\n'}),false);
 assert.equal(hasLocalCandidates({sdp:SDP+'a=candidate:0 2 udp 555 192.0.2.1 7770 typ host\r\n'}),false);
 assert.equal(hasLocalCandidates(null),false);
});
