import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("global navigation geometry is scoped to the top-level header at each breakpoint", () => {
  const css = read("style.css");
  assert.doesNotMatch(css, /(?:^|[{}])\s*header\s*\{/);
  assert.equal((css.match(/header:where\(body > header\)\{/g) ?? []).length, 3);
});

test("lobby chat and library filters can shrink within their frame", () => {
  const chat = read("assets/coop-room-chat.css");
  const library = read("assets/free-library-614.css");
  assert.match(chat, /\.coop-room-chat:not\(\[hidden\]\)\s*\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(chat, /\.coop-chat-log li > \*\s*\{[^}]*overflow-wrap:anywhere/);
  assert.match(library, /grid-template-columns:minmax\(180px,1fr\) max-content minmax\(0,max-content\)/);
});
