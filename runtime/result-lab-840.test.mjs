import { test } from "node:test";
import assert from "node:assert/strict";
import { createResultTimeline, mountResultLab } from "./result-lab-840.mjs";

class Element {
  children = [];
  attrs = {};
  style = {};
  hidden = false;
  constructor(tagName) { this.tagName = tagName; }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name]; }
  append(...children) { this.children.push(...children); }
  prepend(...children) { this.children.unshift(...children); }
  replaceChildren(...children) { this.children = children; }
  row(tag) { const el = new Element(tag); this.append(el); return el; }
  createTHead() { return this.row("thead"); }
  createTBody() { return this.row("tbody"); }
  insertRow() { return this.row("tr"); }
  focus() {}
  find(predicate) {
    return this.children.flatMap(child => [
      ...(predicate(child) ? [child] : []),
      ...child.find(predicate)
    ]);
  }
}

test("deselecting every player keeps timeline axes and scrubber, and Show all restores the data", () => {
  const panel = new Element("div");
  const tabs = ["Overview", "Details", "Timeline"].map(label => {
    const tab = new Element("button");
    tab.setAttribute("aria-controls", label);
    return tab;
  });
  const doc = {
    createElement: tag => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    getElementById: id => id === "Timeline" ? panel : new Element("div")
  };
  const tracks = createResultTimeline(5);
  for (const seat of [0, 1]) {
    tracks.add(seat, 0, 0, 0, 100);
    tracks.add(seat, 1000, 20000, 5 + seat, 98);
  }
  mountResultLab({ownerDocument: doc, querySelectorAll: () => tabs}, [
    {seat: 0, name: "Player", you: true}, {seat: 1, name: "Rival"}
  ], tracks);
  tabs[2].onclick();

  const byClass = name => panel.find(el => el.className === name);
  const byTag = tag => panel.find(el => el.tagName === tag);
  const [chart] = byClass("result-lab-chart"), [slider] = byClass("result-lab-chart-range");
  const [empty] = byClass("result-lab-chart-empty"), [seek] = byTag("input");
  seek.value = "1000";
  seek.oninput();
  const axisLabels = byTag("text").map(el => el.textContent);
  const [player, rival] = byClass("result-lab-player-chip");
  player.onclick();
  assert.equal(byTag("path").length, 1);
  rival.onclick();
  assert.equal(chart.hidden, false);
  assert.equal(slider.hidden, false);
  assert.equal(empty.hidden, false);
  assert.deepEqual(byTag("text").map(el => el.textContent), axisLabels);
  assert.equal(byTag("line").length, 3);
  assert.equal(byTag("path").length + byTag("circle").length, 0);
  assert.equal(byClass("result-lab-table-wrap")[0].hidden, true);

  const [showAll] = byClass("result-lab-show-all");
  showAll.onclick();
  assert.equal(byTag("path").length, 2);
  assert.equal(byTag("circle").length, 2);
  assert.equal(seek.value, "1000");
  assert.equal(empty.hidden, true);
  assert.equal(byClass("result-lab-table-wrap")[0].hidden, false);
});
