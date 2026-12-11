import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STAGE_DOGS } from "./stage-dog-roster.mjs";
import { dogSpecialtyCards, dogSpecialtyGridMarkup, dogsSettingsMarkup } from "./settings-dogs.mjs";
import { guideMatchScore } from "./player-guide-atlas.mjs";

test("Options and the Dogs chapter share nine portrait cards with patterns and examples", () => {
  const cards = dogSpecialtyCards(STAGE_DOGS);
  const guide = dogSpecialtyGridMarkup(STAGE_DOGS, {heading:"h4"});
  const options = dogsSettingsMarkup(STAGE_DOGS);
  assert.equal(cards.length, 9);
  assert.equal(new Set(cards.map(({id}) => id)).size, 9);
  for (const {id, name, breed, specialty, description, example} of cards) {
    assert.ok([id, name, breed, specialty, description, example].every(Boolean));
    assert.ok(guide.includes(`<h4>${name}</h4>`));
    assert.ok(options.includes(`<h5>${name}</h5>`));
    for (const markup of [guide, options]) {
      assert.ok(markup.includes(`data-companion-art="${id}"`));
      assert.ok(markup.includes(`Example: ${example}`));
    }
    assert.ok(guideMatchScore(specialty, {title:"WuffMania rival specialties", keywords:"dog", copy:guide}) > 0);
  }
});

test("Dogs has a dedicated chapter and the mode picker has no Back control", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /id="guide-dogs" data-guide-chapter/);
  assert.match(html, /<option value="guide-dogs">Dogs<\/option>/);
  assert.match(html, /href="#guide-dogs" class="guide-chapter-card\b[^"]*"/);
  assert.match(html, /id="guideOpenMastery" data-guide-jump="dog-mastery"/);
  assert.doesNotMatch(html, /id="leaveFreePlayModes"/);
});
