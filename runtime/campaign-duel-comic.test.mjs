import {test} from "node:test";
import assert from "node:assert/strict";
import {rivalComicTiming,rivalBubbleDuration,rivalStoryBeat,pickRivalExchange,RIVAL_DIALOGUE} from "./rival-dialogue.mjs";
import {duelComicScript, playCampaignDuelComic, DUEL_COMIC_HOLD_MS} from "./campaign-duel-comic.mjs";

const brahtan = {id:"beauceron",name:"Brahtan",player:"Alex"};
const bloom = {id:"collie",name:"Bloom",player:"Jo"};
const siouda = {id:"aussie",name:"Siouda"};

test("a solo encounter names the correct individual speaker in each panel", () => {
  const [ours, theirs] = duelComicScript({companion:brahtan,rival:siouda});
  assert.equal(ours.kind,"companion");
  assert.equal(ours.cast[ours.speaker].name,"Brahtan");
  assert.equal(theirs.kind,"rival");
  assert.equal(theirs.cast[theirs.speaker].name,"Siouda");
  assert.ok(ours.quote.length > 10);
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
      assert.match(render(0),/band|lead|mic|rug|solo|bow tie|encore|last song|stool/i);
      assert.match(render(Math.floor((stageCount-1)/2)),/bowls?|kibble|cupboard|crumb/i);
      assert.match(render(Math.floor((stageCount-1)/2)),/beat|thumping/i);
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

test("reading time follows the visible line, not a fixed cut hold", () => {
  const short = rivalBubbleDuration("Deal!", "en");
  const long = rivalBubbleDuration("On en joue un dernier, puis on récupère les croquettes ensemble.", "fr");
  assert.ok(short >= 1250 && long > short && long <= 3250);
  assert.ok(rivalBubbleDuration("じゃあ、いっしょに探しに行こう。","ja")>=1250);
  const t = rivalComicTiming(["One more song?", "Deal!"],"en");
  assert.equal(t.ask,410);
  assert.equal(t.clear-t.reply,short);
  assert.equal(t.end-t.clear,470);
  assert.ok(t.end<5000);
  assert.equal(DUEL_COMIC_HOLD_MS,850);
});

test("six premises per story beat have independent opening and answer variants in EN and FR", () => {
  for(const [phase,pool] of Object.entries(RIVAL_DIALOGUE)){
    assert.equal(pool.length,6,phase);
    for(const entry of pool) for(const lang of ["en","fr"]){
      assert.equal(new Set(entry[lang][0]).size,2,entry.id);
      assert.equal(new Set(entry[lang][1]).size,3,entry.id);
    }
    const seen=new Set(), combinations=new Set();
    for(let i=0;i<6;i++) seen.add(pickRivalExchange(phase,i,"testing","en").id);
    assert.equal(seen.size,6);
    for(let i=0;i<1000;i++){
      const en=pickRivalExchange(phase,0,"fresh-"+i,"en"),fr=pickRivalExchange(phase,0,"fresh-"+i,"fr-FR");
      assert.equal(en.id,fr.id);
      assert.notDeepEqual(en.quotes,fr.quotes);
      combinations.add(en.quotes.join("|"));
    }
    assert.ok(combinations.size>=35,phase);
  }
  for(const len of [3,5,7,24]){
    assert.equal(rivalStoryBeat(0,len-1).phase,"lead");
    assert.equal(rivalStoryBeat(Math.max(1,Math.floor((len-1)/2)),len-1).phase,"signal");
    assert.equal(rivalStoryBeat(len-1,len-1).phase,"together");
  }
});

test("captions are localized before timing; the existing translated casts stay available", () => {
  const common={companion:brahtan,rival:siouda,runId:"l10n"};
  const en=duelComicScript(common);
  for (const lang of ["fr-FR","de","es","it","ja","pt-BR","ru","zh"]) {
    const local=duelComicScript({...common,subtitleLanguage:lang});
    assert.notDeepEqual(local.map(f=>f.quote),en.map(f=>f.quote),lang);
    assert.ok(rivalComicTiming(local.map(f=>f.quote),lang).end<8500);
  }
});

test("Rivals cue only known licensed effects and keep the story playable without sound", () => {
  const effects = new Set();
  for(let stageIndex=0;stageIndex<7;stageIndex++)for(let seed=0;seed<12;seed++){
    const frames=duelComicScript({companion:brahtan,rival:siouda,stageIndex,stageCount:7,runId:"foley-"+seed});
    assert.ok(frames.every(frame=>frame.quote.length>0&&frame.quote.length<=82));
    for(const frame of frames)effects.add(frame.effect);
  }
  for(const name of ["clink","tap","thud","rustle",null])assert.ok(effects.has(name));
  assert.equal(effects.size,5);
});
