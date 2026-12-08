import test from "node:test";
import assert from "node:assert/strict";
import {createRoomTabGuard} from "./room-tab-guard.mjs";

function lockManager(){
  let current = null;
  return {request(key, options, handler) {
    if (current) return Promise.resolve(handler(null));
    current = key;
    return Promise.resolve(handler({name:key})).finally(() => { current = null; });
  }};
}

test("a second tab cannot reserve a room while the first tab is creating or playing", async () => {
  const locks = lockManager();
  const host = createRoomTabGuard({locks}), other = createRoomTabGuard({locks});
  const [release, denied] = await Promise.all([host.claim(), other.claim()]);
  assert.equal(typeof release, "function");
  assert.equal(denied, null);
  release();
  await Promise.resolve();
  const next = await other.claim();
  release();
  assert.equal(await host.claim(), null);
  next();
});

test("older browsers can respect and release a same-origin room lease", async () => {
  const data = new Map(), storage = {getItem:key=>data.get(key), setItem:(key,value)=>data.set(key,value), removeItem:key=>data.delete(key)};
  const options = {storage, pause:async()=>{}};
  const host = createRoomTabGuard({...options,makeId:()=>"host"}), other = createRoomTabGuard({...options,makeId:()=>"other"});
  const release = await host.claim();
  assert.equal(await other.claim(), null);
  release();
  const next = await other.claim();
  assert.equal(typeof next, "function");
  next();
});

test("a return request is read only by the tab that owns the room", async () => {
  const locks = lockManager(), listeners = new Set();
  const channel = {addEventListener:(type,fn)=>listeners.add(fn), postMessage:data=>{for(const receive of listeners)receive({data});}};
  let returned = 0;
  const host = createRoomTabGuard({locks,channel,focusRoom:()=>returned++});
  const other = createRoomTabGuard({locks,channel,focusRoom:()=>assert.fail()});
  const release = await host.claim();
  other.requestFocus();
  assert.equal(returned,1);
  release();
  other.requestFocus();
  assert.equal(returned,1);
});
