import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { guideMatchScore, normalizeGuideText } from "../runtime/player-guide-atlas.mjs";

test("search ignores case, accents and punctuation", () => {
  assert.equal(normalizeGuideText("  MÉDAL-Points / Co-op  "), "medal points co op");
});
test("search requires every word and prioritizes title over body copy", () => {
  const title = { title: "Companion Mastery and the Medal Shop", keywords: "", copy: "" };
  const mention = { title: "Campaign", keywords: "", copy: "Earn medal points in the shop" };
  assert.ok(guideMatchScore("medal shop", title) > guideMatchScore("medal shop", mention));
  assert.equal(guideMatchScore("medal banana", mention), 0);
});
test("aliases can locate an entry without matching the visible heading", () => {
  assert.ok(guideMatchScore("sustain", { title: "Long notes", keywords: "hold sustain release", copy: "" }) > 0);
});
test("every chapter and topic is uniquely linkable; existing Guide actions still exist", () => {
  const markup = readFileSync(new URL("../index.html", import.meta.url), "utf8").split('id="playerGuideView"')[1].split('id="patchNotesView"')[0];
  const identifiers = [...markup.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(identifiers).size, identifiers.length);
  assert.equal([...markup.matchAll(/ data-guide-chapter /g)].length, 8);
  for (const id of ["guideBack", "guidePlay", "guideScrollSpeed", "guideHighway", "guide-bots", "guide-campaign-runs", "guide-holds"]) assert.ok(identifiers.includes(id), id);
  for (const [, id] of markup.matchAll(/href="#([^"]+)" data-guide-link/g)) assert.ok(identifiers.includes(id), id);
});

test("each scoring mode has a distinct tab, searchable target and verified rule", async () => {
  const guide=readFileSync(new URL("../index.html",import.meta.url),"utf8").split('id="guide-mode-scoring"')[1].split('id="guide-calibration"')[0];
  const {timingWindow}=await import("../vr-a/chart.mjs");
  const tabs=[["mania","million","1,000,000"],["hero","hero-score","±100 ms"],["vr","vr-score",`±${timingWindow*1000} ms`]];
  for(const [tab,id,rule] of tabs){
    assert(guide.includes(`id="guide-tab-${tab}" aria-controls="guide-${id}"`));
    const panel=guide.split(`id="guide-${id}"`)[1].split("</section>")[0];
    assert(panel.includes(rule),id);
    assert(panel.includes('data-guide-entry'),id);
  }
  assert.equal((guide.match(/aria-selected="true"/g)??[]).length,1);
});
