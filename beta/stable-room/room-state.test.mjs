import test from "node:test";
import assert from "node:assert/strict";
import {createRoom,admit,changeRole,bind,pause,remove,ban,expire,route,roster,GRACE_MS} from "./room-state.mjs";
const code="1234567890abcdefabcdef12";
test("the invite is unchanged during a long open room and seats can be reused repeatedly",()=>{
 const room=createRoom(code,"Host","h",0);
 bind(room,0,"host-1",1);
 const week=604800000;
 assert.equal(expire(room,week).room.code,code);
 for(let i=0;i<20;i++){
  const seat=admit(room,"New guest","x"+i,week+i);
  assert.equal(seat,1);
  assert.equal(bind(room,seat,"guest-"+i,week+i),true);
  assert.equal(remove(room,seat),true);
 }
 assert.equal(roster(room).peers.length,1);
});
test("host and guest retain their seats for ten seconds; terminal host loss ends the room",()=>{
 const room=createRoom(code,"Host","h",0);
 bind(room,0,"old-host",1);
 const guest=admit(room,"Guest","g",2);bind(room,guest,"old-guest",3);
 assert.equal(pause(room,guest,"old-guest",4),true);
 assert.equal(bind(room,guest,"new-guest",4+GRACE_MS-1),true);
 assert.equal(pause(room,guest,"old-guest",7),false);
 assert.equal(pause(room,0,"old-host",10001),true);
 assert.equal(expire(room,10001+GRACE_MS-1).room.code,code);
 assert.equal(bind(room,0,"new-host",10001+GRACE_MS-1),true);
 assert.equal(pause(room,0,"new-host",20001),true);
 assert.equal(expire(room,20001+GRACE_MS).room,null);
});
test("only current bindings can relay a bounded frame across the host star",()=>{
 const room=createRoom(code,"Host","h",0);bind(room,0,"host-old",1);
 const guest=admit(room,"Guest","g",2);bind(room,guest,"guest-live",3);
 const msg={op:"frame",kind:"data",body:"a".repeat(32),to:guest,toId:room.players[guest].id,toBinding:"guest-live"};
 assert.equal(route(room,0,"host-old",msg).from,0);
 assert.equal(route(room,0,"bad-host",msg),null);
 assert.equal(route(room,0,"host-old",{...msg,toId:"someone-else"}),null);
 assert.equal(route(room,0,"host-old",{...msg,body:"a".repeat(11000)}),null);
 assert.equal(route(room,guest,"guest-live",{...msg,to:2}),null);
 assert.equal(pause(room,guest,"guest-live",9),true);
 assert.equal(route(room,0,"host-old",msg),null);
});

test("kick frees a seat but ban blocks the same browser even under another nickname",()=>{
 const room=createRoom(code,"Host","h",0,"device-host");bind(room,0,"host",1);
 const first=admit(room,"Guest","g",2,"device-guest");
 assert.equal(remove(room,first),true);
 assert.equal(admit(room,"Guest returning","g2",3,"device-guest"),first);
 assert.deepEqual(ban(room,first),[first]);
 assert.equal(remove(room,first),true);
 assert.equal(admit(room,"Different nickname","g3",4,"device-guest"),-2);
 assert.equal(admit(room,"Other guest","g4",4,"new-browser"),1);
});

test("four player seats and two spectator seats have independent capacity",()=>{
 const room=createRoom("stable","Host","host",1000,"dev-host");
 for(let seat=1;seat<4;seat++)assert.equal(admit(room,`P${seat}`,`p${seat}`,1000,`dev-p${seat}`),seat);
 assert.equal(admit(room,"Extra player","p4",1000,"dev-p4"),-1);
 assert.equal(admit(room,"Watcher A","s4",1000,"dev-s4","spectator"),4);
 assert.equal(admit(room,"Watcher B","s5",1000,"dev-s5","spectator"),5);
 assert.equal(admit(room,"Extra watcher","s6",1000,"dev-s6","spectator"),-1);
 assert.equal(admit(room,"Invalid","s7",1000,"dev-s7","invalid"),-3);
});
test("an in-lobby role change keeps identity/binding and never overbooks either role",()=>{
 const room=createRoom(code,"Host","h",0);
 bind(room,0,"host",1);
 const first=admit(room,"First","first",2);bind(room,first,"first-bind",3);
 const second=admit(room,"Second","second",2);
 const third=admit(room,"Third","third",2);
 const firstId=room.players[first].id;
 assert.equal(changeRole(room,first,"spectator"),null);
 assert.equal(room.players[first].id,firstId);
 assert.equal(room.players[first].binding,"first-bind");
 assert.equal(changeRole(room,second,"spectator"),null);
 const revision=room.revision;
 assert.equal(changeRole(room,third,"spectator"),"spectators_full");
 assert.equal(room.revision,revision);
 assert.equal(roster(room).peers.find(x=>x.seat===third).role,"player");
 const extra=admit(room,"Extra","extra",4);
 assert.ok(extra>=4);
 assert.equal(roster(room).peers.find(x=>x.seat===extra).role,"player");
 const last=admit(room,"Last","last",4);
 assert.ok(last>=4);
 assert.equal(changeRole(room,first,"player"),"players_full");
 assert.equal(room.players[first].role,"spectator");
 remove(room,last);
 assert.equal(changeRole(room,first,"player"),null);
 assert.equal(room.players[first].binding,"first-bind");
});
