import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoomFragment,parseRoomInvite,shortRoomLink} from './room-invite.mjs';

const page='https://wuffbeat.org/vr-a/?embed=multiplayer';
test('one short invite preserves the deploy prefix, strips room settings and opens the guest path',()=>{
 assert.equal(shortRoomLink('ABC234',page),'https://wuffbeat.org/vr-a/#ABC234');
 assert.equal(shortRoomLink('ABC234','https://w0uff.github.io/AutoChartGenerator4K/vr-a/?mode=multiplayer'),'https://w0uff.github.io/AutoChartGenerator4K/vr-a/#ABC234');
 assert.equal(shortRoomLink('ABC234.BCD345',page),'');
});
test('type a code case-insensitively or paste the canonical short link',()=>{
 for(const value of ['abc234',' ABC234 ','wuffbeat.org/vr-a/#abc234','https://wuffbeat.org/vr-a/#ABC234'])
  assert.equal(parseRoomInvite(value,page),'ABC234');
 assert.equal(parseRoomFragment('#abc234'),'ABC234');
});
test('legacy links remain joinable without allowing PulseFour or arbitrary origins',()=>{
 assert.equal(parseRoomFragment('#vrroom=ABC234.BCD345'),'ABC234.BCD345');
 assert.equal(parseRoomInvite('https://wuffbeat.org/?view=multiplayer&mode=kibble-run#vrroom=ABC234.BCD345',page),'ABC234.BCD345');
 for(const value of ['https://wuffbeat.org/?view=multiplayer#group=ABC234','https://other.invalid/vr-a/#ABC234','https://wuffbeat.org/vr/#ABC234','ABO234','123456','javascript:abc234'])
  assert.equal(parseRoomInvite(value,page),'',value);
});
