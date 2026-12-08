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

test("A cosmetic filter exposes only that piece for direct confirmation, with clear unavailable states", () => {
  const { d, host } = fixture();
  const inputs = [
    {id:"available",name:"Waves",status:"Ready",roles:["notes","hud"],pieces:{notes:{name:"Wave Notes",price:33,owned:false,eligible:true,affordable:true},hud:{name:"Wave Judgments",price:11,eligible:true,affordable:true}}},
    {id:"locked",name:"Pack",roles:["notes"],pieces:{notes:{price:50,eligible:false,affordable:true,status:"Campaign unlock required"}}},
    {id:"owned",name:"Jazz",roles:["notes"],pieces:{notes:{price:25,owned:true,eligible:true,affordable:true}}},
    {id:"short",name:"Garage",roles:["notes"],pieces:{notes:{price:90,eligible:true,affordable:false}}}
  ];
  let requests=[];
  const view = mountMedalShopCatalog(host,{products:inputs,
    onOpen:(id,opener,context)=>requests.push(["inspect",id,opener,context]),
    onBuy:(id,opener,context)=>requests.push(["buy",id,opener,context])
  });
  const button = name => host.select(el=>el.tagName==="button"&&(el.textContent===name || el.getAttribute("aria-label")===name))[0];
  const buyButtons = () => host.select(el=>el.className?.includes("medal-catalog-action-buy"));
  assert.equal(buyButtons().length,0);
  button("Notes").trigger("click");
  assert.equal(buyButtons().length,3);
  assert.deepEqual(buyButtons().map(el=>el.disabled),[false,true,true]);
  assert.ok(host.select(el=>el.textContent==="Campaign unlock required").length);
  assert.ok(host.select(el=>el.textContent==="Not enough Medal Points").length);
  assert.ok(host.select(el=>el.textContent==="Owned").length);
  for(const candidate of buyButtons().slice(1))candidate.trigger("click");
  assert.deepEqual(requests,[]);
  const direct = button("Buy Waves · Wave Notes for 33 Medal Points");
  direct.trigger("click");
  assert.deepEqual(requests.pop(),["buy","available",direct,{mode:"flat",role:"notes"}]);
  direct.trigger("click",{detail:2});
  const pieceRows=host.select(el=>el.getAttribute("data-catalog-piece")==="notes");
  for (const row of pieceRows.slice(1)) row.trigger("dblclick",{target:{}});
  pieceRows[0].trigger("dblclick",{target:{closest:()=>true}});
  assert.deepEqual(requests,[]);
  pieceRows[0].trigger("dblclick",{target:{closest:()=>null}});
  assert.deepEqual(requests.pop(),["buy","available",direct,{mode:"flat",role:"notes"}]);
  view.focus("available",{action:"buy"});
  assert.equal(d.activeElement,direct);
  const lockedInspect=button("Inspect: Pack · Notes");
  view.focus("locked",{action:"buy"});
  assert.equal(d.activeElement,lockedInspect);
  lockedInspect.trigger("click");
  assert.deepEqual(requests.pop(),["inspect","locked",lockedInspect,{mode:"flat",role:"notes"}]);
  button("Judgments & combo").trigger("click");
  assert.equal(buyButtons().length,1);
  assert.ok(button("Buy Waves · Wave Judgments for 11 Medal Points"));
});

test("Collections quote only a supplied bundle, passes all to confirmation, and still allows inspect", () => {
  const { host } = fixture();
  const requests = [], opened = [];
  mountMedalShopCatalog(host,{products:[
    {id:"jazz",name:"Jazz",owned:2,total:4,bundle:{price:64,eligible:true,affordable:true}},
    {id:"kit",name:"Kit",owned:4,total:4,bundle:{price:0,owned:true,eligible:true,affordable:true}},
    {id:"locked",name:"Locked",bundle:{price:92,eligible:false,affordable:true,status:"Campaign unlock required"}},
    {id:"legacy",name:"Legacy"}
  ],onBuy:(id,opener,context)=>requests.push([id,context]),onOpen:(id)=>opened.push(id)});
  assert.ok(host.select(el=>el.tagName==="button"&&el.textContent==="Collections").length);
  assert.ok(host.select(el=>el.textContent==="Set complete").length);
  assert.ok(host.select(el=>el.textContent==="Campaign unlock required").length);
  assert.equal(host.select(el=>el.getAttribute("aria-label")?.startsWith("View collection:")).length,4);
  const [ready,blocked] = host.select(el=>el.getAttribute("aria-label")?.startsWith("Buy set "));
  assert.equal(ready.getAttribute("aria-label"),"Buy set Jazz for 64 Medal Points");
  assert.equal(ready.disabled,false);
  assert.equal(blocked.disabled,true);
  ready.trigger("click",{detail:1});
  blocked.trigger("click",{detail:1});
  const [card,complete,locked] = host.select(el=>el.getAttribute("data-catalog-bundle"));
  for (const row of [card,complete,locked]) row.events.get("dblclick")?.({target:{closest:()=>null}});
  assert.deepEqual(requests,[["jazz",{mode:"flat",role:"all"}]]);
  assert.deepEqual(opened,["jazz","kit","locked"]);
});
