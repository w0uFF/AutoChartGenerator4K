import test from "node:test";
import assert from "node:assert/strict";
import {createGroupMatch} from "./group-match.mjs";
import {readCoopCheckpoint,saveCoopCheckpoint} from "./coop-checkpoint.mjs";
const names=["Brahtan","Beth","Charlie","Dan"];
const ids=[1,2,3,4].map(i=>"00000000-0000-4000-8000-00000000000"+i);
const dogs=["beauceron","staffie","collie","husky","beagle","swiss","aussie","malinois","corgi"].map(id=>({id,name:id}));
const levels=["easy","normal","hard","expert"];
const tracks=["one","two","three","four","five","six","seven","eight","cat-boss-finale"];
const trackInfo=Object.fromEntries(tracks.map((id,i)=>[id,{chapter:"album-"+Math.floor(i/3),levels:Object.fromEntries(levels.map(level=>[level,
  {density:i+1,peak:i+3,bpm:120+i,holdsOutOf:.12,patterns:{}}]))}]));
const charts=Object.fromEntries(levels.map(level=>[level,{duration:90,bpm:120,notes:[{t:.5,lane:1}]}]));
const catalog=()=>[{id:"route-3",title:"Three and Boss",tracks,trackInfo,procedural:true}];
const quote=(_id,kind,_difficulty,length)=>({ok:true,cost:8,kind,length});

function memory(){
  const data=new Map();
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value), entries:()=>[...data]};
}
function room(stores, initial=[0,1], chargeLoadout=quote){
  let now=1000,serial=0;
  let active=[];
  const clocks=new Map(), clients=new Map(), states=[], starts=[], results=[], access=[];
  const timers={setTimeout(fn,delay){const id=++serial;clocks.set(id,{fn,at:now+delay});return id;},clearTimeout:id=>clocks.delete(id)};
  const advance=amount=>{
    const end=now+amount;
    while(true){
      const next=[...clocks].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end)break;
      clocks.delete(next[0]);now=next[1].at;next[1].fn();
    }
    now=end;
  };
  function add(who){
    const seat=active.length?Math.max(...active.map(row=>row.seat))+1:0;
    const person={seat,id:"peer-"+who,name:names[who],who};
    active.push(person);
    const client=createGroupMatch({seat,strategicCoop:true,dogRoster:dogs,campaignCatalog:catalog,chargeLoadout,clock:()=>now,timers,
      campaignSeed:()=>"roundseed",getTrack:id=>tracks.includes(id)?{id,title:id,charts,duration:90}:null,
      rivalScores:(_id,_level,rivals)=>rivals.map(id=>({id,finished:true,score:840000,accuracy:91,maxCombo:30})),
      send(to,data){timers.setTimeout(()=>clients.get(to)?.receive(seat,structuredClone(data)),12);return true;},
      saveCheckpoint:(snapshot,key)=>saveCoopCheckpoint(snapshot,key,stores[who]),
      readCheckpoint:keys=>readCoopCheckpoint(keys,stores[who]),
      onState:view=>states[seat]=structuredClone(view),
      onCampaignAccess:(request,status)=>access.push({seat,request,status}),
      onStart:e=>starts.push({seat,...e}),onResults:(rows,campaignResult)=>results.push({seat,rows,campaignResult})});
    clients.set(seat,client);
    for(const c of clients.values())c.roster(active);
    if(seat!==0){clients.get(0).peerState(seat,"open");client.peerState(0,"open");}
    advance(125);
    if(seat!==0&&states[0]?.mode==="coop"){
      assert.equal(client.setCampaignAccess([],dogs[who].id,ids[who]),true);
      advance(125);
    }
    return client;
  }
  function remove(seat){
    active=active.filter(row=>row.seat!==seat);
    clients.get(0).peerState(seat,"closed");
    clients.get(seat)?.close();clients.delete(seat);
    for(const c of clients.values())c.roster(active);
    advance(125);
  }
  initial.forEach(add);
  const control=clients.get(0);
  assert.equal(control.changeMode("coop"),true);advance(125);
  for(const {seat,who} of active)assert.ok(clients.get(seat).setCampaignAccess([],dogs[who].id,ids[who]));
  advance(125);
  function stage({score=950000,levels=["normal"],afterGate}={}){
    for(const {seat} of active)assert.ok(clients.get(seat).setReady(levels[seat]??levels[0],true));
    advance(125);
    const before=starts.length;
    assert.ok(control.startRound());advance(125);
    const gate=states[0].bossIntro;
    assert.ok(gate);
    assert.equal(starts.length,before);
    for(const {seat} of active)assert.ok(clients.get(seat).setBossIntroAction("ended"));
    advance(125);
    assert.equal(states[0].bossIntro.phase,"ready");
    for(const {seat} of active)assert.ok(clients.get(seat).setBossIntroAction("ready"));
    advance(125);
    afterGate?.(gate);
    advance(6250);
    for(const {seat} of active)assert.ok(clients.get(seat).reportResult({score,accuracy:96,maxCombo:95}));
    advance(250);
    return results.filter(row=>row.seat===0).at(-1).campaignResult;
  }
  function resolve({splitVote=false}={}){
    let rival=null, perk=null;
    for(let d=states[0].campaign.decision;d;d=states[0].campaign.decision){
      const opts=d.options;
      for(const {seat} of active){
        const id=opts[splitVote&&seat!==0&&opts.length>1?1:0].id;
        assert.ok(clients.get(seat).voteCoop(d.index,d.kind,id));
      }
      if(d.kind==="rival")rival=opts[0].dog;
      else perk=opts[0].id;
      advance(250);
    }
    return {rival,perk};
  }
  return {control, clients,states,access,advance,starts,results,stage,resolve,add,remove,close:()=>{for(const c of clients.values())c.close();}};
}

test("both founders save exact offers, swap host to resume, and a fourth dog never invalidates the run",()=>{
  const stores=[memory(),memory(),memory(),memory()];
  let r=room(stores);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));
  r.advance(125);
  const result=r.stage({afterGate(gate){
    assert.equal(gate.mode,"comic");
    assert.equal(gate.cast.players.length,2);
    assert.equal(gate.cast.rivals.length,2);
  }});
  assert.equal(result.won,true);
  assert.equal(result.index,0);
  const cached=readCoopCheckpoint(ids.slice(0,2),stores[0]);
  assert.ok(cached);
  assert.equal(cached.index,1);
  assert.deepEqual(readCoopCheckpoint(ids.slice(0,2),stores[1]),cached);
  assert.equal(r.states[0].track,null);
  assert.ok(!JSON.stringify(r.states[0].campaign.decision.options).includes('"track"'));
  const offered=r.states[0].campaign.decision;
  r.close();
  r=room(stores,[1,0]);
  assert.equal(r.states[0].campaign.resumable[0].id,cached.id);
  assert.ok(r.control.resumeCoop(cached.id));
  r.advance(250);
  assert.deepEqual(r.states[0].campaign.decision,offered);
  const selected=r.resolve({splitVote:true});
  assert.equal(r.states[0].campaign.stage.rivals[0],selected.rival);
  assert.equal(r.states[0].campaign.stage.perk,selected.perk);
  r.add(2);
  r.add(3);
  assert.equal(r.states[0].campaign.stage.rivals.length,4);
  assert.equal(r.states[0].campaign.index,1);
  assert.equal(r.states[0].campaign.teamChanged,false);
  r.stage({levels:["easy","hard","expert","normal"]});
  r.remove(3);
  r.resolve();
  assert.equal(r.states[0].campaign.stage.rivals.length,3);
  assert.equal(r.states[0].campaign.index,2);
  r.stage();
  r.resolve();
  assert.equal(r.states[0].campaign.stage.rivals[0],"cat-boss");
  const final=r.stage({levels:["expert","expert","expert"]});
  assert.equal(final.done,true);
  assert.equal(final.teamChanged,true);
  assert.deepEqual(final.fullRunSeats,[0,1]);
  assert.equal(final.careerLevels[0],"easy");
  assert.equal(final.careerLevels[1],"normal");
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[0]).status,"complete");
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[2]),null);
  r.close();
});
test("a paid second chance is shared once, then a loss closes the run for both copies",()=>{
  const stores=[memory(),memory()], charges=[];
  let r=room(stores,[0,1],(...args)=>{charges.push(args);return quote(...args);});
  assert.ok(r.control.setCampaignCourse("route-3","normal","second-chance"));
  r.advance(125);
  assert.equal(charges.length,1);
  assert.deepEqual(charges[0].slice(1),["second-chance","normal",4]);
  const failed=r.stage({score:1000});
  assert.equal(failed.retried,true);
  assert.equal(failed.failed,false);
  assert.equal(r.states[0].campaign.index,0);
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[1]).loadout.used,true);
  const stale=stores[1].entries();
  const settled=r.stage({score:1000});
  assert.equal(settled.retried,false);
  assert.equal(settled.failed,true);
  assert.equal(r.states[0].track,null);
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[0]).status,"failed");
  r.close();
  stale.forEach(([key,value])=>stores[1].setItem(key,value));
  r=room(stores,[1,0]);
  assert.deepEqual(r.states[0].campaign.resumable,[]);
  r.close();
});


test("ordinary intro watchdog goes to ready without starting a round",()=>{
  const r=room([memory(),memory()]);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));
  r.advance(125);
  for(const client of r.clients.values())assert.ok(client.setReady("normal",true));
  r.advance(125);
  assert.ok(r.control.startRound());
  r.advance(125);
  assert.equal(r.states[0].bossIntro.mode,"comic");
  assert.equal(r.states[0].bossIntro.cast.stageCount,3);
  assert.ok(r.control.setBossIntroAction("skip"));
  r.advance(24_000);
  assert.equal(r.states[0].bossIntro.phase,"intro");
  r.advance(2_000);
  assert.equal(r.states[0].bossIntro.phase,"ready");
  assert.equal(r.starts.length,0);
  assert.equal(r.control.setBossIntroAction("ended"),false);
  r.close();
});

for (const size of [2,3,4]) test(`a ${size}-player intro requires a strict majority to skip, then all players to ready`,()=>{
  const r=room(Array.from({length:size},memory),Array.from({length:size},(_,i)=>i));
  assert.ok(r.control.setCampaignCourse("route-3","normal"));
  r.advance(125);
  const clients=[...r.clients.values()];
  clients.forEach((c,i)=>assert.ok(c.setReady(levels[i],true)));
  r.advance(125);
  assert.ok(r.control.startRound());
  r.advance(125);
  const threshold=Math.floor(size/2)+1;
  assert.equal(r.states[0].bossIntro.skipNeeded,threshold);
  assert.deepEqual(r.states[0].bossIntro.cast.players.map(x=>x.name),names.slice(0,size));
  assert.deepEqual(r.states[0].bossIntro.cast.players.map(x=>x.difficulty),levels.slice(0,size));
  assert.equal(r.control.setBossIntroAction("ready"),false);
  for(const c of clients.slice(0,threshold-1))assert.ok(c.setBossIntroAction("skip"));
  assert.ok(r.control.setBossIntroAction("skip"));
  r.advance(125);
  assert.equal(r.states[0].bossIntro.phase,"intro");
  assert.equal(r.states[0].bossIntro.skipped.length,threshold-1);
  assert.ok(clients[threshold-1].setBossIntroAction("skip"));
  r.advance(125);
  assert.equal(r.states[0].bossIntro.phase,"ready");
  clients.slice(0,-1).forEach(c=>assert.ok(c.setBossIntroAction("ready")));
  r.advance(4200);
  assert.equal(r.starts.length,0);
  assert.equal(r.states[0].bossIntro.ready.length,size-1);
  assert.ok(clients.at(-1).setBossIntroAction("ready"));
  r.advance(4200);
  assert.equal(r.starts.length,size);
  r.close();
});

test("room dog claims stay unique across simultaneous requests and preserve the rejected profile",()=>{
  const r=room([memory(),memory(),memory()], [0,1,2]);
  const dogId=dogs[4].id;
  assert.ok(r.clients.get(1).setCampaignAccess([],dogId,ids[1],1));
  assert.ok(r.clients.get(2).setCampaignAccess([],dogId,ids[2],2));
  r.advance(125);
  assert.deepEqual(r.access,[{seat:1,request:1,status:"accepted"},{seat:2,request:2,status:"dog-taken"}]);
  const players=()=>r.states[0].members;
  assert.equal(players()[1].dogId,dogId);
  assert.equal(players()[2].dogId,dogs[2].id);
  assert.equal(players()[2].coopProfile,ids[2]);
  assert.ok(r.clients.get(2).setCampaignAccess([],dogs[5].id,ids[2],3));
  r.advance(125);
  assert.equal(players()[2].dogId,dogs[5].id);
  assert.equal(players()[2].coopProfile,ids[2]);
  assert.equal(new Set(players().map(row=>row.dogId)).size,3);
  assert.equal(r.control.setCampaignAccess([],dogs[5].id,ids[0],4),false);
  assert.equal(players()[0].dogId,dogs[0].id);
  r.close();
});

test("FFA automatically assigns a distinct room dog when two defaults match",()=>{
  const r=room([memory(),memory()]);
  assert.ok(r.control.changeMode("ffa"));r.advance(125);
  assert.ok(r.control.chooseTrack("one"));r.advance(125);
  const look={direction:"down",dogId:dogs[0].id};
  assert.ok(r.control.setReady("normal",true,look));
  assert.ok(r.clients.get(1).setReady("normal",true,look));
  r.advance(125);
  assert.deepEqual(r.states[0].members.map(row=>row.dogId),[dogs[0].id,dogs[1].id]);
  assert.equal(look.dogId,dogs[0].id);
  assert.ok(r.control.startRound());r.advance(7000);
  assert.deepEqual(r.starts[0]?.roster.map(row=>row.look?.dogId),[dogs[0].id,dogs[1].id]);
  r.close();
});

test("Co-op remembers a no-Neutral draft across a host swap and guarantees the next Neutral",()=>{
  const stores=[memory(),memory()];
  let r=room(stores);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));
  r.advance(125);
  assert.ok(r.stage().won);
  r.resolve();
  const saved=readCoopCheckpoint(ids.slice(0,2),stores[0]);
  assert.equal(saved.lastDraftHadNeutral,false);
  r.close();
  r=room(stores,[1,0]);
  assert.ok(r.control.resumeCoop(saved.id));
  r.advance(250);
  assert.ok(r.stage().won);
  r.resolve();
  const next=readCoopCheckpoint(ids.slice(0,2),stores[1]);
  assert.equal(next.index,2);
  assert.equal(next.lastDraftHadNeutral,true);
  r.close();
});
