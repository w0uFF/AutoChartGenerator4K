import test from "node:test";
import assert from "node:assert/strict";
import {cueBackingSize} from "./cue-pixels.mjs";

test("cues use physical pixels and cover geometry, while preserving the logical ratio",()=>{
  assert.deepEqual(cueBackingSize(1920,920,1,"cover"),{width:1920,height:1080});
  assert.deepEqual(cueBackingSize(1920,920,1,"contain"),{width:1648,height:927});
  assert.deepEqual(cueBackingSize(1280,720,2,"cover"),{width:2560,height:1440});
});
test("minimum and maximum texture budgets keep exact 16:9 dimensions",()=>{
  assert.deepEqual(cueBackingSize(390,640,2,"contain"),{width:960,height:540});
  assert.deepEqual(cueBackingSize(8192,4480,2,"cover"),{width:2560,height:1440});
});

test("a companion preview uses a 4K surface without increasing the gameplay cue budget",()=>{
  assert.deepEqual(cueBackingSize(3840,1980,1,"cover",240),{width:3840,height:2160});
  assert.deepEqual(cueBackingSize(3840,1980,1,"cover"),{width:2560,height:1440});
});
