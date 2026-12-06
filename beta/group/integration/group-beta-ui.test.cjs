const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const fs=require("node:fs/promises"),assert=require("node:assert/strict");
(async()=>{
const base=process.argv[2]||"http://127.0.0.1:8789";
const runtime=(await fs.readFile(process.env.WUFFBEAT_RUNTIME||require("node:path").resolve(__dirname, "../../../runtime/game-exp6-81.js"),"utf8"))
 .replace('  const listGroupTracks = () => tracks.filter(track=>track.official && canPickRoomTrack(track));',`
 const chart={bpm:120, notes:[{t:.8,lane:0},{t:1.55,lane:2}]};
 const testFixture={id:"test-chart",title:"Group Test Chart",official:true,charts:Object.fromEntries(["easy","normal","hard","expert"].map(d=>[d,chart]))};
 const listGroupTracks=()=>[testFixture];
 await audioContext();
 testFixture.buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*2.7),ctx.sampleRate);
 window.groupTestHit=()=>{hit(0,"KeyD");release(0,"KeyD");};
 window.groupTestClock=()=>game?.clock?.now();
 window.groupTestScope=()=>game?.group?.roster.length;
 `);
const simulator=`
export function createGroupTransport(options){
 let seat; const state={};
 window.testSim={
   roster(next){Object.assign(state,next);options.onRoster(next);},
   peer(from,status){options.onPeerState(from,status);},
   receive(from,packet){options.onData(from,packet);}
 };
 return {
  async create(name){const r=await setupSim(name,"create");seat=r.seat;return r;},
  async join(code,name){const r=await setupSim(name,"join");seat=r.seat;return r;},
  getOpenSeats:()=>seat===0?state.peers?.slice(1).map(p=>p.seat)||[]:[0],
  send(to,data){void sendSim(to,data);return true;},close(){return Promise.resolve();}
 };
}
`;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:["--no-sandbox","--autoplay-policy=no-user-gesture-required"]});
const members=[],pages=[],errors=[],log=[];
try{
 for(let i=0;i<4;i++){
  const p=await browser.newPage({viewport:i===3?{width:390,height:844}:{width:1440,height:900},isMobile:i===3,hasTouch:i===3});
  pages.push(p);p.on("pageerror",e=>errors.push(String(e)));
  p.on("console",m=>{if(m.type()==="error")log.push(m.text());});
  await p.exposeFunction("setupSim",async name=>{
   const player={seat:i,id:"client-"+i,name};members.push(player);
   for(const member of members)await pages[member.seat].evaluate(view=>testSim.roster(view),{code:"GROUP123",seat:member.seat,revision:members.length,peers:members});
   if(i){await p.evaluate(()=>testSim.peer(0,"open"));await pages[0].evaluate(n=>testSim.peer(n,"open"),i);}
   return {seat:i,code:"GROUP123"};
  });
  await p.exposeFunction("sendSim",async(to,data)=>{if(pages[to])await pages[to].evaluate(([from,msg])=>testSim.receive(from,msg),[i,data]);});
  await p.route("**/beta/group/transport/group-transport.mjs",r=>r.fulfill({body:simulator,contentType:"text/javascript"}));
  await p.route("**/runtime/game-exp6-81.js?*",r=>r.fulfill({body:runtime,contentType:"text/javascript"}));
  await p.goto(base+"/?preview=multiplayer&group-beta=1");
  await p.locator('#nav [data-tab=multiplayer]').click();
  await p.locator("#openGroupBeta").click();
  await p.locator("#groupBetaName").fill("Test "+i);
  if(!i)await p.locator("#groupBetaCreate").click();
  else{
   await p.locator("#groupBetaCode").fill("GROUP123");
   await p.locator("#groupBetaJoinButton").click();
  }
  await p.locator("#groupBetaInvite").waitFor();
 }
 const host=pages[0];
 await host.locator("#groupBetaTrack").selectOption("test-chart");
 for(const [i,p] of pages.entries()){
  await p.locator("#groupBetaDifficulty").selectOption(["easy","normal","hard","expert"][i]);
  assert.ok(await p.locator("#groupBetaShowDogs").isChecked());
  if(i===1)await p.locator("#groupBetaShowDogs").uncheck();
  await p.locator("#groupBetaReady").click();
  await p.waitForFunction(()=>document.querySelector("#groupBetaReady").textContent==="Cancel ready");
 }
 await host.locator("#groupBetaStart").click();
 for(const p of pages){
  try{await p.waitForFunction(()=>groupTestScope()===4,null,{timeout:10000});}
  catch(e){console.error({log,errors,state:await p.locator("#groupBetaStatus").textContent()});throw e;}
  assert.equal(await p.locator("#game .wb-group-rail").count(),4);
  assert.equal(await p.locator("#game .wb-group-dog:visible").count(),p===pages[1]?0:4);
 }
 await pages[3].locator("#game").screenshot({path:require("node:path").join(require("node:os").tmpdir(),"wuff-four-group-game-mobile.png")});
 await host.waitForFunction(()=>groupTestClock()>=.8,null,{timeout:10000});
 await host.evaluate(()=>groupTestHit());
 for(const p of pages){
  await p.getByRole("heading",{name:"Group results"}).waitFor();
  assert.equal(await p.locator("#groupResultsRows li").count(),4);
  assert.match(await p.locator("#groupResultsRows li").first().innerText(),/Test 0/);
  await p.getByRole("button",{name:"Back to group lobby"}).click();
  await p.locator("#groupBetaRoom").waitFor();
  assert.equal(await p.locator("#game .wb-group-rail").count(),0);
 }
 assert.deepEqual(errors,[]);
 console.log("PASS Four Chromium contexts: group lobby, per-player difficulty and readiness, synchronized live playfields/dogs, result ranking and cleanup (simulated data channels).");
}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
