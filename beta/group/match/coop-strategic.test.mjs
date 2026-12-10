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
function room(stores, initial=[0,1], chargeLoadout=quote, loadoutOptions={}){
  let now=1000,serial=0;
  let active=[];
  const clocks=new Map(), clients=new Map(), states=[], starts=[], results=[], access=[], errors=[];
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
    const client=createGroupMatch({seat,strategicCoop:true,dogRoster:dogs,campaignCatalog:catalog,chargeLoadout,clock:()=>now,timers,perkRandom:()=>0,...(typeof loadoutOptions==="function"?loadoutOptions(who):loadoutOptions),
      campaignSeed:()=>"roundseed",getTrack:id=>tracks.includes(id)?{id,title:id,charts,duration:90}:null,
      rivalScores:(_id,_level,rivals,_attempt,_modifier,options={})=>{
        const {perk}=options; // Production scorer also destructures; null used to abort the boss.
        void perk;
        return rivals.map(id=>({id,finished:true,score:840000,accuracy:91,maxCombo:30}));
      },
      send(to,data){timers.setTimeout(()=>clients.get(to)?.receive(seat,structuredClone(data)),12);return true;},
      saveCheckpoint:(snapshot,key)=>saveCoopCheckpoint(snapshot,key,stores[who]),
      readCheckpoint:keys=>readCoopCheckpoint(keys,stores[who]),
      onState:view=>states[seat]=structuredClone(view),
      onCampaignAccess:(request,status)=>access.push({seat,request,status}),
      onError:error=>errors.push({seat,error}),onStart:e=>starts.push({seat,...e}),onResults:(rows,campaignResult)=>results.push({seat,rows,campaignResult})});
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
    let perk=null;
    for(let d=states[0].campaign.decision;d;d=states[0].campaign.decision){
      assert.equal(d.kind,"perk");
      const opts=d.options;
      for(const {seat} of active){
        const id=opts[splitVote&&seat!==0&&opts.length>1?1:0].id;
        assert.ok(clients.get(seat).voteCoop(d.index,d.kind,id));
      }
      perk=opts[0].id;
      advance(250);
    }
    return {perk};
  }
  return {control, clients,states,access,advance,starts,results,errors,stage,resolve,add,remove,close:()=>{for(const c of clients.values())c.close();}};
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
  const assigned=r.states[0].campaign.stage.rivals;
  assert.equal(assigned.length,2);
  assert.ok(assigned.every(dog=>!cached.rivalHistory[0].includes(dog)));
  assert.ok(assigned.every(dog=>!["beauceron","staffie"].includes(dog)));
  r.close();
  r=room(stores);
  assert.ok(r.control.resumeCoop(cached.id));
  r.advance(250);
  assert.deepEqual(r.states[0].campaign.stage.rivals,assigned);
  assert.equal(r.states[0].campaign.stage.perk,selected.perk);
  r.add(2);
  r.add(3);
  assert.equal(r.states[0].campaign.stage.rivals.length,4);
  assert.ok(r.states[0].campaign.stage.rivals.every(dog=>!["beauceron","staffie","collie","husky"].includes(dog)));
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

const fundedQuote = kind=>({allowed:true,fromStock:kind==="second-chance",cost:kind==="second-chance"?0:20,balance:9999});
function beginReadyGate(r){
  for(const client of r.clients.values())assert.ok(client.setReady("normal",true));
  r.advance(125);
  assert.ok(r.control.startRound());r.advance(125);
  assert.equal(r.control.requestReturnToLobby(),false);
  for(const client of r.clients.values())assert.ok(client.setBossIntroAction("ended"));
  r.advance(125);
  assert.equal(r.states[0].bossIntro.phase,"ready");
}
for(const {kinds,random,expected} of [
  {kinds:["none","second-chance"],random:.499,expected:"none"},
  {kinds:["none","second-chance"],random:.5,expected:"second-chance"},
  {kinds:["none","second-chance","second-chance"],random:0,expected:"second-chance"},
  {kinds:["none","second-chance","high-stakes","high-stakes"],random:0,expected:"high-stakes"}
]){
  test(`Co-op loadout ballot: ${kinds.join("/")} at ${random} → ${expected}`,()=>{
    const seen=[], rng=[], stores=kinds.map(memory);
    const r=room(stores,kinds.map((_,i)=>i),(...args)=>{seen.push(args);return quote(...args);},
      {quoteLoadout:fundedQuote,loadoutRandom:()=>{rng.push(random);return random;}});
    assert.equal(r.control.setCampaignCourse("route-3","normal","second-chance"),false);
    assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
    const candidates=r.states[1].campaign.loadoutBallot;
    assert.deepEqual(candidates.allowed,["none","second-chance","high-stakes"]);
    assert.deepEqual(candidates.eligible,kinds.map((_,i)=>i));
    assert.deepEqual(candidates.quotes["second-chance"],{allowed:true,fromStock:true,cost:0});
    assert.equal(JSON.stringify(candidates).includes("9999"),false);
    assert.equal(r.control.setCampaignCourse("route-3","normal"),false);
    for(const [seat,client] of r.clients){
      assert.ok(client.voteLoadout(kinds[seat]));
    }
    r.advance(125);
    assert.deepEqual(r.states.at(-1).campaign.loadoutBallot.votes,kinds.map((kind,seat)=>({seat,kind})));
    assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
    assert.equal(seen.length,0);
    assert.equal(r.states[0].campaign.loadout.kind,expected);
    assert.equal(r.states[0].campaign.loadoutBallot,null);
    assert.equal(rng.length,kinds.length===2?1:0);
    beginReadyGate(r);
    assert.equal(r.states.at(-1).bossIntro.cast.loadout,expected);
    for(const client of r.clients.values())assert.ok(client.setBossIntroAction("ready"));
    r.advance(4200);
    assert.equal(r.starts.length,kinds.length);
    assert.equal(seen.length,expected==="none"?0:1);
    r.close();
  });
}

test("unanimous Escape returns to lobby without charging; a no vote leaves readiness and funded gear is never charged twice",()=>{
  const seen=[], stores=[memory(),memory()];
  const r=room(stores,[0,1],(...args)=>{seen.push(args);return quote(...args);},{quoteLoadout:fundedQuote});
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.voteLoadout("second-chance"));
  r.advance(125);assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  let snapshot;
  const firstId=r.states[0].campaign.runId;
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[0]).loadout.funded,false);

  beginReadyGate(r);
  assert.ok(r.control.setBossIntroAction("ready"));
  assert.ok(r.clients.get(1).requestReturnToLobby());r.advance(125);
  assert.deepEqual(r.states[0].bossIntro.returnVote,{proposer:1,yes:[1]});
  assert.equal(r.control.setBossIntroAction("ready"),false);
  assert.equal(r.clients.get(1).setBossIntroAction("ready"),false);
  assert.equal(seen.length,0);
  assert.ok(r.control.voteReturnToLobby(false));r.advance(125);
  assert.deepEqual(r.states[0].bossIntro.ready,[0]);
  assert.equal(r.states[0].bossIntro.returnVote,null);
  assert.ok(r.control.requestReturnToLobby());r.advance(125);
  assert.ok(r.clients.get(1).voteReturnToLobby(true));r.advance(125);
  assert.equal(r.states[0].phase,"lobby");
  assert.equal(r.states[0].bossIntro,null);
  assert.equal(r.states[0].campaign.runId,firstId);
  assert.ok(r.states[0].members.every(row=>!row.ready));
  assert.equal(seen.length,0);
  assert.equal(r.starts.length,0);
  assert.ok(r.stage({score:1000}).retried);
  assert.equal(seen.length,1);
  snapshot=readCoopCheckpoint(ids.slice(0,2),stores[1]);
  assert.equal(snapshot.loadout.funded,undefined);
  assert.equal(snapshot.loadout.used,true);
  assert.ok(r.stage({score:1000}).failed);
  assert.equal(seen.length,1);
  r.close();
});

test("stock changes can re-publish eligibility without discarding votes; spectators cannot vote",()=>{
  let stocked=false;
  const r=room([memory(),memory(),memory()],[0,1,2],quote,{quoteLoadout:kind=>({allowed:stocked&&kind==="high-stakes",fromStock:stocked,cost:20})});
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  assert.ok(r.control.voteLoadout("none"));
  assert.ok(r.clients.get(1).voteLoadout("none"));
  r.advance(125);
  assert.deepEqual(r.states[1].campaign.loadoutBallot.allowed,["none"]);
  stocked=true;
  assert.ok(r.control.refreshLoadoutBallot());r.advance(125);
  assert.deepEqual(r.states[1].campaign.loadoutBallot.allowed,["none","high-stakes"]);
  assert.deepEqual(r.states[1].campaign.loadoutBallot.votes,[{seat:0,kind:"none"},{seat:1,kind:"none"}]);
  assert.ok(r.clients.get(1).voteLoadout("high-stakes"));r.advance(125);
  assert.ok(r.clients.get(2).choosePlace(4));r.advance(125);
  assert.equal(r.clients.get(2).voteLoadout("none"),false);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.eligible,[0,1]);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.votes,[{seat:0,kind:"none"},{seat:1,kind:"high-stakes"}]);
  r.close();
});

test("a resumed unfunded loadout never charges another host's profile",()=>{
  const stores=[memory(),memory()], seen=[];
  const onCharge=(...args)=>{seen.push(args);return quote(...args);};
  const options={quoteLoadout:fundedQuote};
  let r=room(stores,[0,1],onCharge,options);
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.voteLoadout("high-stakes"));
  r.advance(125);assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  const id=r.states[0].campaign.runId;
  r.close();
  r=room(stores,[1,0],onCharge,options);
  assert.ok(r.control.resumeCoop(id));r.advance(125);
  assert.equal(r.states[0].campaign.loadoutNeedsOriginalHost,true);
  for(const client of r.clients.values())assert.ok(client.setReady("normal",true));
  r.advance(125);
  assert.equal(r.control.startRound(),false);
  assert.equal(seen.length,0);
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[1]).loadout.funded,false);
  r.close();
});

function personalWallets(stock,events,spent=new Map()){
  return who=>({
    quoteLoadout(kind,level,length,runId){
      const inStock=stock[who]?.[kind]>0||spent.get(who+":"+runId)===kind;
      return {allowed:inStock,fromStock:inStock,cost:0};
    },
    consumeOwnedLoadout(runId,kind,level,length){
      const key=who+":"+runId;
      if(spent.get(key)===kind)return {ok:true,cost:kind==="high-stakes"?20:22};
      if(!stock[who]?.[kind])return {ok:false};
      stock[who][kind]--;spent.set(key,kind);events.push({who,runId,kind,level,length});
      return {ok:true,cost:kind==="high-stakes"?20:22};
    }
  });
}
test("a guest offers paid gear independently from voting; losing offer retained and winner consumed only on validated start",()=>{
  const stores=[memory(),memory(),memory()], events=[];
  const stock=[{},{"second-chance":1},{"high-stakes":1}];
  const r=room(stores,[0,1,2],()=>{assert.fail("legacy host wallet charged");},personalWallets(stock,events));
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  assert.equal(r.control.offerLoadout("second-chance"),false);
  assert.ok(r.clients.get(1).offerLoadout("second-chance"));
  assert.ok(r.clients.get(2).offerLoadout("high-stakes"));
  r.advance(125);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.offers,[{seat:1,kind:"second-chance"},{seat:2,kind:"high-stakes"}]);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.votes,[]);
  assert.ok(r.control.voteLoadout("high-stakes"));
  assert.ok(r.clients.get(1).voteLoadout("second-chance"));
  assert.ok(r.clients.get(2).voteLoadout("high-stakes"));
  r.advance(125);assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  const c=r.states[0].campaign;
  assert.equal(c.loadout.kind,"high-stakes");
  assert.equal(c.loadout.owner,ids[2]);  // Third player is not a founder.
  assert.equal(c.loadout.funded,false);
  assert.equal(c.loadoutAuthorized,true);
  beginReadyGate(r);
  assert.deepEqual(r.states[1].bossIntro.cast.gearSponsor,{seat:2,name:names[2]});
  assert.equal(events.length,0);
  assert.ok(r.control.requestReturnToLobby());r.advance(125);
  assert.ok(r.clients.get(1).voteReturnToLobby(true));
  assert.ok(r.clients.get(2).voteReturnToLobby(true));
  r.advance(125);
  assert.equal(r.states[0].phase,"lobby");
  assert.equal(events.length,0);
  assert.equal(stock[2]["high-stakes"],1);
  beginReadyGate(r);
  for(const client of r.clients.values())assert.ok(client.setBossIntroAction("ready"));
  r.advance(4200);
  assert.equal(r.starts.length,3);
  assert.deepEqual(events,[{who:2,runId:c.runId,kind:"high-stakes",level:"normal",length:4}]);
  assert.equal(stock[1]["second-chance"],1);
  assert.equal(stock[2]["high-stakes"],0);
  assert.equal(r.states[0].campaign.loadout.funded,undefined);
  assert.equal(readCoopCheckpoint(ids.slice(0,2),stores[0]).loadout.stake,20);
  r.close();
});

test("canceling an offer removes dependent votes and queued votes cannot cross new ballot generations",()=>{
  const r=room([memory(),memory()], [0,1],quote,personalWallets([{},{"second-chance":1}],[]));
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  const old=r.states[0].campaign.loadoutBallot.id;
  assert.ok(r.clients.get(1).offerLoadout("second-chance"));r.advance(125);
  assert.ok(r.control.voteLoadout("second-chance"));
  assert.ok(r.clients.get(1).offerLoadout(null));r.advance(125);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.allowed,["none"]);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.votes,[]);
  assert.ok(r.control.setLoadoutBallot("route-3","hard"));r.advance(125);
  assert.notEqual(r.states[0].campaign.loadoutBallot.id,old);
  r.control.receive(1,{protocol:"wuffbeat-group-1",op:"coop-loadout-offer",id:old,kind:"second-chance",offerId:ids[1]});
  r.control.receive(1,{protocol:"wuffbeat-group-1",op:"coop-loadout-vote",id:old,kind:"none"});
  assert.deepEqual(r.states[0].campaign.loadoutBallot.offers,[]);
  assert.deepEqual(r.states[0].campaign.loadoutBallot.votes,[]);
  r.close();
});

test("unfunded guest sponsor checkpoint requires explicit reauthorization on reload",()=>{
  const stores=[memory(),memory()], events=[], stock=[{},{"second-chance":1}];
  const wallets=personalWallets(stock,events);
  let r=room(stores,[0,1],quote,wallets);
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  assert.ok(r.clients.get(1).offerLoadout("second-chance"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.voteLoadout("second-chance"));
  r.advance(125);assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  const id=r.states[0].campaign.runId;
  r.close();
  r=room(stores,[1,0],quote,wallets);
  assert.ok(r.control.resumeCoop(id));r.advance(125);
  assert.equal(r.states[0].campaign.loadoutAuthorized,false);
  assert.equal(r.clients.get(1).authorizeLoadout(),false);
  assert.ok(r.control.authorizeLoadout());r.advance(125);
  assert.equal(r.states[1].campaign.loadoutAuthorized,true);
  assert.equal(events.length,0);
  assert.ok(r.stage({score:1000}).retried);
  assert.equal(events.length,1);
  assert.equal(events[0].who,1);
  assert.ok(r.stage({score:1000}).failed);
  assert.equal(events.length,1);
  r.close();
});

test("opening a new ballot cannot start the previous checkpoint and canceling preserves it",()=>{
  const r=room([memory(),memory()],[0,1],quote,personalWallets([{},{}],[]));
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.voteLoadout("none"));
  r.advance(125);assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  const oldId=r.states[0].campaign.runId;
  for(const client of r.clients.values())assert.ok(client.setReady("normal",true));
  r.advance(125);
  assert.ok(r.control.setLoadoutBallot("route-3","hard"));r.advance(125);
  assert.ok(r.states[0].members.every(row=>!row.ready));
  assert.equal(r.control.startRound(),false);
  for(const client of r.clients.values())assert.equal(client.setReady("normal",true),false);
  assert.equal(r.clients.get(1).cancelLoadoutBallot(),false);
  assert.ok(r.control.cancelLoadoutBallot());r.advance(125);
  assert.equal(r.states[1].campaign.loadoutBallot,null);
  assert.equal(r.states[0].campaign.runId,oldId);
  assert.ok(r.stage().won);
  r.close();
});

test("a sponsor disconnect before admission is not debited and cannot be silently replaced",()=>{
  const stores=[memory(),memory(),memory()], events=[];
  const stock=[{},{"second-chance":1},{"second-chance":1}];
  const r=room(stores,[0,1,2],quote,personalWallets(stock,events));
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  assert.ok(r.clients.get(1).offerLoadout("second-chance"));
  assert.ok(r.clients.get(2).offerLoadout("second-chance"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.voteLoadout("second-chance"));
  r.advance(125);assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  const id=r.states[0].campaign.runId;
  beginReadyGate(r);
  assert.equal(r.states[0].bossIntro.cast.gearSponsor.seat,1);
  assert.ok(r.control.setBossIntroAction("ready"));
  r.remove(1);
  assert.equal(r.states[0].phase,"lobby");
  assert.equal(r.states[0].campaign.runId,id);
  assert.equal(r.states[0].campaign.loadoutNeedsSponsor,true);
  assert.equal(r.states[0].campaign.loadout.owner,ids[1]);
  assert.equal(r.clients.get(2).authorizeLoadout(),false);
  assert.equal(events.length,0);
  assert.equal(r.starts.length,0);
  assert.deepEqual(stock,[{},{"second-chance":1},{"second-chance":1}]);
  r.close();
});

test("human shop browsing clears Ready, blocks launch and resets on seat moves",()=>{
  const r=room([memory(),memory()],[0,1]);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.setReady("normal",true));
  r.advance(125);
  const guest=r.clients.get(1);
  assert.ok(guest.setShopOpen(true));r.advance(125);
  assert.equal(r.states[0].members[0].ready,true);
  assert.equal(r.states[0].members[1].inShop,true);
  assert.equal(r.states[0].members[1].ready,false);
  assert.equal(guest.setReady("normal",true),false);
  assert.equal(r.control.startRound(),false);
  assert.ok(guest.setShopOpen(false));r.advance(125);
  assert.equal(r.states[0].members[1].inShop,false);
  assert.equal(r.states[0].members[1].ready,false);
  assert.ok(guest.setShopOpen(true));r.advance(125);
  assert.ok(guest.choosePlace(4));r.advance(125);
  assert.equal(r.states[0].members[1].inShop,false);
  assert.ok(guest.setShopOpen(true));r.advance(125);
  assert.equal(r.states[0].members[1].inShop,true);
  r.close();
});

test("at most one of two, three, or four simultaneous companion claims succeeds",()=>{
  for(const count of [2,3,4]){
    const r=room(ids.map(()=>memory()),Array.from({length:count},(_,index)=>index));
    const contested="malinois";
    for(const [seat,player] of [...r.clients].reverse())
      player.setCampaignAccess([],contested,ids[seat],700+seat);
    r.advance(250);
    const claims=r.access.filter(row=>row.request>=700);
    assert.equal(claims.filter(row=>row.status==="accepted").length,1);
    assert.equal(claims.filter(row=>row.status==="dog-taken").length,count-1);
    for(const view of r.states.filter(Boolean))
      assert.equal(view.members.filter(row=>row.dogId===contested).length,1);
    r.close();
  }
});

test("human timing perks sync for both players without changing the rival or ally chart rules",()=>{
  const stores=[memory(),memory()];
  let r=room(stores);
  assert.ok(r.control.setCampaignCourse("route-3","expert"));r.advance(125);
  assert.ok(r.stage({levels:["expert","expert"]}).won);r.resolve();
  let snapshot=readCoopCheckpoint(ids.slice(0,2),stores[0]);
  r.close();
  function resumeWith(perk){
    snapshot={...snapshot,perk,version:snapshot.version+1};
    for(let i=0;i<2;i++)saveCoopCheckpoint(snapshot,ids[i],stores[i]);
    const fresh=room(stores,[1,0]);
    assert.ok(fresh.control.resumeCoop(snapshot.id));fresh.advance(125);
    return fresh;
  }
  r=resumeWith("tight-window");
  assert.ok(r.stage({levels:["normal","expert"],afterGate:gate=>assert.equal(gate.cast.perk,"tight-window")}).won);
  assert.equal(r.starts.length,2);
  for(const start of r.starts){
    assert.deepEqual(start.roster.map(row=>[row.difficulty,row.modifier]),[["normal","perk-tight"],["expert","perk-tight"]]);
    assert.ok(start.rivalRound.stage.rivalModifiers.every(value=>value==="standard"));
  }
  r.resolve();
  assert.ok(r.stage({levels:["expert","expert"]}).won);r.resolve();
  snapshot=readCoopCheckpoint(ids.slice(0,2),stores[0]);r.close();
  r=resumeWith("wide-window");
  assert.ok(r.stage({levels:["normal","expert"],afterGate:gate=>assert.equal(gate.cast.perk,"wide-window")}).won);
  assert.equal(r.starts.length,2);
  for(const start of r.starts){
    assert.deepEqual(start.roster.map(row=>[row.difficulty,row.modifier]),[["hard","perk-wide"],["expert","boss-perk-wide"]]);
    assert.ok(start.rivalRound.stage.rivalModifiers.every(value=>value==="boss-timing"));
    assert.ok(start.rivalRound.stage.allyModifiers.every(value=>value==="boss-timing"));
  }
  r.close();
});

for(const humans of [2,4])test(`Co-op rival rotation survives resume with ${humans} humans and saves actual cleared casts`,()=>{
  const roster=Array.from({length:humans},(_,i)=>i), stores=roster.map(memory);
  let r=room(stores,roster);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  const first=r.states[0].campaign.stage.rivals;
  assert.equal(first.length,humans);
  assert.ok(r.stage().won);
  const saved=readCoopCheckpoint(ids.slice(0,2),stores[0]);
  assert.deepEqual(saved.rivalHistory,[first]);
  const decision=r.states[0].campaign.decision;
  assert.ok(decision.options.every(row=>!first.includes(row.dog)));
  r.close();
  r=room(stores,roster);
  assert.ok(r.control.resumeCoop(saved.id));r.advance(250);
  assert.deepEqual(r.states[0].campaign.decision,decision);
  r.resolve();
  const second=r.states[0].campaign.stage.rivals;
  assert.equal(second.length,humans);
  assert.ok(!first.includes(second[0]));
  assert.equal(second.filter(id=>!first.includes(id)).length,Math.min(humans,dogs.length-2*humans));
  assert.ok(r.stage().won);
  r.resolve();
  const third=r.states[0].campaign.stage.rivals;
  assert.equal(third.length,humans); // Penultimate regular stage, not the finale.
  assert.notEqual(third[0],second[0]);
  assert.ok(r.stage().won);
  assert.deepEqual(readCoopCheckpoint(ids.slice(0,2),stores[0]).rivalHistory,[first,second,third]);
  r.close();
});

test("resume skips an old uncast rival ballot but keeps a previously chosen rival and track",()=>{
  const stores=[memory(),memory()];
  let r=room(stores);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));
  r.advance(125);
  assert.equal(r.stage().won,true);
  const cached=readCoopCheckpoint(ids.slice(0,2),stores[0]);
  const originalOrder=[...cached.order];
  const lead="corgi";
  const oldChoice={kind:"rival",index:cached.index,options:[{id:"old-rival",track:"eight",dog:lead,pattern:"Fast sections"}]};
  r.close();
  const write=snapshot=>stores.forEach((store,i)=>assert.ok(saveCoopCheckpoint(snapshot,ids[i],store)));
  write({...cached,version:cached.version+1,choice:oldChoice,lead:null});
  r=room(stores);
  assert.ok(r.control.resumeCoop(cached.id));
  r.advance(250);
  const decision=r.states[0].campaign.decision;
  assert.equal(decision.kind,"perk");
  assert.equal(r.control.voteCoop(decision.index,"rival","old-rival"),false);
  assert.deepEqual(readCoopCheckpoint(ids.slice(0,2),stores[0]).order,originalOrder);
  r.close();

  const pending=readCoopCheckpoint(ids.slice(0,2),stores[0]);
  const oldChosen={...pending,version:pending.version+1,lead};
  write(oldChosen);
  r=room(stores);
  assert.ok(r.control.resumeCoop(cached.id));r.advance(250);
  r.resolve();
  assert.equal(r.states[0].campaign.stage.rivals[0],lead);
  assert.deepEqual(readCoopCheckpoint(ids.slice(0,2),stores[0]).order,originalOrder);
  r.close();
});

function prepareAutomaticStage(r, seats=[0,1]){
  r.advance(24);
  const gate=r.states[0].bossIntro;
  assert.ok(gate);assert.equal(gate.phase,"intro");
  assert.deepEqual(gate.required,seats);
  for(const id of seats)assert.ok(r.clients.get(id).setBossIntroAction("ended"));
  r.advance(64);
  assert.equal(r.states[0].bossIntro.phase,"ready");
  const starts=r.starts.length;
  assert.ok(r.clients.get(seats[0]).setBossIntroAction("ready",{direction:"down"}));
  r.advance(250);
  if(seats.length>1)assert.equal(r.starts.length,starts);
  for(const id of seats.slice(1))assert.ok(r.clients.get(id).setBossIntroAction("ready",{direction:"down"}));
  r.advance(6250);
  assert.equal(r.starts.filter(entry=>entry.seat===0).at(-1).id,gate.id);
  for(const id of seats)assert.ok(r.clients.get(id).reportResult({score:950000,accuracy:96,maxCombo:95}));
  r.advance(64);
  assert.equal(r.results.filter(row=>row.seat===0).at(-1).campaignResult.won,true);
  return gate;
}

test("automatic co-op launch requires no lobby Ready, but waits for every asset-prepared client",()=>{
  const r=room([memory(),memory()],[0,1],quote,{campaignAutoFlow:true});
  assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  assert.equal(r.states[0].members.some(row=>row.ready),false);
  assert.ok(r.control.startRound());r.advance(125);
  prepareAutomaticStage(r);
  assert.equal(r.states[0].campaign.decision.remainingMs,null);
  assert.equal(r.starts.filter(row=>row.seat===0).length,1);
  assert.equal(r.errors.length,0);
  r.close();
});

test("one fixed ten-second deadline covers Results perks; switching vote never resets it and spectators do not vote",()=>{
  const r=room([memory(),memory(),memory()],[0,1,2],quote,{campaignAutoFlow:true,perkRandom:()=>.999});
  assert.ok(r.clients.get(2).choosePlace(4));r.advance(125);
  assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  assert.ok(r.control.startRound());r.advance(125);
  prepareAutomaticStage(r);
  let d=r.states[0].campaign.decision;
  r.advance(12_000);
  assert.equal(r.states[0].campaign.decision.remainingMs,null);
  assert.equal(r.states[0].bossIntro,null);
  assert.ok(r.control.voteCoop(d.index,d.kind,d.options[0].id));
  assert.equal(r.states[0].campaign.decision.remainingMs,10_000);
  assert.ok(r.clients.get(2).voteCoop(d.index,d.kind,d.options[2].id)); // wire sent; authority ignores spectator
  r.advance(9000);
  assert.ok(r.control.voteCoop(d.index,d.kind,d.options[1].id));
  assert.equal(r.states[0].campaign.decision.remainingMs,1000);
  assert.equal(r.states[0].campaign.decision.votes.length,1);
  r.advance(999);assert.equal(r.states[0].bossIntro,null);
  r.advance(1);
  assert.equal(r.states[0].bossIntro.cast.perk,d.options[1].id);
  assert.equal(r.control.startRound(),false);
  assert.equal(r.control.voteCoop(d.index,d.kind,d.options[0].id),false);
  prepareAutomaticStage(r);
  d=r.states[0].campaign.decision;
  assert.ok(r.control.voteCoop(d.index,d.kind,d.options[0].id));
  assert.ok(r.clients.get(1).voteCoop(d.index,d.kind,d.options[1].id));
  r.advance(12);
  assert.equal(r.states[0].bossIntro.cast.perk,d.options[1].id,"guest can win exact tie");
  prepareAutomaticStage(r);
  d=r.states[0].campaign.decision;
  assert.ok(r.control.voteCoop(d.index,d.kind,d.options[0].id));
  assert.ok(r.clients.get(1).voteCoop(d.index,d.kind,d.options[0].id));
  r.advance(24);
  assert.equal(r.states[0].bossIntro.mode,"boss");
  const gate=prepareAutomaticStage(r);
  assert.ok(r.results.filter(row=>row.seat===0).at(-1).campaignResult.done);
  assert.equal(new Set(r.starts.filter(row=>row.seat===0).map(row=>row.id)).size,4);
  assert.equal(gate.cast.stageIndex,3);
  assert.equal(r.errors.length,0);
  r.close();
});

test("the first loadout ballot auto-launches after ten seconds, but replacing the ballot clears its window",()=>{
  const r=room([memory(),memory()],[0,1],quote,{campaignAutoFlow:true,quoteLoadout:fundedQuote});
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  assert.ok(r.control.voteLoadout("none"));
  r.advance(9000);
  assert.ok(r.control.setLoadoutBallot("route-3","hard"));r.advance(1000);
  assert.equal(r.states[0].campaign.loadoutBallot.remainingMs,null);
  assert.equal(r.states[0].campaign.loadoutBallot.votes.length,0);
  assert.equal(r.states[0].bossIntro,null);
  assert.ok(r.control.voteLoadout("none"));
  r.advance(9999);assert.equal(r.states[0].bossIntro,null);
  r.advance(1);assert.equal(r.states[0].bossIntro.cast.loadout,"none");
  r.close();
});

test("automatic vote and preparation do not consume personal gear without the sponsoring player's explicit offer",()=>{
  const stores=[memory(),memory()], events=[], stock=[{},{"second-chance":1}];
  const wallets=personalWallets(stock,events);
  const r=room(stores,[0,1],quote,who=>({...wallets(who),campaignAutoFlow:true}));
  assert.ok(r.control.setLoadoutBallot("route-3","normal"));r.advance(125);
  assert.equal(r.control.voteLoadout("second-chance"),false);
  assert.ok(r.clients.get(1).offerLoadout("second-chance"));r.advance(125);
  for(const client of r.clients.values())assert.ok(client.voteLoadout("second-chance"));
  r.advance(125);assert.ok(r.states[0].bossIntro);
  assert.equal(events.length,0);
  prepareAutomaticStage(r);
  assert.equal(events.length,1);
  assert.equal(events[0].who,1);
  r.close();
});

test("failed asset preparation never starts and leaves the same checkpoint retryable",()=>{
  const r=room([memory(),memory()],[0,1],quote,{campaignAutoFlow:true});
  assert.ok(r.control.setCampaignCourse("route-3","normal"));r.advance(125);
  assert.ok(r.control.startRound());r.advance(125);
  const id=r.states[0].campaign.runId;
  for(const client of r.clients.values())assert.ok(client.setBossIntroAction("ended"));
  r.advance(125);
  assert.ok(r.clients.get(1).setBossIntroAction("prepare-failed"));
  r.advance(1000);
  assert.equal(r.starts.length,0);
  assert.equal(r.states[0].campaign.runId,id);
  assert.equal(r.states[0].phase,"lobby");
  assert.ok(r.errors[0].error.includes("could not load"));
  assert.ok(r.control.startRound());
  r.close();
});
