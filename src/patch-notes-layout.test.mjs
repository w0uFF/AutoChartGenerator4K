import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const html = readFileSync(new URL("../patch-notes.html", import.meta.url), "utf8");

test("current and future release cards follow the established summary and full-details layout", () => {
  const cards = [...html.matchAll(/<article\b[^>]*\bid="v(\d+)-(\d+)"[^>]*>([\s\S]*?)<\/article>/g)];
  const current = cards.filter(([, major, minor]) => Number(major) > 8 || major === "8" && Number(minor) >= 62);
  assert.ok(current.length >= 4, "Expected the recent release groups");
  for (const [_, major, minor, card] of current) {
    const version = major + "." + minor;
    assert.equal((card.match(/class="patch-overview"/g) ?? []).length, 1, version);
    assert.equal((card.match(/<details\b/g) ?? []).length, 1, version);
    assert.match(card, /<\/ul>\s*<\/div>\s*<details class="patch-details"><summary>Full details<\/summary>/, version);
    const details = /<div class="patch-detail-body">([\s\S]*?)<\/div><\/details>/.exec(card)?.[1];
    assert.ok(details, version);
    assert.match(details, /<h3>[^<]+<\/h3>\s*<p>/, version);
    assert.doesNotMatch(details, /class="patch-(?:tag|changes)/, version);
  }
});

test("the app and lobby build label matches the newest patch note", () => {
  const app = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const newest = /class="patch-version">([^<]+)<\//.exec(html)?.[1]?.match(/\d+\.\d+/g)?.at(-1);
  const footer = /class="[^"]*\bpf-release\b[^"]*">v(\d+\.\d+) Beta<\//.exec(app)?.[1];
  assert.ok(newest && footer, "Expected a published patch version and app build label");
  assert.equal(footer, newest);
});


test("the 9.37 navigation and playfield batch stays in one linked release note", () => {
  const group = /<article class="patch-entry" id="v9-40"[\s\S]*?<\/article>/.exec(html)?.[0];
  assert.ok(group);
  assert.match(group, /class="patch-version">9\.37–9\.\d+ Beta</);
  const versions = /<nav class="patch-index"[\s\S]*?<\/nav>/.exec(html)?.[0];
  assert.equal((versions?.match(/href="#v9-(?:37|38|39|40|41|42|43|44|45|46|47|48|49|50|51|52|53|54|55)"/g) ?? []).length, 1);
  for (const id of ["37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "50", "51", "52", "53", "54", "55"]) {
    assert.equal((html.match(new RegExp(`id="v9-${id}"`, "g")) ?? []).length, 1);
    assert.ok(group.includes(`id="v9-${id}"`));
  }
});

test("the accessible GitHub recap matches the six cards shown in the game", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const block = html.split('<h2 id="patch-recap-title">')[1].split('</div>')[0];
  const cards = [...block.matchAll(/<section><h3>(.*?)<\/h3><p>(.*?)<\/p><\/section>/g)]
    .map(([, heading, content]) => heading + ". " + content.replace(/<[^>]+>/g, ""));
  const text = readme.split("<summary>Read the recap as text</summary>")[1].split("</details>")[0];
  const lines = [...text.matchAll(/^- \*\*(.*?)\*\* (.*)$/gm)]
    .map(([, heading, content]) => heading + " " + content.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"));
  assert.equal(cards.length, 6);
  assert.deepEqual(lines, cards);
  assert.match(readme, /assets\/docs\/wuffbeat-game-recap\.png\)\]\(https:\/\/wuffbeat\.org\/\?view=patch-notes#v6-71\)/);
});
