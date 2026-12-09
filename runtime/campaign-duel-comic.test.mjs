import {test} from "node:test";
import assert from "node:assert/strict";
import {duelComicScript, playCampaignDuelComic, DUEL_COMIC_MS, DUEL_COMIC_ASK_MS, DUEL_COMIC_REPLY_MS, DUEL_COMIC_RETURN_MS, DUEL_COMIC_HOLD_MS} from "./campaign-duel-comic.mjs";

const brahtan = {id:"beauceron",name:"Brahtan",player:"Alex"};
const bloom = {id:"collie",name:"Bloom",player:"Jo"};
const siouda = {id:"aussie",name:"Siouda"};

test("a solo encounter names the correct individual speaker in each panel", () => {
  const [ours, theirs] = duelComicScript({companion:brahtan,rival:siouda});
  assert.equal(ours.kind,"companion");
  assert.equal(ours.cast[ours.speaker].name,"Brahtan");
  assert.equal(theirs.kind,"rival");
  assert.equal(theirs.cast[theirs.speaker].name,"Siouda");
  assert.match(ours.quote,/band/i);
  assert.ok(theirs.quote.length < 60);
});

test("a co-op encounter includes up to four participants on each side and selects a real named speaker", () => {
  const companions = [brahtan,bloom,{id:"husky",name:"Gamine",player:"Pat"},{id:"beagle",name:"Biscuit",player:"Lee"}];
  const rivals = [siouda,{id:"staffie",name:"Billie"},{id:"swiss",name:"Bleiz"},{id:"malinois",name:"Spike"}];
  const options = {companions,rivals,stageIndex:4,stageCount:7,runId:"friend-run"};
  const [ours,theirs] = duelComicScript(options);
  assert.deepEqual(ours.cast.map(row=>row.player),["Alex","Jo","Pat","Lee"]);
  assert.deepEqual(theirs.cast.map(row=>row.name),["Siouda","Billie","Bleiz","Spike"]);
  for(const frame of [ours,theirs]) assert.ok(frame.cast[frame.speaker]);
  assert.deepEqual(duelComicScript(options),[ours,theirs]);
});

test("the ordinary story builds toward cooperation without spoiling the finale", () => {
  for (const stageCount of [3,5,7,24]) {
    for (const runId of ["", "three-friends", "second-try", "all-tracks", "check-5"]) {
      const render = stageIndex => duelComicScript({companion:brahtan,rival:siouda,stageIndex,stageCount,runId}).map(panel=>panel.quote).join(" ");
      assert.match(render(0),/band|lead|mic/i);
      assert.match(render(Math.floor((stageCount-1)/2)),/bowls|kibble|cupboard/i);
      assert.match(render(Math.floor((stageCount-1)/2)),/beat/i);
      assert.match(render(stageCount-1),/together/i);
      assert.match(render(stageCount-1),/kibble/i);
      for (let index=0; index<stageCount; index++) assert.doesNotMatch(render(index),/Purrgath|spaceship|\bcat\b|\bbeam\b|\bUFO\b/i);
    }
  }
});

test("invalid teams and unknown asset ids fail closed",async () => {
  assert.deepEqual(duelComicScript({companion:brahtan}),[]);
  assert.equal((await playCampaignDuelComic({companion:brahtan})),"finished");
  assert.equal((await playCampaignDuelComic({signal:AbortSignal.abort()})),"aborted");
  const [ours] = duelComicScript({companions:[null,{id:"../bad",name:"  ",player:" a ".repeat(120)}],rival:siouda});
  assert.equal(ours.cast[0].id,null);
  assert.equal(ours.cast[0].name,"Companion");
  assert.ok(Array.from(ours.cast[0].player).length<=24);
});

test("the visible reply has real reading time and accessibility can skip first", () => {
  assert.ok(DUEL_COMIC_ASK_MS>=700);
  assert.ok(DUEL_COMIC_REPLY_MS-DUEL_COMIC_ASK_MS>=3000);
  assert.ok(DUEL_COMIC_RETURN_MS-DUEL_COMIC_REPLY_MS>=3000);
  assert.ok(DUEL_COMIC_MS-DUEL_COMIC_RETURN_MS>=500);
});

test("Rivals cue only known licensed effects and keep the story playable without sound", () => {
  const effects = new Set();
  for(let stageIndex=0;stageIndex<7;stageIndex++)for(let seed=0;seed<12;seed++){
    const frames=duelComicScript({companion:brahtan,rival:siouda,stageIndex,stageCount:7,runId:"foley-"+seed});
    assert.ok(frames.every(frame=>frame.quote.length>0&&frame.quote.length<=65));
    for(const frame of frames)effects.add(frame.effect);
  }
  for(const name of ["clink","tap","thud","rustle",null])assert.ok(effects.has(name));
  assert.equal(effects.size,5);
});
