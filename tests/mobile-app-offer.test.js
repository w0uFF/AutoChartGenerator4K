import test from 'node:test';
import assert from 'node:assert/strict';
import {mobileAppOffer} from '../src/mobile-app-offer.js';

const base='https://w0uff.github.io/AutoChartGenerator4K/';
const android={userAgent:'Mozilla/5.0 (Android 15)'};
const ipad={userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5};
const mac={userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:0};
test('app offers are optional, platform-specific, and require a configured release',()=>{
 const releases={base,android:'downloads/WuffBeat.apk',apple:'https://testflight.apple.com/join/ABc123de'};
 assert.equal(mobileAppOffer({navigator:android,base}),null);
 assert.equal(mobileAppOffer({navigator:mac,...releases}),null);
 assert.match(mobileAppOffer({navigator:android,...releases}).href,/AutoChartGenerator4K\/downloads\/WuffBeat\.apk$/);
 assert.equal(mobileAppOffer({navigator:ipad,...releases}).href,releases.apple);
 assert.equal(mobileAppOffer({navigator:{userAgent:'Android WuffBeatNative/1'},...releases}),null);
});
test('does not send a mobile visitor to an unrecognized app download',()=>{
 assert.equal(mobileAppOffer({navigator:ipad,base,apple:'https://example.com/app'}),null);
 assert.equal(mobileAppOffer({navigator:android,base,android:'https://example.com/WuffBeat.apk'}),null);
 assert.equal(mobileAppOffer({navigator:android,base,android:'javascript:alert(1)'}),null);
});
