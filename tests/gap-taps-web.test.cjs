const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const src = fs.readFileSync(path.resolve(__dirname, '../runtime/game-exp6-81.js'), 'utf8');
const slice = (a,b) => {
  const x = src.indexOf(a), y = src.indexOf(b,x+1);
  assert(x >= 0 && y > x);
  return src.slice(x,y);
};
const env = {URL, crypto: require('node:crypto').webcrypto, publicOpponentAppearance: () => ({}), validCampaignCompanion: () => false};
vm.runInNewContext([
  slice('var RAW_MAX =', '// src/multiplayer-lobby-art.js'),
  slice('var WINDOWS =', 'var AudioClock ='),
  slice('var DEFAULT_KEYS =', '// src/run-replay.js'),
  slice('var MAX_REPLAY_EVENTS =', '// src/'),
  slice('var DEFAULT_PLAYER_NAME =', '// src/multiplayer-replay.js'),
  slice('var REPLAY_CHUNK_EVENTS =', '// src/multiplayer-setlist.js')
].join('\n'),env);
const {JudgeEngine, GAP_TAP_SCORING, EMPTY_PRESS_SCORING, verifyOpponentReplay} = env;
const chart = {notes: [{t:1,lane:0},{t:2,lane:0},{t:3,lane:2,end:4}]};
const make = (rule = GAP_TAP_SCORING, modifier, c=chart) => new JudgeEngine(c,{emptyPressScoring:rule,modifier});
test('taps before, between and after notes have no effect when no head is due', () => {
  const e=make();
  assert.equal(e.hit(3,.1),null);
  assert.equal(e.hit(0,1),'Marvelous');
  const snapshot=[e.combo,e.score,e.accuracy,e.events.length,e.emptyPresses];
  for (const [lane,t] of [[0,1.05],[1,1.12],[3,1.7]]) assert.equal(e.hit(lane,t),null);
  assert.deepEqual([e.combo,e.score,e.accuracy,e.events.length,e.emptyPresses],snapshot);
  e.hit(0,2); e.hit(2,3);
  assert.equal(e.hit(1,3.55),null);
  e.release(2,4);
  assert.equal(e.hit(3,4.2),null);
  assert.equal(e.result().score,1000000);
});
test('extra keys during one note break combo in either input order', () => {
  for (const lanes of [[0,1],[1,0],[0,1,2,3],[2,1,0,3]]) {
    const e=make();e.hit(0,1);
    for(const [i,lane] of lanes.entries()) assert.equal(e.hit(lane,2+i*.001), lane===0?'Marvelous':'Miss');
    assert.equal(e.combo,0);
    assert.equal(e.counts.Marvelous,2);
    assert.equal(e.emptyPresses,lanes.length-1);
  }
});
test('real chords are valid; holding a note does not make the entire tail a hit window', () => {
  const e=make(GAP_TAP_SCORING,'standard',{notes:[{t:1,lane:0},{t:1,lane:1},{t:2,lane:0,end:3}]});
  assert.equal(e.hit(0,1),'Marvelous'); assert.equal(e.hit(1,1.002),'Marvelous');
  assert.equal(e.combo,2);assert.equal(e.emptyPresses,0);
  assert.equal(e.hit(0,2),'Hold'); assert.equal(e.hit(1,2.005),'Miss');
  assert.equal(e.hit(1,2.5),null); assert.equal(e.release(0,3),'Marvelous');
  assert.equal(e.result().score,750000);
});
test('wrong lane still penalized when a note is hittable; windows follow modifiers', () => {
  assert.equal(make().hit(1,.86),'Miss');
  assert.equal(make(GAP_TAP_SCORING,'strict-timing').hit(1,.86),null);
  assert.equal(make(GAP_TAP_SCORING,'lenient-timing').hit(1,.82),'Miss');
  const e=make();e.hit(3,1.4); assert.equal(e.counts.Miss,1); assert.equal(e.emptyPresses,0);
});
test('older scores and network replay packets keep their scoring rule', () => {
  const events=[{type:'hit',t:.3,lane:2},{type:'hit',t:1,lane:0}];
  const c={notes:[{t:1,lane:0}]};
  for (const [rule,score] of [[null,1000000],[EMPTY_PRESS_SCORING,500000],[GAP_TAP_SCORING,1000000]]) {
    const e=make(rule,'standard',c);
    const receiver=env.makeRoomReplayReceiver();
    let replay;
    for(const p of env.roomReplayPackets({events,offset:0,speed:1.55,emptyPressScoring:rule})) replay=receiver(p);
    for(const input of events)e.hit(input.lane,input.t);
    const result=e.result();
    assert.equal(result.score,score);
    assert.equal(replay.emptyPressScoring??null,rule);
    assert(verifyOpponentReplay(c,replay,result,'standard',null,rule));
    assert(!verifyOpponentReplay(c,replay,result,'standard',null,rule===null?GAP_TAP_SCORING:null));
  }
  assert.equal(env.negotiateEmptyPressScoring({emptyPressScoring:EMPTY_PRESS_SCORING,gapTapScoring:GAP_TAP_SCORING}),GAP_TAP_SCORING);
  assert.equal(env.negotiateEmptyPressScoring({emptyPressScoring:EMPTY_PRESS_SCORING}),EMPTY_PRESS_SCORING);
  assert.equal(env.negotiateEmptyPressScoring({emptyPressScoring:'unknown'}),null);
});
test('a perfect 50-note chart and a perfect 500-note chart both reach one million', () => {
  for (const length of [50,500]) {
    const notes=Array.from({length},(_,i)=>({t:1+i*.25,lane:i%4,...(i%10===0?{end:1+i*.25+.1}:{})}));
    const e=make(GAP_TAP_SCORING,'standard',{notes});
    for (const note of notes) { e.hit(note.lane,note.t); if(note.end)e.release(note.lane,note.end); }
    assert.equal(e.result().score,1000000);
  }
});
