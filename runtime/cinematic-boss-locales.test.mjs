import test from "node:test";
import assert from "node:assert/strict";
import {CINEMATIC_LANGUAGES} from "./cinematic-language.mjs";
import {BOSS_SUBTITLE_CUES,bossSubtitleAt} from "./cinematic-boss-locales.mjs";

test("the boss caption track covers the comic dialogue in each offered language",()=>{
  assert.equal(BOSS_SUBTITLE_CUES.length,11);
  for (const [i,cue] of BOSS_SUBTITLE_CUES.entries()){
    assert.ok(cue.start>=0&&cue.end>cue.start&&cue.end<=50.8);
    assert.ok(i===0||cue.start>=BOSS_SUBTITLE_CUES[i-1].end);
    assert.deepEqual(Object.keys(cue.text).sort(),Object.keys(CINEMATIC_LANGUAGES).sort());
    for (const lang of Object.keys(CINEMATIC_LANGUAGES))
      assert.equal(bossSubtitleAt(cue.start,lang),cue.text[lang]);
  }
});
test("captions clear between lines, at the end and with subtitles off",()=>{
  assert.equal(bossSubtitleAt(5,"fr"),"");
  assert.equal(bossSubtitleAt(33,"fr"),"");
  assert.equal(bossSubtitleAt(50.12,"en"),"");
  assert.equal(bossSubtitleAt(9,null),"");
  assert.equal(bossSubtitleAt(9,"off"),"");
  assert.equal(bossSubtitleAt(9,"fr-CA"),BOSS_SUBTITLE_CUES[0].text.fr);
  assert.equal(bossSubtitleAt(9,"xx"),BOSS_SUBTITLE_CUES[0].text.en);
  assert.notEqual(bossSubtitleAt(10.3,"fr"),BOSS_SUBTITLE_CUES[0].text.fr);
});
