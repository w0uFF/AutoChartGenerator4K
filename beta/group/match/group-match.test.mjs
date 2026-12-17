import test from "node:test";
import assert from "node:assert/strict";
import {createGroupMatch,campaignTeamResults,roundScoreboard} from "./group-match.mjs";
const roster=[0,1,2,3].map(seat=>({seat,id:"player-"+seat,lobbyVR:true,name:"Player "+seat}));
const charts=Object.fromEntries(["easy","normal","hard","expert"].map(d=>[d,{notes:[{t:1,lane:1}]}]));
const dogRoster=["beauceron","staffie","collie","husky","beagle","swiss","aussie","malinois"].map((id,i)=>({id,name:"Dog "+i}));
function seed(offsets=[0,130,-210,480], opts={}){
 let now=1000, serial=0;
 const jobs=new Map(),starts=[],results=[],progress=[],departures=[];
 const timers={setTimeout(fn,delay){const id=++serial;jobs.set(id,{fn,at:now+delay});return id;},clearTimeout:id=>jobs.delete(id)};
 const advance=(amount)=>{
  const end=now+amount;
  while(true){
   const next=[...jobs].sort((a,b)=>a[1].at-b[1].at)[0];
   if(!next||next[1].at>end)break;
   jobs.delete(next[0]);now=next[1].at;next[1].fn();
  }
  now=end;
 };
 const players=offsets.map((offset,seat)=>createGroupMatch({seat,dogRoster,...opts,clock:()=>now+offset,timers,
  getTrack:id=>["test","first","final","encore","cat-boss-finale"].includes(id)?{charts,duration:20}:null,
  send(to,data){timers.setTimeout(()=>players[to]?.receive(seat,structuredClone(data)),30+Math.max(seat,to)*10);return true;},
  onStart:e=>starts.push({seat,...e}),onProgress:(from,val)=>progress.push({seat,from,val}),onResults:(rows,campaignResult)=>results.push({seat,rows,campaignResult}),onDeparture:(player,reason)=>departures.push({seat,player:player.seat,reason})}));
 const members=Array.from({length:players.length},(_,seat)=>({...(roster[seat]??{seat,id:"player-"+seat,lobbyVR:true,name:"Player "+seat}),lobbyVR:true}));
 players.forEach(p=>p.roster(members));
 for(let s=1;s<players.length;s++){players[0].peerState(s,"open");players[s].peerState(0,"open");}
 advance(100);
 return {players,starts,results,progress,departures,advance,offsets};
}
test("4 just-ready players synchronize one shared start and get the same results",()=>{
 const {players:p,starts,results,advance,offsets,progress}=seed();
 assert.equal(p[1].chooseTrack("test"),false);
 assert.equal(p[0].chooseTrack("test"),true);
 advance(100);
 for(let i=0;i<4;i++)assert.equal(p[i].setReady(["easy","normal","hard","expert"][i],true),true);
 assert.equal(p[0].startRound(),false);
 advance(100);
 assert.equal(p[0].startRound(),true);
 advance(800);
 assert.equal(starts.length,4);
 assert.equal(new Set(starts.map(s=>s.deadline-offsets[s.seat])).size,1);
 assert.deepEqual(starts.find(s=>s.seat===3).roster.map(x=>x.difficulty),["easy","normal","hard","expert"]);
 const stage={t:30,score:1000,combo:2,pressed:1,pulses:1,holds:[-1,-1,-1,-1],judged:[0],accuracy:100,stageDog:"beauceron"};
 assert.ok(p[3].reportProgress({score:1000,maxCombo:2,accuracy:100,time:.03,stage}));
 advance(160);
 assert.deepEqual(progress.map(p=>p.from),[3,3,3]);assert.equal(progress[2].val.stage.stageDog,"beauceron");
 advance(4000);
 assert.equal(p[2].reportResult({score:1000001,accuracy:100,maxCombo:500}),false);
 for(let i=0;i<4;i++)assert.ok(p[i].reportResult({score:90+i,accuracy:90,maxCombo:10}));
 advance(300);
 assert.equal(results.length,4);
 assert.ok(results.every(r=>r.rows.map(row=>row.seat).join(",")==="3,2,1,0"));
 assert.equal(p[0].getState().phase,"lobby");
 assert.ok(p[0].getState().members.every(m=>!m.ready));
 p.forEach(c=>c.close());
});
test("lost guest never hands a running seat to a new joiner",()=>{
 const {players:p,starts,results,advance}=seed([0,24,49]);
 p[0].chooseTrack("test");advance(100);p.forEach(x=>x.setReady("hard",true));advance(100);
 p[0].startRound();advance(800);assert.equal(starts.length,3);advance(4000);
 p[0].roster([roster[0],roster[1],{...roster[2],id:"replacement"}]);
 p[0].peerState(2,"open");
 assert.ok(p[0].reportResult({score:50,accuracy:10,maxCombo:1}));
 assert.ok(p[1].reportResult({score:10,accuracy:5,maxCombo:0}));
 advance(500);
 assert.ok(results[0].rows.some(x=>x.seat===2&&x.id==="player-2"&&x.state==="disconnected"));
 p.forEach(c=>c.close());
});
test("cannot launch when a seat disengages between readiness and countdown",()=>{
 const {players:p,starts,advance}=seed([0,10]);
 p[0].chooseTrack("test");advance(100);p.forEach(x=>x.setReady("hard",true));advance(100);
 p[0].startRound();p[0].peerState(1,"closed");advance(1500);
 assert.equal(starts.length,0);
 assert.equal(p[0].getState().phase,"lobby");
 p.forEach(c=>c.close());
});
test("room host controls are delegated, removable, and distinct from the original connection owner",()=>{
 const {players:p,advance,starts}=seed();
 assert.equal(p[1].manage("grant",2),false);
 assert.equal(p[0].manage("grant",1),true);
 advance(100);
 assert.equal(p[1].chooseTrack("test"),true);
 advance(100);
 assert.equal(p[3].getState().track,"test");
 assert.equal(p[0].manage("revoke",1),true);
 assert.equal(p[0].manage("transfer",2),true);
 advance(100);
 assert.equal(p[1].chooseTrack("test"),false);
 assert.equal(p[0].chooseTrack("test"),false);
 assert.equal(p[0].manage("grant",1),false);
 assert.equal(p[2].manage("kick",3),true);
 advance(100);
 assert.deepEqual(p[0].getState().members.map(v=>v.seat),[0,1,2]);
 assert.equal(p[0].roster(roster),true);
 assert.deepEqual(p[0].getState().members.map(v=>v.seat),[0,1,2]);
 p.slice(0,3).forEach(x=>x.setReady("normal",true));advance(100);
 assert.equal(p[0].startRound(),false);
 assert.equal(p[2].startRound(),true);advance(800);
 assert.equal(starts.length,3);
 p.forEach(c=>c.close());
});
test("the first queue entry is authoritative; owners can remove their own entries",()=>{
 const {players:p,advance}=seed([0,24,49]);
 const key="a".repeat(64), id="import:"+key, meta={key,title:"Shared WAV",levels:["normal"],size:5000,audioKey:"b".repeat(64),setKey:"c".repeat(64)};
 assert.equal(p[0].manage("grant",1),true);
 advance(120);
 assert.equal(p[1].editQueue("add",id,meta),true);
 advance(120);
 assert.equal(p[0].getState().track,id);
 assert.equal(p[0].chooseTrack("test"),true);
 assert.equal(p[0].getState().queue.length,2);
 assert.equal(p[0].chooseTrack("test"),false);
 assert.equal(p[2].editQueue("remove",id),false);
 assert.equal(p[0].editQueue("up","test"),true);
 advance(120);
 assert.equal(p[2].getState().track,"test");
 assert.equal(p[1].editQueue("remove",id),true);
 advance(120);
 assert.deepEqual(p[0].getState().queue.map(x=>x.id),["test"]);
 p.forEach(c=>c.close());
});
test("campaign mode is host-selected, requires a common unlocked stage, and retains the Free-for-All queue",()=>{
 const {players:p,advance,starts,results}=seed([0,24,49,82]);
 p[0].chooseTrack("test");advance(100);
 assert.equal(p[1].changeMode("coop"),false);
 assert.equal(p[0].changeMode("coop"),true);advance(100);
 assert.equal(p[0].getState().mode,"coop");
 assert.equal(p[0].getState().track,null);
 assert.equal(p[0].chooseTrack("test"),false);
 p.forEach(x=>assert.equal(x.setCampaignAccess(["test"]),true));advance(100);
 assert.equal(p[0].chooseTrack("test"),true);advance(100);
 p.forEach(x=>x.setReady("normal",true));advance(100);
 assert.equal(p[0].startRound(),true);advance(800);
 assert.ok(starts.length===4&&starts.every(event=>event.mode==="coop"));
 advance(4000);
 p.forEach(x=>x.reportResult({score:800000,accuracy:81,maxCombo:4}));advance(300);
 assert.equal(results.length,4);
 assert.equal(p[0].getState().track,"test");
 assert.equal(p[0].changeMode("ffa"),true);advance(100);
 assert.equal(p.at(-1).getState().track,"test");
 assert.equal(p[1].getState().mode,"ffa");
 p.forEach(c=>c.close());
});

const resultRow=(seat,score,accuracy,maxCombo=4,perfects=0)=>({...roster[seat],state:"finished",
 result:{score,accuracy,maxCombo,counts:{Marvelous:1,Perfect:perfects,Great:2,Good:0,Bad:0,Miss:0}}});

test("Campaign team clears on a true arithmetic average and requires each player to finish",()=>{
 const a=resultRow(0,900000,90),b=resultRow(1,600000,60);
 const team=campaignTeamResults([a,b]);
 assert.equal(team.score,750000);
 assert.equal(team.accuracy,75);
 assert.equal(team.passed,true);
 assert.equal(campaignTeamResults([a,{...b,result:{...b.result,accuracy:59.999}}]).passed,false);
 let incomplete=campaignTeamResults([a,{...b,state:"disconnected",result:null}]);
 assert.equal(incomplete.complete,false);
 assert.equal(incomplete.passed,false);
 assert.equal(incomplete.score,null);
 assert.equal(incomplete.players[1].place,null);
});

test("Campaign gives positive awards to every strong performer and only teases a clear low-performing last player",()=>{
 const a=resultRow(0,920000,95,20,7),b=resultRow(1,900000,92,42,10),c=resultRow(2,860000,90,17,2);
 const group=campaignTeamResults([c,a,b]);
 assert.deepEqual(group.players.map(row=>row.place),[1,2,3]);
 assert.ok(group.players[0].titles.includes("MVP"));
 assert.ok(group.players[1].titles.includes("Combo Master"));
 assert.ok(group.players[1].titles.includes("Perfect Magnet"));
 assert.ok(group.players[2].titles.length>0);
 assert.equal(group.players.some(row=>row.playful),false);
 const soft=campaignTeamResults([a,b,resultRow(2,500000,62)]);
 assert.ok(soft.players[2].titles.includes("Emotional Support Rhythm"));
 assert.equal(campaignTeamResults([a,b,{...b,seat:2}]).players[2].playful,false);
});

test("only permitted room members can change the preview; it does not change the queue or readiness",()=>{
 const {players:p,advance}=seed([0,24,49]);
 assert.equal(p[0].chooseTrack("test"),true);
 const packageMeta={title:"Preview",key:"f".repeat(64),audioKey:"a".repeat(64),setKey:"b".repeat(64),size:1024,levels:["normal"]};
 const second="import:"+packageMeta.key;
 assert.equal(p[0].editQueue("add",second,packageMeta),true);advance(100);
 p[0].setReady("normal",true);
 const before=p[0].getState();
 assert.equal(p[1].choosePreview(second),false);
 p[0].manage("grant",1);advance(100);
 assert.equal(p[1].choosePreview(second),true);advance(100);
 assert.ok(p.every(player=>player.getState().previewTrack===second));
 assert.deepEqual(p[0].getState().queue,before.queue);
 assert.equal(p[0].getState().revision,before.revision);
 assert.equal(p[0].getState().members[0].ready,true);
 assert.equal(p[0].choosePreview("not-in-queue"),false);
 assert.equal(p[0].editQueue("remove",second),true);advance(100);
 assert.ok(p.every(player=>player.getState().previewTrack===null));
 p.forEach(c=>c.close());
});

test("authorized players can move any playlist row atomically while guests without access cannot",()=>{
 const {players:p,advance}=seed([0,24,49]);
 const imported={title:"Guest import",key:"f".repeat(64),audioKey:"a".repeat(64),setKey:"b".repeat(64),size:1024,levels:["normal"]};
 const id="import:"+imported.key;
 p[0].chooseTrack("test");
 p[0].editQueue("add",id,imported);advance(100);
 assert.equal(p[1].editQueue("move",id,{target:"test",after:false}),false);
 p[0].manage("grant",1);advance(100);
 assert.equal(p[1].editQueue("move",id,{target:"test",after:false}),true);advance(100);
 assert.deepEqual(p[2].getState().queue.map(row=>row.id),[id,"test"]);
 assert.equal(p[0].editQueue("move",id,{target:id,after:true}),false);
 assert.equal(p[0].editQueue("move",id,{target:"missing",after:true}),false);
 assert.equal(p[0].editQueue("move",id,{target:"test",after:true}),true);advance(100);
 assert.equal(p[2].getState().track,"test");
 p.forEach(c=>c.close());
});

test("the shared scoreboard ranks four players, shares exact ties and skips absent results",()=>{
 const a=resultRow(0,950000,96,55,2),b=resultRow(1,930000,95,90,25),c={...a,seat:2},d={...roster[3],state:"disconnected",result:null};
 const board=roundScoreboard([d,b,c,a]);
 assert.deepEqual(board.players.map(p=>[p.seat,p.place]),[[0,1],[2,1],[1,3],[3,null]]);
 assert.ok(board.players.slice(0,2).every(p=>p.titles.includes("MVP")));
 assert.deepEqual(board.players[2].titles,["Combo Master","Perfect Magnet","Marvelous Machine"]);
 assert.deepEqual(board.players[3].titles,[]);
 assert.equal(board.players.some(p=>p.playful),false);
});
test("no joke badge for a good last place, a low-score tie or penalties alone",()=>{
 const a=resultRow(0,900000,95), weak=resultRow(1,650000,67);
 assert.equal(roundScoreboard([a,weak]).players[1].playful,true);
 assert.equal(roundScoreboard([a,weak,{...weak,seat:2}]).players.some(p=>p.playful),false);
 assert.equal(roundScoreboard([a,resultRow(1,630000,92)]).players[1].playful,false);
 assert.equal(roundScoreboard([a,resultRow(1,800000,65)]).players[1].playful,false);
});

test("host can grant a co-host operational controls without transferring ownership",()=>{
 const {players:p,advance,starts}=seed();
 assert.equal(p[0].manage("grant-cohost",1),true);
 advance(100);
 assert.ok(p.every(c=>c.getState().hostSeat===0));
 assert.ok(p.every(c=>c.getState().members[1].coHost));
 assert.equal(p[1].getState().members[1].canPickSong,true);
 assert.equal(p[1].manage("transfer",2),false);
 assert.equal(p[1].manage("grant-cohost",2),false);
 assert.equal(p[1].manage("kick",0),false);
 assert.equal(p[1].manage("kick",3),false);
 // The transport identifies the sender. UI restrictions are not the authority.
 for(const [action,target] of [["transfer",2],["grant-cohost",2],["revoke-cohost",1],["kick",0],["kick",3]]){
   p[0].receive(1,{protocol:"wuffbeat-group-1",op:"manage",action,target,id:roster[target].id});
 }
 assert.equal(p[0].getState().members.length,4);
 assert.equal(p[0].getState().hostSeat,0);
 assert.equal(p[0].getState().members[1].coHost,true);
 assert.equal(p[0].getState().members[2].coHost,false);
 assert.equal(p[0].chooseTrack("test"),true);
 advance(100);
 assert.equal(p[1].editQueue("remove","test"),true);
 advance(100);
 assert.equal(p[0].getState().track,null);
 assert.equal(p[1].changeMode("coop"),true);
 advance(100);
 assert.equal(p[0].getState().mode,"coop");
 p.slice(0,3).forEach(c=>assert.ok(c.setCampaignAccess(["test"])));
 advance(100);
 assert.equal(p[1].chooseTrack("test"),true);
 advance(100);
 assert.equal(p[0].getState().track,null,"the other player has not selected a profile");
 assert.ok(p[3].setCampaignAccess(["test"]));
 advance(100);
 assert.ok(p[1].chooseTrack("test"));
 advance(100);
 assert.equal(p[0].getState().track,"test");
 assert.equal(p[1].startRound(),false);
 p.forEach(c=>assert.ok(c.setReady("normal",true)));
 advance(100);
 assert.equal(p[2].startRound(),false);
 assert.equal(p[1].startRound(),true);
 advance(800);
 assert.ok(starts.length===4&&starts.every(event=>event.mode==="coop"));
 p.forEach(c=>c.close());
});

test("host revoke takes effect on old snapshots and preserves independently granted song access",()=>{
 const {players:p,advance}=seed([0,24,49]);
 assert.ok(p[0].manage("grant",1));
 assert.ok(p[0].manage("grant-cohost",1));
 advance(100);
 assert.ok(p[0].manage("revoke-cohost",1));
 // The co-host still has its previous view; the creator rejects the now-unauthorized command.
 assert.ok(p[1].changeMode("coop"));
 assert.ok(p[0].chooseTrack("test"));
 advance(100);
 assert.equal(p[0].getState().mode,"ffa");
 assert.equal(p[1].getState().members[1].coHost,false);
 assert.equal(p[1].getState().members[1].canPickSong,true);
 assert.equal(p[1].changeMode("coop"),false);
 assert.ok(p[1].editQueue("remove","test"));
 advance(100);
 assert.equal(p[0].getState().track,"test", "song-only access cannot remove another player's song");
 assert.ok(p[0].manage("revoke",1));
 advance(100);
 assert.equal(p[1].getState().members[1].canPickSong,false);
 p.forEach(c=>c.close());
});

test("host transfer clears co-host grants and only the active host can issue new ones",()=>{
 const {players:p,advance}=seed();
 p[0].manage("grant-cohost",1);
 p[0].manage("grant-cohost",3);
 advance(100);
 assert.ok(p[0].manage("transfer",2));
 advance(100);
 assert.ok(p.every(c=>c.getState().hostSeat===2&&!c.getState().members.some(m=>m.coHost)));
 assert.equal(p[0].manage("grant-cohost",1),false);
 assert.equal(p[1].changeMode("coop"),false);
 assert.ok(p[2].manage("grant-cohost",1));
 advance(100);
 assert.equal(p[0].getState().members[1].coHost,true);
 assert.equal(p[0].getState().hostSeat,2);
 p[0].peerState(2,"closed");
 assert.equal(p[0].getState().hostSeat,0);
 assert.equal(p[0].getState().members[1].coHost,false);
 p.forEach(c=>c.close());
});

test("co-host grant does not survive connection close or a replaced roster identity",()=>{
 const {players:p,advance}=seed([0,24,49]);
 p[0].manage("grant-cohost",1);
 advance(100);
 p[0].peerState(1,"closed");
 p[0].peerState(1,"open");
 assert.equal(p[0].getState().members[1].coHost,false);
 assert.ok(p[0].manage("grant-cohost",1));
 assert.ok(p[0].roster([roster[0],{...roster[1],id:"replacement"},roster[2]]));
 p[0].peerState(1,"open");
 p[0].receive(1,{protocol:"wuffbeat-group-1",op:"mode",value:"coop"});
 assert.equal(p[0].getState().mode,"ffa");
 p[0].receive(1,{protocol:"wuffbeat-group-1",op:"manage",action:"grant-cohost",target:2,id:roster[2].id});
 assert.equal(p[0].getState().members[2].coHost,false);
 assert.equal(p[0].getState().members[1].coHost,false);
 p.forEach(c=>c.close());
});

test("full room swaps with consent and spectators receive the round without affecting readiness or results",()=>{
 const {players:p,starts,results,progress,advance}=seed([0,24,49,60,78,-30]);
 assert.deepEqual(p[0].getState().members.map(x=>x.place),[0,1,2,3,4,5]);
 assert.ok(p[5].choosePlace(2));advance(180);
 let [ask]=p[0].getState().swaps;
 assert.ok(ask && ask.from==="player-5" && ask.to==="player-2");
 p[3].answerSwap(ask.id,true);advance(160);
 assert.equal(p[0].getState().members[5].place,5);
 p[2].answerSwap(ask.id,true);advance(180);
 assert.equal(p[0].getState().members[5].place,2);
 assert.equal(p[0].getState().members[2].place,5);
 assert.equal(p[0].getState().swaps.length,0);
 p[0].chooseTrack("test");advance(180);
 assert.equal(p[2].setReady("hard",true),false);
 for(const i of [0,1,3,5])assert.ok(p[i].setReady("hard",true));
 advance(180);assert.ok(p[0].startRound());advance(800);
 assert.equal(starts.length,6);assert.ok(starts.find(s=>s.seat===2).spectating);
 assert.deepEqual(starts.find(s=>s.seat===4).roster.map(x=>x.seat),[0,1,5,3]);
 assert.equal(p[4].reportProgress({score:101,accuracy:99,maxCombo:1,time:.45}),false);
 assert.ok(p[5].reportProgress({score:101,accuracy:99,maxCombo:1,time:.45}));
 advance(200);assert.ok(progress.some(v=>v.seat===2&&v.from===5));assert.ok(progress.some(v=>v.seat===4&&v.from===5));
 advance(5000);
 for(const i of [0,1,3,5])assert.ok(p[i].reportResult({score:90+i,accuracy:90,maxCombo:10}));
 advance(400);assert.equal(results.length,6);assert.ok(results.every(x=>x.rows.length===4));
 p.forEach(c=>c.close());
});

test("host can watch while one player plays without creating a host score",()=>{
 const {players:p,starts,results,advance}=seed([0,49]);
 assert.ok(p[0].choosePlace(4));
 p[0].chooseTrack("test");advance(160);
 p[1].setReady("normal",true);advance(160);
 assert.ok(p[0].startRound());advance(800);
 assert.equal(starts.length,2);
 assert.equal(starts.find(s=>s.seat===0).spectating,true);
 assert.equal(starts[0].roster[0].seat,1);
 advance(4100);
 assert.equal(p[0].reportResult({score:500,accuracy:99,maxCombo:10}),false);
 assert.ok(p[1].reportResult({score:70,accuracy:77,maxCombo:10}));advance(350);
 assert.equal(results.length,2);assert.ok(results.every(x=>x.rows.map(r=>r.seat).join()==="1"));
 p.forEach(c=>c.close());
});

test("host can spectate four dogs, guests can see bots but cannot forge their virtual seats",()=>{
 const {players:p,starts,results,progress,advance}=seed([0,24]);
 assert.ok(p[0].choosePlace(4));
 assert.ok(p[1].choosePlace(5));advance(140);
 assert.equal(p[1].addBot(0),false);
 assert.equal(p[0].addBot(0,"unknown"),false);
 assert.equal(p[0].addBot(4,"easy"),false);
 assert.ok(p[0].addBot(0,"easy"));
 assert.ok(p[0].addBot(1));
 assert.ok(p[0].addBot(2,"hard"));
 assert.ok(p[0].addBot(3,"expert"));
 assert.equal(p[0].addBot(3),false);
 assert.ok(p[0].chooseTrack("test"));advance(120);
 assert.deepEqual(p[1].getState().members.filter(m=>m.bot).map(m=>m.place),[0,1,2,3]);
 assert.ok(p[0].startRound());advance(800);
 assert.equal(starts.length,2);
 assert.ok(starts.every(round=>round.spectating&&round.roster.every(bot=>bot.bot&&bot.seat>=6)));
 assert.deepEqual(starts[0].roster.map(bot=>bot.strength),["easy","normal","hard","expert"]);
 assert.equal(new Set(starts[0].roster.map(bot=>bot.dogId)).size,4);
 assert.equal(p[0].removeBot(0),false);
 const value={score:200,accuracy:90,maxCombo:1,time:0};
 assert.equal(p[1].reportBotProgress(6,value),false);
 assert.equal(p[0].reportBotProgress(0,value),false);
 p[0].peerState(6,"open");p[0].receive(6,{protocol:"wuffbeat-group-1",op:"progress",id:1,progress:value});
 p[0].receive(1,{protocol:"wuffbeat-group-1",op:"progress",id:1,seat:6,progress:value});
 assert.equal(progress.length,0);
 assert.ok(p[0].reportBotProgress(6,value));advance(4000);
 assert.deepEqual(progress.map(row=>row.from),[6,6]);
 assert.equal(p[1].finishBot(6,value),false);
 for(const bot of starts[0].roster)assert.ok(p[0].finishBot(bot.seat,value));
 advance(260);
 assert.equal(results.length,2);
 assert.ok(results.every(entry=>entry.rows.length===4&&entry.rows.every(row=>row.bot&&row.state==="finished")));
 assert.ok(p[0].removeBot(2));
 assert.deepEqual(p[0].getState().members.filter(m=>m.bot).map(m=>m.place),[0,1,3]);
 assert.equal(p[0].getState().members.find(m=>m.place===3).dogId,starts[0].roster[3].dogId);
});

test("one human can practice with a dog; human dog selection takes precedence and campaign excludes bots",()=>{
 const {players:[p],starts,advance}=seed([0]);
 assert.ok(p.chooseTrack("test"));
 assert.ok(p.setReady("hard",true,{direction:"down",dogId:"beauceron"}));
 assert.equal(p.startRound(),false);
 assert.ok(p.addBot(1));
 assert.equal(p.getState().members.find(m=>m.bot).dogId,"staffie");
 assert.ok(p.startRound());advance(5000);
 assert.equal(starts.length,1);
 assert.equal(starts[0].spectating,false);
 const result={score:300,accuracy:85,maxCombo:1};
 assert.ok(p.reportResult(result));
 assert.ok(p.finishBot(6,result));
 assert.ok(p.changeMode("coop"));
 assert.ok(p.getState().members.every(m=>!m.bot));
 assert.equal(p.addBot(1),false);
});


test("a human takes precedence when the lobby fills without breaking the current bot round",()=>{
 const {players:[p],starts,results,advance}=seed([0]);
 assert.ok(p.choosePlace(4));
 for(let i=0;i<4;i++)assert.ok(p.addBot(i));
 assert.ok(p.chooseTrack("test"));
 assert.ok(p.startRound());advance(5000);
 assert.equal(starts[0].roster.length,4);
 const arrivals=Array.from({length:6},(_,seat)=>({seat,id:"player-"+seat,lobbyVR:true,name:"A "+seat}));
 assert.ok(p.roster(arrivals));
 assert.equal(p.getState().members.filter(m=>m.bot).length,0);
 for(const bot of starts[0].roster)assert.ok(p.finishBot(bot.seat,{score:100,accuracy:90,maxCombo:1}));
 assert.ok(results[0].rows.every(row=>row.bot&&row.state==="finished"));
});
test("an early departure preserves the last score for all survivors, unranked; a sent final wins over later disconnect",()=>{
 const {players:p,results,advance}=seed([0,24,49,60]);
 p[0].chooseTrack("test");advance(100);p.forEach(x=>x.setReady("normal",true));advance(100);p[0].startRound();advance(800);
 advance(4100);
 assert.ok(p[2].reportProgress({score:634123,accuracy:91,maxCombo:81,time:13}));
 assert.ok(p[3].reportProgress({score:799000,accuracy:97,maxCombo:114,time:15}));
 advance(200);
 assert.ok(p[3].reportResult({score:845000,accuracy:98,maxCombo:133}));
 advance(200);
 p[0].peerState(2,"closed");p[0].peerState(3,"closed");
 assert.ok(p[0].reportResult({score:532000,accuracy:83,maxCombo:70}));assert.ok(p[1].reportResult({score:751000,accuracy:93,maxCombo:96}));advance(400);
 for(const item of results.filter(x=>x.seat<2)){
  const provisional=item.rows.find(row=>row.seat===2), final=item.rows.find(row=>row.seat===3);
  assert.equal(provisional.result,null);assert.deepEqual(provisional.partial,{score:634123,accuracy:91,maxCombo:81});
  assert.equal(provisional.state,"disconnected");assert.equal(final.result.score,845000);assert.equal(final.partial,undefined);
  const row=roundScoreboard(item.rows).players.find(x=>x.seat===2);assert.equal(row.place,null);assert.deepEqual(row.titles,[]);
 }
 assert.equal(results.filter(x=>x.seat<2).length,2);
 p.forEach(c=>c.close());
});

test("explicit guest leave is announced once as voluntary; link loss stays distinct",()=>{
 const {players:p,results,departures,advance}=seed([0,24,49,60]);
 p[0].chooseTrack("test");advance(100);p.forEach(x=>x.setReady("normal",true));advance(100);p[0].startRound();advance(800);advance(4100);
 assert.ok(p[2].reportProgress({score:634123,accuracy:91,maxCombo:81,time:13}));advance(120);
 assert.ok(p[2].leaveRoom());advance(120);
 p[0].peerState(2,"closed");p[0].peerState(3,"failed");advance(100);
 for(const seat of [0,1])assert.deepEqual(departures.filter(x=>x.seat===seat).map(x=>[x.player,x.reason]),[[2,"left"],[3,"connection"]]);
 assert.ok(p[0].reportResult({score:532000,accuracy:83,maxCombo:70}));assert.ok(p[1].reportResult({score:751000,accuracy:93,maxCombo:96}));advance(400);
 for(const item of results.filter(x=>x.seat<2)){
  assert.equal(item.rows.find(x=>x.seat===2).departureReason,"left");
  assert.equal(item.rows.find(x=>x.seat===2).partial.score,634123);
  assert.equal(item.rows.find(x=>x.seat===3).departureReason,"connection");
 }
 p.forEach(c=>c.close());
});

test("host can adjust an existing bot's skill while ready without replacing its identity; guests are read-only",()=>{
 const {players:p,starts,advance}=seed([0,24]);
 assert.ok(p[0].chooseTrack("test"));
 assert.ok(p[0].addBot(2,"normal","staffie"));advance(120);
 const getBot=i=>p[i].getState().members.find(m=>m.place===2);
 const sameBot=({id,seat,dogId,name,place})=>[id,seat,dogId,name,place];
 const previous=getBot(0);
 assert.equal(p[1].setBotStrength(2,previous.id,"expert"),false);
 assert.equal(p[0].setBotStrength(2,previous.id,"bogus"),false);
 assert.equal(p[0].setBotStrength(2,"stale-id","expert"),false);
 assert.equal(p[0].setBotStrength(1,previous.id,"expert"),false);
 p[0].receive(1,{protocol:"wuffbeat-group-1",op:"bot-skill",place:2,id:previous.id,strength:"easy"});
 assert.equal(getBot(0).strength,"normal");
 assert.ok(p[0].setReady("normal",true));
 assert.ok(p[1].setReady("normal",true));advance(120);
 assert.ok(p[0].setBotStrength(2,previous.id,"expert"));advance(120);
 for(let i=0;i<2;i++){
   assert.deepEqual(sameBot(getBot(i)),sameBot(previous));
   assert.equal(getBot(i).strength,"expert");
   assert.ok(p[i].getState().members.find(m=>m.seat===i).ready);
 }
 assert.ok(p[0].startRound());
 assert.equal(p[0].setBotStrength(2,previous.id,"hard"),false);
 advance(800);
 assert.ok(starts.every(round=>round.roster.find(row=>row.bot).strength==="expert"));
 assert.equal(p[0].setBotStrength(2,previous.id,"easy"),false);
});
const campaignCatalog=()=>[{id:"starter",title:"Starter",tracks:["first","final"],requires:[]},{id:"dogs",title:"Dogs",tracks:["encore"],requires:["starter"]}];
const rivalScores=(_track,_diff,ids)=>ids.map(id=>({id,finished:true,score:870000,accuracy:90,maxCombo:80}));
for(const size of [1,2,3,4])test("Rival Campaign Co-op retries and finale without consuming seats: "+size,()=>{
 const {players:p,starts,results,advance}=seed([0,24,49,100].slice(0,size),{campaignCatalog,rivalScores});
 assert.equal(p[0].changeMode("coop"),true);advance(140);
 assert.equal(p[0].setCampaignCourse("starter","normal"),false);
 for(const player of p)assert.equal(player.setCampaignAccess([]),true);advance(140);
 assert.equal(p[0].setCampaignCourse("dogs","hard"),false);
 assert.equal(p[0].setCampaignCourse("starter","hard"),true);advance(140);
 assert.equal(p.at(-1).getState().campaign.difficulty,"hard");
 assert.deepEqual(p[0].getState().campaign.trackIds,["first","final"]);
 const play=(scores)=>{
   p.forEach(c=>assert.ok(c.setReady("hard",true)));
   advance(140);assert.equal(p[0].startRound(),true);advance(5200);
   p.forEach((c,i)=>assert.ok(c.reportResult({score:scores[i]??910000,accuracy:85,maxCombo:50})));advance(300);
 };
 play(Array(size).fill(850000));
 assert.equal(results.length,size);
 assert.ok(results.every(x=>x.campaignResult.won===false&&x.campaignResult.nextTrack==="first"));
 assert.equal(p.at(-1).getState().track,"first");
 play([990000,780000]);
 assert.equal(p.at(-1).getState().track,"final");
 assert.equal(p.at(-1).getState().campaign.stage.rivals.length,size+1);
 play([]);
 assert.equal(starts.at(-1).roster.length,size);
 assert.equal(starts.at(-1).rivalRound.stage.rivals.length,size+1);
 assert.ok(results.slice(-size).every(x=>x.campaignResult.done===true&&x.campaignResult.won===true));
 assert.equal(p.at(-1).getState().campaign.collections.find(x=>x.id==="dogs").locked,false);
 p.forEach(c=>c.close());
});
test("an interrupted coop team cannot advance after a player drops",()=>{
 const {players:p,results,advance}=seed([0,24,49],{campaignCatalog,rivalScores});
 p[0].changeMode("coop");advance(140);p.forEach(c=>c.setCampaignAccess([]));advance(140);
 assert.equal(p[0].setCampaignCourse("starter","normal"),true);advance(140);
 p.forEach(c=>c.setReady("normal",true));advance(140);p[0].startRound();advance(5200);
 p[0].peerState(2,"closed");
 assert.ok(p[0].reportResult({score:999000,accuracy:99,maxCombo:90}));
 assert.ok(p[1].reportResult({score:999000,accuracy:99,maxCombo:90}));
 advance(250);
 assert.equal(p[1].getState().campaign.teamChanged,true);
 assert.equal(results[0].campaignResult.complete,false);
 assert.equal(results[0].campaignResult.nextTrack,"first");
 assert.equal(p[0].startRound(),false);
 p.forEach(c=>c.close());
});
test("the Cat Boss is hidden until either Empire collection is finished",()=>{
 const rivalRoutes=()=>[
  {id:"starter",title:"Starter",tracks:["first"],routes:[]},
  {id:"dog-campaign",title:"Dogs",tracks:["test"],routes:[["starter"]]},
  {id:"empire-gaming-i",title:"Empire I",tracks:["final"],routes:[["dog-campaign"]]},
  {id:"empire-gaming-ii",title:"Empire II",tracks:["final"],routes:[["dog-campaign"]]},
  {id:"boss-finale",title:"Boss Finale",tracks:["encore"],routes:[["empire-gaming-i"],["empire-gaming-ii"]]}
 ];
 const {players:p,starts,advance}=seed([0,24],{campaignCatalog:rivalRoutes,rivalScores});
 p[0].changeMode("coop");advance(140);p.forEach(c=>c.setCampaignAccess([]));advance(140);
 assert.deepEqual(p[1].getState().campaign.collections.map(c=>c.id),["starter"]);
 assert.equal(p[0].setCampaignCourse("boss-finale","easy"),false);
 function win(id){
  assert.ok(p[0].setCampaignCourse(id,"normal"));advance(140);
  p.forEach(c=>c.setReady("normal",true));advance(140);
  assert.ok(p[0].startRound());advance(5200);
  p.forEach(c=>c.reportResult({score:990000,accuracy:95,maxCombo:60}));advance(350);
 }
 win("starter");
 assert.deepEqual(p[1].getState().campaign.collections.map(c=>c.id),["starter","dog-campaign"]);
 win("dog-campaign");
 assert.deepEqual(p[1].getState().campaign.collections.map(c=>c.id),["starter","dog-campaign","empire-gaming-i","empire-gaming-ii"]);
 win("empire-gaming-ii");
 assert.deepEqual(p[1].getState().campaign.collections.map(c=>c.id),["starter","dog-campaign","empire-gaming-i","empire-gaming-ii","boss-finale"]);
 assert.ok(p[0].setCampaignCourse("boss-finale","hard"));advance(140);
 assert.equal(p[1].getState().campaign.difficulty,"expert");
 assert.equal(p[1].getState().campaign.modifier,"standard");
 assert.ok(p[0].setCampaignCourse("boss-finale","expert"));advance(140);
 assert.equal(p[1].getState().campaign.modifier,"boss-timing");
 p.forEach(c=>c.setReady("expert",true));advance(140);
 assert.ok(p[0].startRound());advance(5200);
 const before=starts.length;
 assert.equal(p[0].getState().bossIntro?.phase,"intro");
 assert.equal(p[1].getState().bossIntro?.phase,"intro");
 assert.ok(p[0].setBossIntroAction("skip"));
 assert.equal(p[0].setBossIntroAction("ready"),false);
 advance(5200);
 assert.equal(p[1].getState().bossIntro?.phase,"intro");
 assert.deepEqual(p[1].getState().bossIntro?.skipped,[0]);
 assert.equal(starts.length,before);
 assert.ok(p[1].setBossIntroAction("skip"));advance(120);
 assert.equal(p[0].getState().bossIntro?.phase,"ready");
 assert.equal(p[1].getState().bossIntro?.phase,"ready");
 assert.ok(p[1].setBossIntroAction("ready"));advance(5200);
 assert.equal(starts.length,before);
 assert.ok(p[0].setBossIntroAction("ready"));advance(5200);
 assert.equal(starts.length,before+2);
 assert.equal(p[0].getState().bossIntro,null);
 assert.deepEqual(starts.at(-1).rivalRound.stage.rivals,["cat-boss"]);
 p.forEach(c=>c.close());
});

test("procedural finale keeps individual skips optional and stops on a required disconnect",()=>{
 const tracks=["first","final","test","encore","cat-boss-finale"];
 const trackInfo=Object.fromEntries(tracks.map((id,i)=>[id,{chapter:"set-"+i,levels:
   Object.fromEntries(Object.keys(charts).map(d=>[d,{density:1+i,peak:2+i,bpm:120+i}]))}]));
 const catalog=()=>[{id:"route-3", title:"3 Tracks", tracks,routes:[],procedural:true,trackInfo}];
 const {players:p,starts,advance}=seed([0,31],{campaignCatalog:catalog,rivalScores});
 p[0].changeMode("coop");advance(140);p.forEach((c,i)=>c.setCampaignAccess([],dogRoster[i].id));advance(140);
 assert.ok(p[0].setCampaignCourse("route-3","easy"));advance(140);
 for(let i=0;i<3;i++){
   const state=p[1].getState().campaign;
   assert.equal(state.difficulty,"easy");assert.equal(state.baseDifficulty,"easy");assert.equal(state.stage.rivals.length,2);
   p.forEach(c=>c.setReady("easy",true));advance(140);assert.ok(p[0].startRound());advance(5200);
   p.forEach(c=>c.reportResult({score:999000,accuracy:99,maxCombo:99}));advance(140);
 }
 const state=p[1].getState().campaign;
 assert.deepEqual([state.stage.track,state.stage.rivals,state.difficulty,state.baseDifficulty,state.modifier],["cat-boss-finale",["cat-boss"],"normal","easy","standard"]);
 assert.deepEqual(state.stage.allies,dogRoster.slice(2).map(dog=>dog.id));
 p.forEach(c=>c.setReady("easy",true));advance(140);
 const before=starts.length;
 assert.ok(p[0].startRound());advance(140);
 p[0].setBossIntroAction("skip");p[0].setBossIntroAction("ended");advance(140);
 assert.equal(p[1].getState().bossIntro.phase,"intro");
 p[1].setBossIntroAction("ended");advance(140);
 assert.equal(p[1].getState().bossIntro.phase,"ready");
 p[0].setBossIntroAction("ready");advance(140);
 p[0].peerState(1,"closed");advance(1200);
 assert.equal(p[0].getState().bossIntro,null); assert.equal(starts.length,before);
 p.forEach(c=>c.close());
});

test("Campaign Co-op pairs rival difficulties to personal picks before and after the round",()=>{
 const simulatedScores=[];
 const {players:p,starts,results,advance}=seed([0,24,49],{campaignCatalog,
   rivalScores:(track,difficulty,ids,round,modifier)=>{
     simulatedScores.push({track,difficulty,ids,round,modifier});
     return ids.map(id=>({id,finished:true,score:870000,accuracy:90,maxCombo:80}));
   }});
 const levels=["hard","easy","expert"];
 assert.ok(p[0].changeMode("coop"));advance(140);
 p.forEach((c,i)=>assert.ok(c.setReady(levels[i],false)));advance(140);
 assert.deepEqual(p[2].getState().members.map(row=>row.difficulty),levels);
 assert.equal(p[0].setReady("hard",true),false);
 p.forEach((c,i)=>assert.ok(c.setCampaignAccess([],dogRoster[i].id)));advance(140);
 assert.ok(p[0].setCampaignCourse("starter"));advance(140);
 const initial=p[1].getState().campaign.stage;
 assert.deepEqual(initial.rivalDifficulties,levels);
 assert.deepEqual(p[1].getState().members.map(row=>row.difficulty),levels);
 p.forEach((c,i)=>assert.ok(c.setReady(levels[i],true)));advance(140);
 assert.ok(p[0].startRound());advance(5200);
 assert.equal(starts.length,3);
 for(const start of starts){
   assert.deepEqual(start.roster.map(row=>[row.baseDifficulty,row.difficulty,row.modifier]),levels.map(level=>[level,level,"standard"]));
   assert.deepEqual(start.rivalRound.stage.rivalDifficulties,levels);
 }
 assert.deepEqual(simulatedScores.map(({difficulty,ids})=>[difficulty,ids[0]]),levels.map((level,i)=>[level,initial.rivals[i]]));
 for(const c of p)assert.ok(c.reportResult({score:890000,accuracy:90,maxCombo:80}));
 advance(250);
 assert.ok(results.every(r=>r.campaignResult.won&&r.campaignResult.score===890000&&r.campaignResult.target===870000));
 assert.equal(p[2].getState().track,"final");
 assert.deepEqual(p[2].getState().members.map(row=>row.difficulty),levels);
 assert.ok(p[2].getState().members.every(row=>!row.ready));
 assert.deepEqual(p[2].getState().campaign.stage.rivalDifficulties,[...levels,"expert"]);
 p.forEach(c=>c.close());
});

test("Campaign Co-op boss applies each player's chart increase and timing separately",()=>{
 const catalog=()=>[{id:"boss-finale",title:"Boss",tracks:["cat-boss-finale"],routes:[]}];
 const {players:p,starts,advance}=seed([0,31,45],{campaignCatalog:catalog,rivalScores});
 assert.ok(p[0].changeMode("coop"));advance(140);
 p.forEach((c,i)=>assert.ok(c.setCampaignAccess([],dogRoster[i].id)));advance(140);
 assert.ok(p[0].setCampaignCourse("boss-finale","hard"));advance(140);
 const levels=["easy","hard","expert"];
 p.forEach((c,i)=>assert.ok(c.setReady(levels[i],true)));advance(140);
 assert.ok(p[0].startRound());advance(140);
 p.forEach(c=>assert.ok(c.setBossIntroAction("skip")));advance(140);
 p.forEach(c=>assert.ok(c.setBossIntroAction("ready")));advance(5200);
 assert.equal(starts.length,3);
 for(const start of starts){
   assert.deepEqual(start.roster.map(row=>[row.baseDifficulty,row.difficulty,row.modifier]),[
     ["easy","normal","standard"],["hard","expert","standard"],["expert","expert","boss-timing"]
   ]);
   assert.deepEqual(start.rivalRound.stage.rivals,["cat-boss"]);
   assert.deepEqual(start.rivalRound.stage.rivalDifficulties,["expert"]);
   assert.deepEqual(start.rivalRound.stage.allyDifficulties,Array(5).fill("expert"));
 }
 p.forEach(c=>c.close());
});

test("WuffHero host selects one fret count, readiness resets and raw guitar scores survive the wire",()=>{
 const {players:p,starts,results,advance}=seed([0,24],{guitarMultiplayer:true});
 p[0].chooseTrack("test");advance(100);p.forEach(x=>x.setReady("normal",true));advance(100);
 assert.equal(p[1].changeGameMode("wuffhero",5),false);
 assert.equal(p[0].changeGameMode("wuffhero",6),false);
 assert.ok(p[0].changeGameMode("wuffhero",5));advance(100);
 assert.ok(p.every(x=>x.getState().frets===5&&x.getState().members.every(m=>!m.ready)));
 p.forEach(x=>x.setReady("normal",true));advance(100);
 assert.ok(p[0].startRound());advance(800);
 assert.ok(starts.length===2&&starts.every(s=>s.gameMode==="wuffhero"&&s.frets===5));
 advance(4000);
 assert.ok(p[0].reportResult({score:1200000,accuracy:99,maxCombo:100}));
 assert.ok(p[1].reportResult({score:1100000,accuracy:98,maxCombo:90}));
 advance(250);
 assert.ok(results.length===2&&results.every(r=>r.rows[0].result.score===1200000));
 assert.equal(roundScoreboard(results[0].rows,{guitar:true}).players[0].place,1);
 p.forEach(c=>c.close());
});

test("WuffHero refuses to start while a connected peer lacks guitar multiplayer support",()=>{
 const timers=globalThis, roster=[{seat:0,id:"a",name:"Host"},{seat:1,id:"b",name:"Guest"}];
 const host=createGroupMatch({seat:0,guitarMultiplayer:true,timers,getTrack:()=>({charts}),send:()=>true});
 host.roster(roster);
 host.peerState(1,"open");
 host.changeGameMode("wuffhero",4);
 assert.equal(host.getState().guitarReady,false);
 assert.equal(host.startRound(),false);
 host.receive(1,{protocol:"wuffbeat-group-1",op:"hello",guitarMultiplayer:true});
 assert.equal(host.getState().guitarReady,true);
 host.close();
 });
test("room host switches into and out of VR without replacing room members or the WuffMania playlist",()=>{
 const {players:p,advance}=seed([0,24]);
 const host=p[0], guest=p[1];
 host.chooseTrack("test");advance(100);
 assert.equal(guest.changeGameMode("kibble-run"),false);
 assert.equal(host.changeGameMode("kibble-run"),true);advance(100);
 assert.equal(guest.getState().gameMode,"kibble-run");
 assert.equal(guest.choosePlace(4),true);advance(100);
 assert.equal(host.getState().members.find(row=>row.seat===1).place,1);
 assert.equal(host.addBot(2),false);
 assert.equal(host.startRound(),false);
 guest.setVRPresence(true);advance(100);
 assert.equal(host.changeGameMode("wuffmania"),false);
 guest.setVRPresence(false);advance(100);
 assert.equal(host.changeGameMode("wuffmania"),true);advance(100);
 assert.equal(guest.getState().gameMode,"wuffmania");
 assert.deepEqual(guest.getState().members.map(row=>row.id),["player-0","player-1"]);
 assert.equal(guest.getState().queue[0].id,"test");
 p.forEach(c=>c.close());
});
test("transferred host can switch room modes while the connection owner cannot",()=>{
 const {players:p,advance}=seed([0,24]);
 assert.equal(p[0].manage("transfer",1),true);advance(100);
 assert.equal(p[0].changeGameMode("kibble-run"),false);
 assert.equal(p[1].changeGameMode("kibble-run"),true);advance(100);
 assert.ok(p.every(room=>room.getState().gameMode==="kibble-run"&&room.getState().hostSeat===1));
 assert.equal(p[1].changeGameMode("wuffmania"),true);advance(100);
 assert.ok(p.every(room=>room.getState().gameMode==="wuffmania"));
 p.forEach(c=>c.close());
});

test("late Mania guests spectate the host at song time without joining the scoring roster",()=>{
 const {players:p,starts,results,advance,progress}=seed([0,24]);
 p[0].chooseTrack("test");advance(100);p.forEach(c=>c.setReady("hard",true));advance(100);
 p[0].startRound();advance(5000);
 const late={seat:2,id:"late",name:"Spectator"};
 const roster3=[...roster.slice(0,2),late];
 const watcher=createGroupMatch({seat:2,clock:()=>50000,getTrack:id=>id==="test"?{charts,duration:20}:null,
  send(to,data){p[to]?.receive(2,data);return true;},
  onStart:event=>starts.push(event)});
 // Mirror outbound coordinator traffic through the fixture's player array.
 p[2]=watcher;
 watcher.roster(roster3);watcher.peerState(0,"open");
 p[0].roster(roster3);p[0].peerState(2,"open");advance(150);
 const viewed=starts.find(event=>event.seat===2);
 assert.ok(viewed?.lateSpectating);
 assert.equal(viewed.watchSeat,0);
 assert.ok(viewed.deadline<50000);
 assert.deepEqual(viewed.roster.map(row=>row.seat),[0,1]);
 assert.equal(watcher.getState().members.find(row=>row.seat===2).place,4);
 assert.equal(watcher.reportResult({score:100,accuracy:100,maxCombo:1}),false);
 assert.ok(p[0].reportResult({score:50,accuracy:10,maxCombo:1}));
 let localChart=false;
 const last={seat:3,id:"last",name:"Last spectator"};
 const all=[...roster3,last];
 p[3]=createGroupMatch({seat:3,clock:()=>60000,getTrack:()=>localChart?{charts,duration:20}:null,
  send(to,data){p[to]?.receive(3,data);return true;},onStart:event=>starts.push(event)});
 p[3].roster(all);p[3].peerState(0,"open");
 p[0].roster(all);p[0].peerState(3,"open");advance(150);
 assert.equal(starts.find(event=>event.seat===3),undefined);
 assert.equal(p[0].canAdmitInProgress(),false);
 localChart=true;
 assert.equal(p[3].requestLateWatch(),true);
 advance(150);
 assert.equal(starts.find(event=>event.seat===3)?.watchSeat,1);
 p[0].peerState(3,"closed");
 p[0].roster(roster3);advance(100);
 assert.equal(p[0].canAdmitInProgress(),true);
 assert.equal(p[0].getState().phase,"playing");
 assert.ok(p[1].reportResult({score:10,accuracy:5,maxCombo:0}));
 advance(250);
 assert.ok(results[0].rows.every(row=>row.seat!==2));
 p.forEach(c=>c.close());
});
