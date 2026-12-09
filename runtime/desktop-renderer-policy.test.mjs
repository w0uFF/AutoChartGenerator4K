import test from "node:test";
import assert from "node:assert/strict";
import {desktopRendererPolicy,webglBacking} from "./desktop-renderer-policy.mjs";
const stage = name => ({kind:"Three.js WebGL", r:{getContext:()=>({
  getExtension:()=>name===null?null:{UNMASKED_RENDERER_WEBGL:1},
  getParameter:()=>name
})}});

test("only positive software evidence changes desktop Auto",()=>{
  for(const name of ["ANGLE (Intel, Intel Iris Xe Graphics D3D11)","ANGLE (NVIDIA, GeForce RTX 5080)","ANGLE (AMD, Radeon RX 6800 XT)",null]){
    const policy=desktopRendererPolicy();
    assert.equal(policy.reject(stage(name),"auto"),false);
    assert.equal(policy.avoid("auto"),false);
  }
  for(const name of ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))","llvmpipe (LLVM 21)","Microsoft Basic Render Driver"]){
    const policy=desktopRendererPolicy();
    assert.equal(policy.reject(stage(name),"webgl"),false);
    assert.equal(policy.avoid("auto"),false);
    assert.equal(policy.reject(stage(name),"auto"),true);
    assert.equal(policy.avoid("auto"),true);
    assert.equal(policy.avoid("webgl"),false);
  }
  assert.equal(webglBacking({kind:"Canvas 2D · Auto fallback"}),"not-webgl");
  assert.equal(webglBacking({kind:"Three.js WebGL",r:{getContext(){throw Error("GPU unavailable");}}}),"unknown-webgl");
});
