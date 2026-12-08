import { test } from "node:test";
import assert from "node:assert/strict";
import { mountMedalShopCatalog } from "./medal-shop-catalog.mjs";

function fixture() {
  const d = { createElement: tag => new Element(tag), createElementNS: (_,tag) => new Element(tag), activeElement: null };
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

test("Catalog filters product mode and category, then opens the real requested product", () => {
  const { d, host } = fixture();
  let selected, changed;
  const catalog=mountMedalShopCatalog(host,{
    products:[
      {id:"jazz", name:"Jazz Alley", genre:"Jazz", owned:1,total:4, roles:["notes","hud"], flatArtUrl:"jazz-flat.webp",perspectiveArtUrl:"jazz-3d.webp"},
      {id:"flat", name:"Garden Highway", modes:["flat"],roles:["highway"]},
      {id:"neon", name:"Neon Arrows", kind:"single",roles:["notes"],pieceArt:{notes:{perspective:"neon-notes-3d.webp"}}}
    ],
    onOpen(id,opener,state){ selected={id,opener,state}; },
    onChange(state){ changed=state; }
  });
  const button = name => host.select(el=>el.tagName==="button"&&el.textContent===name)[0];
  const cards = () => host.select(el=>el.tagName==="h4").map(el=>el.textContent);
  const image = src => host.select(el=>el.tagName==="img"&&el.src===src)[0];
  assert.deepEqual(cards(),["Jazz Alley","Garden Highway","Neon Arrows"]);
  assert.ok(image("jazz-flat.webp"));
  button("Perspective 3D").trigger("click");
  button("Notes").trigger("click");
  assert.deepEqual(cards(),["Jazz Alley","Neon Arrows"]);
  assert.ok(image("neon-notes-3d.webp"));
  const search = host.select(el=>el.tagName==="input")[0];
  search.value="jÁzz";
  search.trigger("input");
  assert.deepEqual(cards(),["Jazz Alley"]);
  assert.ok(image("jazz-3d.webp"));
  const action = host.select(el=>el.getAttribute("aria-label")==="View collection: Jazz Alley")[0];
  action.trigger("click");
  assert.deepEqual(selected,{id:"jazz",opener:action,state:{mode:"perspective",role:"notes"}});
  assert.deepEqual(changed,{mode:"perspective",role:"notes",query:"jÁzz"});
  catalog.focus("jazz");
  assert.equal(d.activeElement,action);
  search.value="nope";
  search.trigger("input");
  assert.deepEqual(cards(),[]);
  button("Clear search and category").trigger("click");
  assert.deepEqual(cards(),["Jazz Alley","Neon Arrows"]);
  assert.equal(d.activeElement,search);
  catalog.destroy();
  assert.equal(host.childElementCount,0);
});
