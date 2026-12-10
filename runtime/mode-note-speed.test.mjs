import {test} from "node:test";
import assert from "node:assert/strict";
import {readModeSpeed,heroSpeedKey,vrSpeedKey} from "./mode-note-speed.mjs";

test("WuffHero and KibbleRunVR keep independent scroll speed preferences",()=>{
  const values=new Map([[heroSpeedKey,"150"],[vrSpeedKey,"85"]]);
  const storage={getItem:key=>values.get(key)};
  assert.equal(readModeSpeed("hero",storage),150);
  assert.equal(readModeSpeed("vr",storage),85);
  values.set(heroSpeedKey,"130");
  assert.equal(readModeSpeed("hero",storage),130);
  assert.equal(readModeSpeed("vr",storage),85);
  values.delete(heroSpeedKey);
  assert.equal(readModeSpeed("hero",storage),100);
  assert.equal(readModeSpeed("vr",{getItem(){throw Error();}}),100);
});
