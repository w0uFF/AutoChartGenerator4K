import { test } from "node:test";
import assert from "node:assert/strict";
import { collectDroppedSongFiles, pickDroppedSongDirectory } from "../runtime/song-folder-drop.mjs";

const audio = file => /\.(mp3|wav)$/i.test(file.name);
function file(name, onRead = () => {}) {
  return { name, isFile: true, file: resolve => { onRead(); resolve({ name }); } };
}
function dir(...batches) {
  return { isDirectory: true, createReader() {
    let count = 0;
    return { readEntries: resolve => queueMicrotask(() => resolve(batches[count++] ?? [])) };
  }};
}
test("detects one dropped folder, rejects mixing, and preserves ordinary file imports", () => {
  const directory = dir();
  const dropped = { kind: "file", webkitGetAsEntry: () => directory };
  const ordinary = { kind: "file", webkitGetAsEntry: () => file("song.mp3") };
  assert.deepEqual(pickDroppedSongDirectory([dropped]),{directory,mixed:false});
  assert.deepEqual(pickDroppedSongDirectory([ordinary,dropped]),{directory,mixed:true});
  assert.equal(pickDroppedSongDirectory([ordinary]),null);
  assert.equal(pickDroppedSongDirectory([{kind:"file"}]),null);
});
test("drains reader batches, recurses and does not open unrelated files", async () => {
  const root = dir([file("root.mp3"), dir([file("inner.wav"), dir([file("deep.mp3")])])],
    [file("next.mp3"),file("ignore.txt",()=>assert.fail("Unexpected file open"))]);
  const files=await collectDroppedSongFiles(root,audio);
  assert.deepEqual(files.map(f=>f.name),["root.mp3","inner.wav","deep.mp3","next.mp3"]);
});
test("handles empty directories and cancellation", async () => {
  assert.deepEqual(await collectDroppedSongFiles(dir(),audio),[]);
  let active=true;
  const root=dir([file("first.mp3",()=>{active=false;}),file("never.mp3",()=>assert.fail())]);
  assert.deepEqual(await collectDroppedSongFiles(root,audio,()=>active),[]);
});
test("relays directory errors instead of offering a partial inaccurate scan", async () => {
  const root={createReader:()=>({readEntries:(_,fail)=>fail(new Error("not readable"))})};
  await assert.rejects(collectDroppedSongFiles(root,audio),/not readable/);
});
