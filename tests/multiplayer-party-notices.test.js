import test from 'node:test';
import assert from 'node:assert/strict';
import {PARTY_NOTICE_LIMIT,mountPartyNotices} from '../src/multiplayer-party-notices.js';

function setup(){
 const doc={};
 function node(){
  const listeners=new Map(),attrs=new Map();
  return {ownerDocument:doc,children:[],dataset:{},classList:{add(){}},hidden:false,disabled:false,
   append(...children){for(const child of children){child.remove=()=>{this.children=this.children.filter(x=>x!==child);};this.children.push(child);}},
   replaceChildren(){this.children=[];},
   contains(item){return this===item||this.children.some(child=>child.contains(item));},
   focus(){doc.activeElement=this;},
   setAttribute(key,value){attrs.set(key,value);},
   getAttribute:key=>attrs.get(key),
   hasAttribute:key=>attrs.has(key),
   removeAttribute:key=>attrs.delete(key),
   addEventListener(key,handler){listeners.set(key,handler);},
   click(){return listeners.get('click')?.();},
   set innerHTML(_){assert.fail('never render a party notice as HTML');}
  };
 }
 doc.createElement=node;
 const root=node(),notice=mountPartyNotices(root);
 return {root,notice,doc};
}
const options=(id,extra={})=>({id,kind:'invite',title:'Title '+id,body:'Description '+id,actionLabel:'Open',action:()=>true,...extra});
const copy=row=>row.children[0].children;
const actions=row=>row.children[1].children;
test('deduplicates id, keeps only three, and renders text as text without stealing focus',()=>{
 const {root,notice,doc}=setup();
 assert.equal(root.hidden,true);
 notice.push(options('1'));notice.push(options('2'));notice.push(options('3'));
 const original=root.children[1];
 notice.push(options('2',{title:'<img src=x>',kind:'invalid class'}));
 assert.equal(root.children.length,PARTY_NOTICE_LIMIT);
 assert.equal(root.children[1],original);
 assert.equal(copy(original)[0].textContent,'<img src=x>');
 assert.equal(original.dataset.noticeKind,'info');
 assert.equal(doc.activeElement,undefined);
 notice.push(options('4'));
 assert.equal(root.children.length,3);assert.equal(root.children[0],original);
 assert.equal(notice.remove('unknown'),false);
 notice.clear();assert.equal(root.hidden,true);
});

test('async action marks busy, ignores repeat activation and preserves the card on false',async()=>{
 const {root,notice}=setup();
 let complete,calls=0;
 notice.push(options('1',{action:()=>{calls++;return new Promise(resolve=>{complete=resolve;});}}));
 const [button]=actions(root.children[0]);
 const pending=button.click();await button.click();
 assert.equal(calls,1);assert.equal(button.getAttribute('aria-disabled'),'true');assert.equal(button.getAttribute('aria-busy'),'true');
 complete(false);await pending;
 assert.equal(button.getAttribute('aria-disabled'),undefined);assert.equal(root.children.length,1);
 notice.push(options('1',{action:async()=>true}));await button.click();
 assert.equal(root.hidden,true);
});

test('dismiss moves keyboard focus to an action on the next notice and clears stale async actions',async()=>{
 const {root,notice,doc}=setup();
 let complete;
 notice.push(options('1',{action:()=>new Promise(resolve=>{complete=resolve;})}));
 notice.push(options('2'));
 const [button,dismiss]=actions(root.children[0]),[next]=actions(root.children[1]);
 dismiss.focus();const pending=button.click();await dismiss.click();
 assert.equal(doc.activeElement,next);
 notice.push(options('1'));complete(true);await pending;
 assert.equal(root.children.length,2);
});
