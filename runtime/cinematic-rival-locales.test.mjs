import test from "node:test";
import assert from "node:assert/strict";
import {rivalSubtitle, LEGACY_RIVAL_LINES} from "./cinematic-rival-locales.mjs";

test("all 28 rival dialogue lines have distinct localized coverage in nine languages",()=>{
  const quotes=new Set(LEGACY_RIVAL_LINES);
  assert.equal(quotes.size,28);
  for(const lang of ["fr","es","de","it","pt","zh","ja","ko","ru"]){
    const translations=new Set();
    for(const quote of quotes){
      const localized=rivalSubtitle(quote,lang);
      assert.ok(localized&&localized!==quote,`${lang}: ${quote}`);
      assert.ok(Array.from(localized).length<=80,`${lang}: ${localized}`);
      translations.add(localized);
    }
    assert.equal(translations.size,28);
  }
  assert.equal(rivalSubtitle("My bowl’s empty. Yours too?","es-MX"),"Mi cuenco está vacío. ¿El tuyo también?");
  assert.equal(rivalSubtitle("My bowl’s empty. Yours too?","en-US"),"My bowl’s empty. Yours too?");
  assert.equal(rivalSubtitle("Unknown quote","fr"),"Unknown quote");
});
