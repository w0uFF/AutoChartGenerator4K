import {test} from 'node:test';
import assert from 'node:assert/strict';
import {attachRoomStart} from './room-start.mjs';
const payload={track:'dog-force',difficulty:'hard',tempo:'standard',arrows:'visible',gates:false};
const id='02526b41-50f3-49ea-8ff0-80ea04707efc';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function pair({guestReady=true,guestDataDelay=0}={}){
 const milestones=[],tasks=[];
 let host,guest;
 host=attachRoomStart({role:'host',now:()=>5500,uuid:()=>id,seats:()=>[1],
  send:(seat,message)=>{
   if(message.type==='pong'&&guestDataDelay){tasks.push(()=>guest.receive(0,message));return true;}
   guest.receive(0,message);return true;
  },
  prepare:async config=>{milestones.push(['host loaded',config.track]);return true;},launch:t=>milestones.push(['host',t]),
  defer:fn=>{tasks.push(fn);return tasks.length-1;},cancel:i=>{tasks[i]=null;}});
 guest=attachRoomStart({role:'guest',now:()=>1200,seats:()=>[0],send:(seat,msg)=>host.receive(1,msg),
  prepare:async config=>{milestones.push(['guest loaded',config.track]);return guestReady;},launch:t=>milestones.push(['guest',t])});
 host.setPresent(true);
 return {host,guest,tasks,milestones};
}
test('host Start decodes assets automatically and starts both clients without Ready',async()=>{
 const p=pair();p.guest.setPresent(true);assert.equal(await p.host.start(payload),true);
 await flush();
 assert.deepEqual(p.milestones,[['host loaded','dog-force'],['guest loaded','dog-force'],['guest',4000],['host',8300]]);
});
test('a clock reply that arrives after loading still acknowledges the track', async()=>{
 const p=pair({guestDataDelay:1});p.guest.setPresent(true);await p.host.start(payload);await flush();
 assert.equal(p.milestones.length,2);
 p.tasks[0]();
 assert.deepEqual(p.milestones.slice(-2),[['guest',4000],['host',8300]]);
});
test('host waits without a timeout, then starts once when the guest enters VR',async()=>{
 const p=pair();await p.host.start(payload);await flush();
 assert.deepEqual(p.milestones,[['host loaded','dog-force']]);
 assert.equal(p.tasks.length,0);
 p.guest.setPresent(true);await flush();
 assert.deepEqual(p.milestones,[['host loaded','dog-force'],['guest loaded','dog-force'],['guest',4000],['host',8300]]);
 p.guest.setPresent(true);await flush();
 assert.equal(p.milestones.length,4);
});
test('no solo start if the guest cannot load the track',async()=>{
 const p=pair({guestReady:false});p.guest.setPresent(true);
 await p.host.start(payload);await flush();
 assert.equal(p.milestones.some(x=>x[0]==='host'||x[0]==='guest'),false);
});
test('leaving VR disarms the host until they press Start again',async()=>{
 const p=pair();await p.host.start(payload);p.host.setPresent(false);
 p.guest.setPresent(true);await flush();
 assert.deepEqual(p.milestones,[['host loaded','dog-force']]);
});
test('only host may start and local audio is not transferable',async()=>{
 const p=pair();
 assert.equal(await p.guest.start(payload),false);
 assert.equal(await p.host.start({...payload,track:'local'}),false);
 p.guest.receive(2,{protocol:'wuffbeat-group-1',mode:'kibble-run-test',version:1,type:'prepare',id,settings:payload});
 p.guest.receive(0,{protocol:'wuffbeat-group-1',mode:'kibble-run-test',version:2,type:'prepare',id,settings:payload});
 assert.deepEqual(p.milestones,[]);
});
