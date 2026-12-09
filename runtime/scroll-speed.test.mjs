import test from "node:test";
import assert from "node:assert/strict";
import {scrollSpeedLabel,scrollSpeedSeconds,SCROLL_MIN_LEAD,SCROLL_MAX_LEAD,SCROLL_DEFAULT_LEAD,SCROLL_VALUE_MIN,SCROLL_VALUE_MAX} from "./scroll-speed.mjs";

test("the existing physical scroll lead is preserved using a recalibrated value",()=>{
  assert.equal(scrollSpeedLabel(.5),18.6);
  assert.equal(scrollSpeedSeconds(18.6),.5);
  assert.ok(Math.abs(scrollSpeedSeconds(scrollSpeedLabel(1.55))-1.55)<.002);
  assert.equal(scrollSpeedSeconds(26),9.3/26);
  assert.ok(scrollSpeedSeconds(26)<.36);
});

test("maximum scroll is over three times faster than the old ceiling",()=>{
  assert.equal(scrollSpeedSeconds(SCROLL_VALUE_MAX),SCROLL_MIN_LEAD);
  assert.equal(scrollSpeedSeconds(SCROLL_VALUE_MIN),SCROLL_MAX_LEAD);
  assert.ok(.5/scrollSpeedSeconds(60)>3.2);
});

test("the default player scroll speed is 12",()=>{
  assert.equal(scrollSpeedLabel(SCROLL_DEFAULT_LEAD),12);
  assert.equal(scrollSpeedSeconds(12),SCROLL_DEFAULT_LEAD);
  assert.equal(scrollSpeedLabel(undefined),12);
});
