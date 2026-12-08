import { test } from "node:test";
import assert from "node:assert/strict";
import { mountMedalShopPreview } from "./medal-shop-preview.mjs";

function fixture() {
  const d = { createElement: tag => new Element(tag), activeElement: null };
  class Element {
    attrs = new Map();
    events = new Map();
    children = [];
    parentNode = null;
    constructor(tag) { this.tagName = tag; this.ownerDocument = d; }
    get childElementCount() { return this.children.length; }
    setAttribute(name, value) { this.attrs.set(name, String(value)); }
    getAttribute(name) { return this.attrs.get(name); }
    append(...children) { for (const child of children) { this.children.push(child); child.parentNode = this; } }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter(child => child !== this);
      this.parentNode = null;
    }
    replaceChildren(...children) {
      for (const child of this.children.slice()) child.remove();
      this.append(...children);
    }
    addEventListener(name, callback) { this.events.set(name, callback); }
    trigger(name, event) { this.events.get(name)?.(event); }
    focus() { d.activeElement = this; }
    select(test) { return this.children.flatMap(child => [...(test(child) ? [child] : []), ...child.select(test)]); }
  }
  return { d, host: new Element("div") };
}

test("Collection preview switches tabs by keyboard and cannot buy or equip a skin", () => {
  const { d, host } = fixture();
  let back = 0;
  const view = mountMedalShopPreview(host, {
    name: "Midnight Purr", flatUrl: "flat.webp", perspectiveUrl: "side.webp",
    tier: "hard", owned: 2, total: 4, onBack: () => back++,
    pieces: [{ label: "Notes", detail: "Circular pearl notes" }]
  });
  const [flat, perspective] = host.select(el => el.getAttribute("role") === "tab");
  const [panel] = host.select(el => el.getAttribute("role") === "tabpanel");
  const image = () => host.select(el => el.tagName === "img")[0];
  const buttons = host.select(el => el.tagName === "button");
  assert.equal(buttons.length, 3);
  assert.equal(flat.getAttribute("aria-selected"), "true");
  assert.equal(flat.tabIndex, 0);
  assert.equal(panel.getAttribute("aria-labelledby"), flat.id);
  assert.equal(image().src, "flat.webp");
  assert.ok(host.select(el => el.textContent === "2 / 4 owned").length);
  assert.ok(host.select(el => el.textContent === "Circular pearl notes").length);
  let prevent = false;
  flat.trigger("keydown", { key: "ArrowRight", preventDefault() { prevent = true; } });
  assert.ok(prevent);
  assert.equal(d.activeElement, perspective);
  assert.equal(perspective.getAttribute("aria-selected"), "true");
  assert.equal(flat.tabIndex, -1);
  assert.equal(image().src, "side.webp");
  assert.equal(panel.getAttribute("aria-labelledby"), perspective.id);
  assert.equal(back, 0);
  buttons[0].trigger("click");
  assert.equal(back, 1);
  view.destroy();
  view.destroy();
  assert.equal(host.childElementCount, 0);
  buttons[0].trigger("click");
  assert.equal(back, 1);
});

test("An unavailable view does not create a dead tab and a failed image has readable fallback", () => {
  const { host } = fixture();
  const view = mountMedalShopPreview(host, { name: "Leash Line", perspectiveUrl: "side.webp" });
  assert.equal(host.select(el => el.getAttribute("role") === "tab").length, 0);
  const [image] = host.select(el => el.tagName === "img");
  assert.equal(image.alt, "Leash Line in Perspective");
  image.trigger("error");
  assert.ok(host.select(el => el.textContent === "This preview could not be loaded.").length);
  view.destroy();
  mountMedalShopPreview(host, { name: "Upcoming pack" });
  assert.ok(host.select(el => el.textContent?.includes("isn’t available")).length);
});
