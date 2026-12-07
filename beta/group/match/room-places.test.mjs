import test from 'node:test';
import assert from 'node:assert/strict';
import { reconcileRoomPlaces, moveRoomMember, isPlayerPlace } from './room-places.mjs';

const members = ['host','guest-a','guest-b','guest-c','guest-d','guest-e'].map((id,seat)=>({id,seat}));
test('fills four player places before opening the two watch places', () => {
  const places = reconcileRoomPlaces(members);
  assert.deepEqual([...places.values()], [0,1,2,3,4,5]);
  assert.equal([...places.values()].filter(isPlayerPlace).length, 4);
  assert.equal(reconcileRoomPlaces([...members,{id:'extra',seat:6}]).size, 6);
});
test('a guest or the owner can move to a free place without changing identity', () => {
  const original = reconcileRoomPlaces(members.slice(0,4));
  const observing = moveRoomMember(original,'host',4);
  const expanded = reconcileRoomPlaces(members,observing);
  assert.equal(expanded.get('host'),4);
  assert.equal(expanded.get('guest-d'),0);
  assert.equal(expanded.get('guest-e'),5);
  assert.equal(original.get('host'),0);
  assert.equal(moveRoomMember(expanded,'guest-b',4),null);
  assert.equal(moveRoomMember(expanded,'unknown',3),null);
  const reduced = reconcileRoomPlaces(members.filter(p=>p.id!=='guest-d'),expanded);
  assert.equal(moveRoomMember(reduced,'host',0).get('host'),0);
});
test('a departed guest frees their place without moving existing watchers', () => {
  const all = reconcileRoomPlaces(members);
  const changed = reconcileRoomPlaces([...members.slice(0,1),...members.slice(2),{id:'new',seat:1}],all);
  assert.equal(changed.get('new'),1);
  assert.equal(changed.get('guest-d'),4);
  assert.equal(changed.get('guest-e'),5);
});

test('swaps two occupied places atomically, rejects a request after either member moves', async () => {
  const { swapRoomMembers } = await import('./room-places.mjs');
  const original = reconcileRoomPlaces(members);
  const request = {from:'guest-e',to:'guest-b',fromPlace:5,toPlace:2};
  const moved = swapRoomMembers(original, request);
  assert.equal(moved.get('guest-e'),2);
  assert.equal(moved.get('guest-b'),5);
  assert.equal(new Set(moved.values()).size,6);
  assert.equal(original.get('guest-b'),2);
  assert.equal(swapRoomMembers(moved,request),null);
  assert.equal(swapRoomMembers(original,{...request,to:'unknown'}),null);
});
