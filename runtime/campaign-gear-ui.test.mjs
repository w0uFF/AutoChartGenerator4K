import {test} from "node:test";
import assert from "node:assert/strict";
import {gearAvailability,openGearQuickBuy} from "./campaign-gear-ui.mjs";

function fixture() {
  const doc = {};
  class Element {
    constructor(tag) { this.tagName = tag; }
    attributes = {};
    events = {};
    children = [];
    setAttribute(key,value) { this.attributes[key] = value; }
    append(...children) { for (const child of children) { this.children.push(child); child.parent=this; } }
    remove() { this.parent.children=this.parent.children.filter(x=>x!==this); this.parent=null; }
    contains(other) { return this===other || this.children.some(x=>x.contains(other)); }
    get isConnected() { return this===doc.body || this.parent?.isConnected===true; }
    showModal() { this.open=true; }
    close() { this.open=false; doc.activeElement=doc.body; }
    focus() { doc.activeElement=this; }
    addEventListener(type,fn) { this.events[type]=fn; }
  }
  doc.createElement = tag => new Element(tag);
  doc.createElementNS = (_,tag) => new Element(tag);
  doc.body = new Element("body");
  return doc;
}

test("Standard and owned gear are non-action badges; no gear shows a separate basket button", () => {
  const d=fixture();
  const free=gearAvailability(d,{kind:"standard"});
  assert.equal(free.tagName,"span");
  assert.equal(free.textContent,"Free");
  const owned=gearAvailability(d,{kind:"risk",owned:4});
  assert.equal(owned.tagName,"span");
  assert.equal(owned.children[1].textContent,"4 owned");
  let activated;
  const buy=gearAvailability(d,{kind:"bonus",name:"Encore",owned:0,onBuy(node){activated=node;}});
  assert.equal(buy.attributes["aria-label"],"Buy Encore");
  buy.events.click({stopPropagation(){}});
  assert.equal(activated,buy);
});

test("Quick buy quotes totals, gates quantities, serializes clicks and restores opener focus", async () => {
  const d=fixture();
  const opener=d.createElement("button");
  d.body.append(opener);
  opener.focus();
  let resolveBuy, calls=[], closedFor;
  const {dialog} = openGearQuickBuy(d,{
    quote:{cost:12,balance:70,allowedQuantities:[1,5,10]},
    onBuy(quantity){calls.push(quantity); return new Promise(resolve=>{resolveBuy=resolve;});},
    onClose(reason){closedFor=reason;}
  });
  const [one,five,ten]=dialog.children[2].children;
  assert.equal(d.activeElement,one);
  assert.deepEqual([one,five,ten].map(el=>el.children[1].textContent),["12 Medal Points","60 Medal Points","120 Medal Points"]);
  assert.equal(ten.disabled,true);
  await ten.events.click();
  const purchase=five.events.click();
  await one.events.click();
  assert.deepEqual(calls,[5]);
  resolveBuy({ok:true});
  await purchase;
  assert.equal(closedFor,"purchase");
  assert.equal(d.activeElement,opener);
});

test("shop gear shows current balance, cost and after balance before spending", async () => {
  const d=fixture(), purchases=[];
  const {dialog} = openGearQuickBuy(d,{
    confirmPurchase:true,quote:{cost:12,balance:70,allowedQuantities:[1,5]},
    onBuy(quantity){purchases.push(quantity);return {ok:true};}
  });
  const [, ,choices,,confirmation]=dialog.children;
  const [totals,actions]=confirmation.children;
  assert.equal(confirmation.hidden,true);
  choices.children[1].events.click();
  assert.equal(choices.hidden,true);
  assert.deepEqual(totals.children.map(row=>row.children[1].textContent),["70","60","10"]);
  assert.deepEqual(purchases,[]);
  actions.children[0].events.click();
  assert.equal(choices.hidden,false);
  choices.children[0].events.click();
  assert.deepEqual(totals.children.map(row=>row.children[1].textContent),["70","12","58"]);
  await actions.children[1].events.click();
  assert.deepEqual(purchases,[1]);
  assert.equal(dialog.open,false);
});
