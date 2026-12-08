import test from "node:test";
import assert from "node:assert/strict";
import {CINEMATIC_LANGUAGES,normalizeCinematicLanguage,resolveCinematicLanguage} from "./cinematic-language.mjs";

test("Auto uses a supported browser language and stays off for an English preference",()=>{
  assert.equal(resolveCinematicLanguage("auto",["fr-CA","en-US"]),"fr");
  assert.equal(resolveCinematicLanguage("auto",["en-AU","fr"]),null);
  assert.equal(resolveCinematicLanguage("auto",["ga-IE","de-DE","en"]),"de");
  assert.equal(resolveCinematicLanguage("auto",["ja-JP"]),"ja");
  assert.equal(resolveCinematicLanguage("auto",["xx","en"]),null);
  assert.equal(resolveCinematicLanguage("",[]),null);
});
test("manual subtitle selections override browser language and always survive normalization",()=>{
  for(const lang of Object.keys(CINEMATIC_LANGUAGES)){
    assert.equal(normalizeCinematicLanguage(lang),lang);
    assert.equal(resolveCinematicLanguage(lang,["fr-FR"]),lang);
  }
  assert.equal(resolveCinematicLanguage("off",["fr-FR"]),null);
  assert.equal(normalizeCinematicLanguage("constructor"),"auto");
});
