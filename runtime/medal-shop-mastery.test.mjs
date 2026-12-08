import { test } from "node:test";
import assert from "node:assert/strict";
import { mountMedalShopMastery } from "./medal-shop-mastery.mjs";
import { awardCompanionMastery, companionMasteryStatus } from "./companion-mastery.mjs";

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

test("Only the selected companion shows account progress and purchase eligibility", () => {
  const { d, host } = fixture();
  let state;
  for (const trackId of ["track-a", "track-b"]) {
    state = awardCompanionMastery(state, {
      companionId: "beauceron", trackId, goals: ["precision", "combo"], mode: "campaign", human: true
    }).state;
  }
  let view;
  view = mountMedalShopMastery(host, {
    dogs: [{id:"beauceron", name:"Brahtan"}, {id:"staffie", name:"Billie"}],
    selected:"beauceron", status:companionMasteryStatus(state, "beauceron"),
    onSelect(selected) { view.update({selected,status:companionMasteryStatus(state, selected)}); }
  });
  const sprites = host.select(el=>el.getAttribute("data-companion-art"));
  assert.deepEqual(sprites.map(el=>el.getAttribute("data-companion-art")),["beauceron","staffie"]);
  const milestones = () => host.select(el=>el.className==="medal-mastery-step").map(el=>el.getAttribute("data-available"));
  assert.deepEqual(milestones(),["true","false","false","false"]);
  const buttons = host.select(el=>el.tagName==="button");
  assert.equal(buttons[0].getAttribute("aria-pressed"),"true");
  buttons[1].focus();
  buttons[1].trigger("click");
  assert.equal(d.activeElement,buttons[1]);
  assert.equal(buttons[1].getAttribute("aria-pressed"),"true");
  assert.deepEqual(milestones(),["false","false","false","false"]);
  assert.equal(host.select(el=>el.tagName==="progress")[0].value,0);
  view.destroy();
  assert.equal(host.childElementCount,0);
});
