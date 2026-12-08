import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { loadStartChime, playStartChime } from "../runtime/countdown-815.mjs";

test("GO schedules exactly one sample at the existing clock anchor and can be canceled", () => {
  const calls = [];
  const buffer = { duration: .215 };
  const gain = { gain: {}, connect() {}, disconnect() { calls.push("closed"); } };
  const source = { connect() {}, disconnect() {}, start(at) { calls.push(at); }, stop() { calls.push("stop"); } };
  const ctx = { state: "running", currentTime: 3, createBufferSource: () => source, createGain: () => gain };
  const cancel = playStartChime(ctx, buffer, 7, .5);
  assert.equal(source.buffer, buffer);
  assert.equal(gain.gain.value, .14);
  assert.deepEqual(calls, [7]);
  cancel();
  cancel();
  assert.deepEqual(calls, [7, "stop", "closed"]);
});

test("disabled or missing GO cue is silent", () => {
  const ctx = { state: "running", createBufferSource: () => assert.fail("should not schedule") };
  playStartChime(ctx, null, 2, .5)();
  playStartChime(ctx, {}, 2, 0)();
});

test("GO uses a cached decoded asset and both shipped samples are WAV files", async () => {
  const originalFetch = globalThis.fetch;
  try {
    let count = 0;
    globalThis.fetch = async url => {
      count++;
      assert.match(url.pathname, /\/assets\/countdown\/go-922\.wav$/);
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(16) };
    };
    const buffer = { duration: .215 };
    const context = { decodeAudioData: async () => buffer };
    assert.deepEqual(await Promise.all([loadStartChime(context), loadStartChime(context)]), [buffer, buffer]);
    assert.equal(count, 1);
    for (const path of ["../assets/countdown/go-922.wav", "../assets/sfx/note-miss-922.wav"]) {
      const file = readFileSync(new URL(path, import.meta.url));
      assert.equal(file.subarray(0,4).toString(), "RIFF");
      assert.equal(file.subarray(8,12).toString(), "WAVE");
    }
  } finally { globalThis.fetch = originalFetch; }
});
