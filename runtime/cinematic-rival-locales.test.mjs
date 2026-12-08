import test from "node:test";
import assert from "node:assert/strict";
import {duelComicScript} from "./campaign-duel-comic.mjs";
import {rivalSubtitle} from "./cinematic-rival-locales.mjs";

test("all 42 rival dialogue lines have distinct localized coverage in nine languages",()=>{
  const quotes=new Set();
  for(const [stageIndex,pack] of [[0,false],[1,false],[1,true],[3,false],[6,false]]){
    for(let i=0;i<100;i++){
      const rows=duelComicScript({companions:[{id:"beagle"},{id:"corgi"}].slice(0,pack?2:1),
        rivals:[{id:"staffie"}],stageIndex,stageCount:7,runId:"script-"+i});
      for(const row of rows)quotes.add(row.quote);
    }
  }
  assert.equal(quotes.size,42);
  for(const lang of ["fr","es","de","it","pt","zh","ja","ko","ru"]){
    const translations=new Set();
    for(const quote of quotes){
      const localized=rivalSubtitle(quote,lang);
      assert.ok(localized&&localized!==quote,`${lang}: ${quote}`);
      assert.ok(Array.from(localized).length<=80,`${lang}: ${localized}`);
      translations.add(localized);
    }
    assert.equal(translations.size,42);
  }
  assert.equal(rivalSubtitle("I brought a drum.","es-MX"),"He traído un tambor.");
  assert.equal(rivalSubtitle("I brought a drum.","en-US"),"I brought a drum.");
  assert.equal(rivalSubtitle("Unknown quote","fr"),"Unknown quote");
});
