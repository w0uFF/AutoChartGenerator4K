import test from 'node:test';
import assert from 'node:assert/strict';
import {roomPlatform,roomIdentity,makeRoomIdentityExchange} from '../src/multiplayer-identity.js';
import {createRoomMatch} from '../src/multiplayer-match.js';
test('detects platform without retaining the user agent',()=>{
 for(const [nav,expected] of [
  [{platform:'Win32'},'windows'],[{platform:'Linux x86_64'},'linux'],[{platform:'MacIntel'},'macos'],
  [{platform:'MacIntel',maxTouchPoints:5},'ios'],[{userAgent:'Nintendo Unknown'},'unknown'],
  [{userAgent:'Linux Android 15'},'android'],[{userAgent:'iPhone'},'ios'],[{userAgent:'CrOS'},'chromeos'],
  [{userAgent:'Steam Frame'},'linux'],
 ]) assert.equal(roomPlatform(nav),expected);
 assert.deepEqual(roomIdentity('A\x01 B','constructor'),{name:'A B',platform:'unknown'});
});
test('both peers learn the labels even if the first announcement arrives too early',()=>{
 let host,guest,hostRemote,guestRemote;
 const sent=[];
 host=makeRoomIdentityExchange({local:{name:'Host',platform:'windows'},send:m=>{sent.push(m);guest?.receive(m);},onChange:r=>hostRemote=r});
 host.announce();
 guest=makeRoomIdentityExchange({local:{name:'Guest',platform:'android'},send:m=>{sent.push(m);host.receive(m);},onChange:r=>guestRemote=r});
 guest.announce();
 assert.deepEqual(hostRemote,{name:'Guest',platform:'android'});
 assert.deepEqual(guestRemote,{name:'Host',platform:'windows'});
 assert.ok(sent.every(m=>Object.keys(m).sort().join(',')==='kind,name,op,platform'));
 const oldPeer=createRoomMatch({role:'host',send:()=>assert.fail('Old client must ignore identity')});
 for(const message of sent)oldPeer.receive(message);
});
