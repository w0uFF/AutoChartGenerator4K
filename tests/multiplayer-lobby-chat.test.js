import test from 'node:test';
import assert from 'node:assert/strict';
import {LOBBY_CHAT_ROWS,mountLobbyChat,normalizeLobbyChatText} from '../src/multiplayer-lobby-chat.js';

function setup(){
 let now=0,local='Alice',remote='Bob';
 const doc={};
 function node(){
  return {ownerDocument:doc,attributes:new Map(),children:[],dataset:{},value:'',scrollHeight:0,scrollTop:0,clientHeight:100,
   append(...children){for(const child of children){child.remove=()=>{this.children=this.children.filter(x=>x!==child);};this.children.push(child);}},
   replaceChildren(){this.children=[];},
   get firstElementChild(){return this.children[0];},
   hasAttribute(key){return this.attributes.has(key);},
   setAttribute(key,value){this.attributes.set(key,value);},
   set innerHTML(_){assert.fail('untrusted chat cannot be HTML');}
  };
 }
 doc.createElement=node;
 const input=node(),log=node(),form=node(),status=node(),button=node(),root=node(),sent=[];
 form.querySelector=()=>button;
 form.addEventListener=(name,handler)=>{if(name==='submit')form.handler=handler;};
 root.querySelector=query=>({'#roomChatInput':input,'#roomChatLog':log,'#roomChatForm':form,'#roomChatStatus':status})[query];
 const chat=mountLobbyChat(root,{send:value=>sent.push(value),getLocalName:()=>local,getRemoteName:()=>remote,isConnected:()=>true,clock:()=>now});
 return {input,log,form,button,status,sent,chat,tick(ms){now+=ms;},rename(name){remote=name;},async submit(value){
  input.value=value;let handled=false;
  await form.handler({preventDefault(){handled=true;}});
  assert.equal(handled,true);
 }};
}
const incoming=text=>({kind:'match',op:'chat',text,sender:'Pretend sender'});
const messages=log=>log.children.map(row=>row.children.map(node=>node.textContent));

test('plain text is normalized, with code-point and UTF-8 envelope limits',()=>{
 assert.equal(normalizeLobbyChatText(' hello\n\t world\u202e '),'hello world');
 assert.equal(normalizeLobbyChatText('😀'.repeat(200)),'😀'.repeat(200));
 assert.equal(normalizeLobbyChatText('😀'.repeat(201)),null);
 assert.equal(normalizeLobbyChatText('  '),null);
 assert.equal(normalizeLobbyChatText('<img src=x onerror=alert(1)>'),'<img src=x onerror=alert(1)>');
});
test('native form sends chat, uses local/remote identities and prevents untrusted markup',async()=>{
 const {log,input,sent,chat,submit,rename}=setup();
 await submit(' hi ');
 assert.deepEqual(sent,[{kind:'match',op:'chat',text:'hi'}]);assert.equal(input.value,'');
 assert.equal(chat.receive(incoming('<strong>plain text</strong>')),true);
 rename('New nickname');assert.equal(chat.receive(incoming('again')),true);
 assert.deepEqual(messages(log),[['Alice','hi'],['Bob','<strong>plain text</strong>'],['New nickname','again']]);
 assert.equal(chat.receive({kind:'match',op:'ready'}),false);
 assert.equal(chat.receive(incoming('x'.repeat(201))),true);
 assert.equal(log.children.length,3);
});
test('rate limits both directions, caps rows, then resets on party teardown',async()=>{
 const {log,chat,input,button,tick,submit,status,sent}=setup();
 for(let i=0;i<8;i++){chat.receive(incoming('peer '+i));await submit('me '+i);}
 assert.equal(sent.length,5);assert.equal(log.children.length,10);
 assert.match(status.textContent,/too quickly/);
 for(let i=0;i<LOBBY_CHAT_ROWS*2;i++){tick(4100);chat.receive(incoming('row '+i));}
 assert.equal(log.children.length,LOBBY_CHAT_ROWS);
 assert.equal(messages(log).at(-1)[1],'row '+(LOBBY_CHAT_ROWS*2-1));
 chat.setConnected(false);
 assert.equal(input.disabled,true);assert.equal(button.disabled,true);
 assert.equal(chat.receive(incoming('disconnected')),true);
 chat.reset();assert.equal(log.children.length,0);assert.equal(input.value,'');
 chat.setConnected(true);await submit('New party');
 assert.deepEqual(messages(log),[['Alice','New party']]);
});
