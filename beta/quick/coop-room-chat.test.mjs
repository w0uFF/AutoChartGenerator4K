import test from "node:test";
import assert from "node:assert/strict";
import {createCoopRoomChat,normalizeChatText} from "./coop-room-chat.mjs";
const protocol="wuffbeat-group-1";
const members=[
  {seat:0,id:"owner",name:"Host",connected:true},
  {seat:1,id:"guest",name:"Guest",connected:true},
  {seat:2,id:"friend",name:"Friend",connected:true}
];
const coop={mode:"coop",phase:"lobby",members};
function room(){
  let at=100, queue=[], serial=0;
  const timers=new Map();
  const clock={setTimeout(fn,delay){timers.set(++serial,{fn,until:at+delay});return serial;},clearTimeout:id=>timers.delete(id)};
  const deliveries=[];
  const chat=members.map(({seat})=>createCoopRoomChat({
    send:(to,data)=>queue.push([seat,to,data]),
    onDelivery:(ok,message)=>deliveries.push({seat,ok,message}),
    now:()=>at,timers:clock
  }));
  function tick(ms=0){
    at+=ms;
    for(const [id,{fn,until}] of timers) if(at>=until){timers.delete(id);fn();}
    while(queue.length){const [from,to,data]=queue.shift();chat[to].receive(from,data);}
  }
  for(const [seat,peer] of chat.entries())peer.update(coop,seat);
  return {chat,tick,deliveries,timers};
}
test("a guest message is echoed by transport seat zero and the roster supplies the sender",()=>{
  const {chat,tick,deliveries}=room();
  assert.deepEqual(chat[1].post("  Let's choose Bloom  "),{ok:true,pending:true});
  assert.equal(chat[1].history().length,0);
  tick();
  assert.deepEqual(chat.map(peer=>peer.history()),[false,true,false].map(own=>[{name:"Guest",text:"Let's choose Bloom",own}]));
  assert.deepEqual(deliveries,[{seat:1,ok:true,message:""}]);
  assert.deepEqual(chat[0].post("OK"),{ok:true});
  tick();
  assert.equal(chat[2].history().at(-1).name,"Host");
});
test("only host broadcasts are accepted, and guests cannot claim another sender",()=>{
  const {chat,tick}=room();
  const data={protocol,op:"coop-chat-line",seq:1,seat:0,sender:"owner",client:1,text:"spoofed"};
  assert.equal(chat[2].receive(1,data),true);
  assert.equal(chat[2].receive(0,{...data,sender:"guest"}),true);
  assert.equal(chat[2].history().length,0);
  chat[0].receive(1,{protocol,op:"coop-chat-post",seat:0,sender:"owner",client:1,text:"<b>literal</b>"});
  tick();
  assert.deepEqual(chat[2].history(),[{name:"Guest",text:"<b>literal</b>",own:false}]);
});
test("chat follows both room modes across title, play, and intermission with one history",()=>{
  const {chat,tick}=room();
  const data={protocol,op:"coop-chat-post",client:1,text:"message"};
  chat[0].receive(5,data);
  chat[0].receive(1,data);
  tick(500);
  chat[0].receive(1,data);
  assert.equal(chat[0].history().length,1);
  for(const [index,phase] of ["syncing","playing","intermission","lobby"].entries()){
    for(const [seat,peer] of chat.entries())peer.update({...coop,mode:index%2===0?"coop":"ffa",phase},seat);
    assert.equal(chat[2].post(phase).ok,true);
    tick(500);
    assert.equal(chat[0].history().at(-1).text,phase);
  }
  chat[0].update({...coop,phase:"offline"},0);
  assert.equal(chat[0].post("off room").ok,false);
  assert.equal(chat[0].history().length,5);
});
test("limits the author burst, caps history and clears chat when the room closes",()=>{
  const {chat,tick,deliveries}=room();
  for(let i=0;i<5;i++){assert.equal(chat[1].post("line "+i).ok,true);tick(500);}
  assert.equal(chat[1].post("block me").ok,true);
  tick(500);
  assert.equal(chat[0].history().length,5);
  assert.equal(deliveries.at(-1).ok,false);
  for(let i=0;i<60;i++){tick(9000);assert.equal(chat[0].post("line "+i).ok,true);tick();}
  assert.equal(chat[0].history().length,48);
  assert.equal(chat[2].history().length,48);
  chat[0].reset();
  assert.equal(chat[0].history().length,0);
  assert.equal(chat[0].post("hello").ok,false);
});
test("bounds text, strips control marks while preserving emoji and plain punctuation",()=>{
  assert.equal(normalizeChatText("x".repeat(281)),"");
  assert.equal(normalizeChatText("🐕".repeat(280)).length,560);
  assert.equal(normalizeChatText("🐕".repeat(281)),"");
  assert.equal(normalizeChatText(" hi\u202e<b>\nbye "),"hi <b> bye");
});
