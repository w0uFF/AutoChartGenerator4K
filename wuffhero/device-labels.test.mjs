import {test} from "node:test";
import assert from "node:assert/strict";
import {inputCap,controllerFamily} from "./device-labels.mjs";
const input=(index)=>({kind:"button",index});
test("recognized standard controls use labels for their hardware",()=>{
  assert.equal(inputCap(input(0),{id:"Xbox Controller",mapping:"standard"}),"A");
  assert.equal(inputCap(input(0),{id:"Sony DualSense",mapping:"standard"}),"✕ Cross");
  assert.equal(inputCap(input(0),{id:"Sony DualSense",mapping:""}),"Button 1");
  assert.equal(controllerFamily({id:"Riffmaster Xbox"}),"guitar");
});
test("a mapped guitar cap labels the physical input, not its current action",()=>{
  const pad={id:"CRKD Gibson Les Paul",mapping:"standard"};
  const labels=[{input:input(6),label:"Green fret"},{input:input(2),label:"Blue fret"}];
  assert.equal(inputCap(input(6),pad,labels),"Green fret");
  assert.equal(inputCap(input(2),pad,labels),"Blue fret");
  assert.equal(inputCap(input(1),pad,labels),"Button 2");
});
