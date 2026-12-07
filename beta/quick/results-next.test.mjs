import {test} from "node:test";
import assert from "node:assert/strict";
import {currentNextTrack,previewSource,previewVolume} from "./results-next.mjs";

const completed={track:"played",version:42};
const lobby=(version, ids, track=ids[0],phase="lobby")=>({version,track,phase,queue:ids.map(id=>({id}))});
test("next track only uses the new authoritative queue head",()=>{
  assert.equal(currentNextTrack(lobby(42,["played","next"],"played","playing"),completed),null);
  assert.equal(currentNextTrack(lobby(42,["next"]),completed),null);
  assert.deepEqual(currentNextTrack(lobby(43,["next","later"]),completed),{id:"next"});
  assert.deepEqual(currentNextTrack(lobby(44,["replacement","later"]),completed),{id:"replacement"});
});
test("never guesses a next song when the host still has the completed song, starts another round, or clears the queue",()=>{
  for(const view of [lobby(43,["played"]),lobby(43,["played","later"]),lobby(43,[]),lobby(43,["next"],"different"),lobby(43,["next"],"next","syncing")])
    assert.equal(currentNextTrack(view,completed),null);
});
test("preview must exist locally or be same-origin",()=>{
  const origin="https://wuffbeat.org/play/";
  const audio=new Blob(["example"]);
  assert.equal(previewSource({duelAudio:audio},origin),audio);
  assert.equal(previewSource({audio:"./song.mp3"},origin),"https://wuffbeat.org/play/song.mp3");
  assert.equal(previewSource({audio:"https://other.invalid/song.mp3"},origin),null);
  assert.equal(previewSource({audio:"javascript:noop"},origin),null);
  assert.equal(previewSource({},origin),null);
});
test("the results preview never overrides lobby mute or its local volume",()=>{
  const storage=values=>({getItem:key=>values[key]??null});
  assert.equal(previewVolume(storage({}),.35),.35);
  assert.equal(previewVolume(storage({"wuffbeat-lobby-music-volume":"0.23"}),.35),.23);
  assert.equal(previewVolume(storage({"wuffbeat-lobby-music-volume":"0.23","wuffbeat-lobby-music-muted":"true"}),.35),0);
  assert.equal(previewVolume(storage({"wuffbeat-lobby-music-volume":"2"}),.35),1);
});
