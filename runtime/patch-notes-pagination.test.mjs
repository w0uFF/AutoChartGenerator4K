import test from "node:test";
import assert from "node:assert/strict";
import { getPatchPage, getPatchPageUrl } from "./patch-notes-pagination.mjs";

const pages = new Map([
  ["v9-40", 1],
  ["v9-42", 1],
  ["v9-09", 2],
  ["v8-79", 3],
  ["v6-71", 1],
  ["v6-68", 1],
]);

test("version anchors and legacy aliases win over page numbers", () => {
  const url = new URL("https://wuffbeat.org/?view=patch-notes&patchPage=2#v9-42");
  assert.equal(getPatchPage(url, pages, 8), 1);
  url.hash = "#v8-79";
  assert.equal(getPatchPage(url, pages, 8), 3);
  url.hash = "#%76%36-68";
  assert.equal(getPatchPage(url, pages, 8), 1);
  url.hash = "#%";
  assert.equal(getPatchPage(url, pages, 8), 2);
});

test("bad or stale page counts fall back to a valid page", () => {
  const url = new URL("https://wuffbeat.org/patch-notes.html?plain=1");
  for (const raw of ["", "0", "xyz", "-4", "1.5"]) {
    url.searchParams.set("patchPage", raw);
    assert.equal(getPatchPage(url, pages, 8), 1, raw);
  }
  url.searchParams.set("patchPage", "999");
  assert.equal(getPatchPage(url, pages, 8), 8);
});

test("page URLs preserve the existing route and clear sticky version hashes", () => {
  const standalone = new URL("https://wuffbeat.org/patch-notes.html?plain=1#v8-79");
  const inGame = new URL("https://wuffbeat.org/?view=patch-notes&patchPage=4#v8-79");
  assert.equal(getPatchPageUrl(standalone, 4).href, "https://wuffbeat.org/patch-notes.html?plain=1&patchPage=4");
  assert.equal(getPatchPageUrl(inGame, 1).href, "https://wuffbeat.org/?view=patch-notes");
  assert.equal(inGame.hash, "#v8-79");
});
