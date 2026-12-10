import {test} from "node:test";
import assert from "node:assert/strict";
import {readVrAppearance,writeVrAppearance,isVrAppearanceKey} from "./appearance.mjs";

test("VR options read legacy gate and haptics choices, and partial edits preserve them",()=>{
  const values=new Map([["wuffbeat.kibble-run.gates","off"]]);
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  assert.deepEqual(readVrAppearance(storage),{dog:"brahtan",gates:false,haptics:true});
  assert.equal(writeVrAppearance({dog:"bleiz",haptics:false},storage),true);
  assert.deepEqual(readVrAppearance(storage),{dog:"bleiz",gates:false,haptics:false});
  assert.equal(isVrAppearanceKey("wuffbeat.kibble-run.dog"),true);
  assert.equal(isVrAppearanceKey("wuffhero-controls-v1"),false);
  writeVrAppearance({dog:"invalid"},storage);
  assert.equal(readVrAppearance(storage).dog,"brahtan");
});
