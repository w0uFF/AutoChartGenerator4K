import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CHART_MODES,DEFAULT_CHART_MODE,LEGACY_FULL_VERSION,chartMode} from '../src/engine-modes.js';
import {fetchYouTubeSetup} from '../src/youtube-import.js';

test('public chart modes promote the layered generator to Stable and preserve Tap only',()=>{
 assert.deepEqual(Object.values(CHART_MODES).map(m=>m.label),['Stable · Full','Beta · Tap only']);
 assert.equal(DEFAULT_CHART_MODE,'layered');
 for(const stale of ['audited','current','tap','phrase','musical','holds','exp2',null,'__proto__'])assert.equal(chartMode(stale),'layered');
 assert.equal(chartMode('exp3'),'exp3');
 assert.equal(chartMode('layered'),'layered');
});
test('local automatic pairing recognizes only usable setup responses from loopback',async()=>{
 const code='abcdefghijklmnopqrstuv';
 const result=await fetchYouTubeSetup({request:async(url,options)=>{
  assert.equal(url,'http://127.0.0.1:8937/v2/setup');
  assert.equal(options.credentials,'omit');
  assert.equal(options.targetAddressSpace,'loopback');
  return Response.json({version:2,status:'ready',code});
 }});
 assert.equal(result.code,code);
 await assert.rejects(fetchYouTubeSetup({request:async()=>Response.json({version:2,status:'ready',code:'invalid'})}),/pairing/);
});

test('titles mark Tap only but leave Full and unrelated song names alone',async()=>{
 const {chartTitle,legacyChartTitle}=await import('../src/engine-modes.js');
 const full=LEGACY_FULL_VERSION,taps=CHART_MODES.exp3.version;
 assert.equal(chartTitle('Night Signal',full),'Night Signal');
 assert.equal(chartTitle('Night Signal',CHART_MODES.layered.version),'Night Signal');
 assert.equal(chartTitle('Night Signal · Full',full),'Night Signal · Full');
 assert.equal(chartTitle('Night Signal',taps),'Night Signal · Tap only');
 assert.equal(chartTitle('Night Signal · Tap only',taps),'Night Signal · Tap only');
 for(const suffix of [' · Full',' · Full (guide)',' · Stable · Full'])assert.equal(legacyChartTitle('Night Signal'+suffix,full),'Night Signal');
 assert.equal(legacyChartTitle('Night Signal · Beta · Tap only',taps),'Night Signal · Tap only');
 assert.equal(legacyChartTitle('Official song · Full','unknown'),'Official song · Full');
});
