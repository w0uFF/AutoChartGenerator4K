import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs/promises';

const file = process.env.WUFFBEAT_BUNDLE ?? new URL('../runtime/game-exp6-81.js', import.meta.url);
const bundle = await fs.readFile(file, 'utf8');
const block = (start, end) => {
  const from = bundle.indexOf(start), to = bundle.indexOf(end, from + start.length);
  assert(from >= 0 && to > from, start);
  return bundle.slice(from, to);
};
const notes={notes:[{t:1,end:2,lane:0},{t:2.5,lane:1},{t:3,lane:2}]};
const replay=[
  {type:'hit',lane:0,t:1}, {type:'advance',t:2}, {type:'release',lane:0,t:2},
  {type:'hit',lane:1,t:2.5}, {type:'advance',t:3.3}
];

function session(){
  const cues=[], scheduled=[], quiet=()=>{}, board={style:{setProperty:quiet,removeProperty:quiet}};
  const gain=()=>({gain:{value:0},connect:quiet,disconnect:quiet});
  const node=event=>({buffer:event,connect:quiet,disconnect:quiet,stop:quiet,start(at){if(this.buffer?.kind)scheduled.push({kind:this.buffer.kind,at});}});
  const prefs={hit:true,miss:true,gameVolume:.08,hitVoice:'original',missVoice:'original'};
  const box=vm.createContext({
    GAMEPLAY_MODIFIERS:{standard:{id:'standard',windowScale:1,releaseGrace:.075}}, gameplayModifier:()=> 'standard',
    activeController:null, soundFx:{play:(event,_,cue)=>cues.push({event,endpoint:cue?.endpoint??null})},
    updateStageMissStreak:quiet, set:quiet, $:()=>board, store:{settings:{soundFx:prefs}}, normalizeSoundFx:()=>prefs,
    createSoundEffects:()=>({preloadHit:async()=>({kind:'hit',duration:.1}),preloadMiss:async()=>({kind:'miss',duration:.1}),play:(event,_,cue)=>cues.push({event,endpoint:cue?.endpoint??null}),stop:quiet}),
    HIT_SOUND_VOICES:['original'], FPS:50, cooldown:{hit:66,miss:115},cueTrim:{hit:.65,miss:.65},
    OfflineAudioContext:class {constructor(){this.destination={};}createGain(){return gain();}createBufferSource(){return node();}async startRendering(){return {getChannelData:()=>new Float32Array(2)};}},
  });
  const sandboxCode=[
    block('var WINDOWS = [[', 'var AudioClock = class'),
    block('var MAX_REPLAY_EVENTS = 48e3;', 'function chartFingerprint('),
    block('function eventSound(', 'function makeVoice('),
    block('var hitGrades = ', '\n}').concat('\n}'),
    block('function processEvents(', 'function paintPerformanceReadout('),
    block('function hit(l, source2) {', 'function pauseMenuHeader('),
    block('async function backgroundAudio(', 'async function renderBackgroundReplay(')
  ].join('\n');
  vm.runInContext(sandboxCode,box);
  const api=vm.runInContext('({JudgeEngine,createReplayQueue,makeReplayHitAudio,processEvents,hit,release,backgroundAudio})',box);
  const g={engine:new api.JudgeEngine(notes),started:true,pressed:[false,false,false,false],inputs:Array.from({length:4},()=>new Set()),clock:{now:()=>g.t,buffer:{}},prefs:{offset:0},recorder:{record:quiet},hudSkin:{native:true},stage:{}};
  box.game=g;
  return {api,g,cues,scheduled,gain};
}
const expected=[{event:'hit',endpoint:'head'},{event:'hit',endpoint:null},{event:'miss',endpoint:null}];

test('live input: head, regular tap and real miss sound; release stays silent but judged',()=>{
  const {api,g,cues}=session();
  g.t=1;api.hit(0,'key');api.processEvents(g,g.t);assert.equal(cues.length,1);
  g.t=1.99;api.release(0,'key');api.processEvents(g,g.t);assert.equal(cues.length,1);
  assert.equal(g.engine.completedHolds,1);
  g.t=2.5;api.hit(1,'key2');api.processEvents(g,g.t);
  g.t=3.3;g.engine.advance(g.t);api.processEvents(g,g.t);
  assert.deepEqual(cues,expected);
  assert.equal(g.engine.result(false).score,666667);
});

test('watched replay / real-time capture: queue still judges the tail without playing a cue',()=>{
  const {api,g,cues,gain}=session();
  g.replay=true;g.queue=api.createReplayQueue(replay);
  g.replayHitAudio=api.makeReplayHitAudio({createGain:gain,destination:{}},{captureGain:{connect(){},disconnect(){}}},{hitSound:true,missSound:true},true,{});
  for(const t of [1,2,2.5,3.3]){
    g.t=t;g.queue.advance(g.engine,t);api.processEvents(g,t);
  }
  assert.deepEqual(cues,expected);
  assert.equal(g.engine.completedHolds,1);
  assert.equal(g.engine.result(false).score,666667);
});

test('background export: rendered mix has no hit scheduled at the long-note tail',async()=>{
  const {api,g,scheduled}=session();
  g.replay={events:replay};g.chart=notes;g.replayPreset={hitSound:true,missSound:true};
  await api.backgroundAudio(g,0,3.5,new AbortController().signal);
  assert.deepEqual(scheduled,[{kind:'hit',at:1},{kind:'hit',at:2.5},{kind:'miss',at:3.3}]);
});
