import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {createCampaignDevRun,isCampaignDevGroup,launchCampaignDevGameplay,matchCampaignDevShortcut} from "./campaign-dev-sandbox.mjs";
const dogs=["beauceron","staffie","aussie","swiss","beagle","collie","husky","malinois","corgi"].map(id=>({id,name:id}));
const levels=["easy","normal","hard","expert"];
const ids=["one","two","three","four","five","six","seven","cat-boss-finale"];
const info=Object.fromEntries(ids.map((id,i)=>[id,{chapter:"set-"+i,levels:Object.fromEntries(levels.map(level=>[level,{density:i+.3,peak:i+2,bpm:120+i}]))}]));
const setup={course:{id:"route-3",tracks:ids,trackInfo:info},difficulty:"normal",dogs,companion:"beauceron",mode:"coop",botCount:3,seed:"scratch"};
test("scratch co-op fills unique teammate slots and won drafts progress to the boss",()=>{
  const run=createCampaignDevRun(setup);
  const a=run.state().stage;
  assert.equal(a.teammates.length,3);
  assert.equal(a.rivals.length,4);
  assert.equal(new Set([a.own,...a.teammates,...a.rivals].map(dog=>dog.id)).size,8);
  assert.equal(run.finish({won:false}),true);
  assert.equal(run.state().stage.index,0);
  let priorNeutral;
  for(let i=0;i<4;i++){
    assert.equal(run.state().stage.index,i);
    if(i===3){assert.equal(run.state().stage.boss,true);assert.equal(run.state().stage.difficulty,"hard");}
    assert.equal(run.finish({won:true,simulated:true}),true);
    if(i===3)break;
    if(run.state().phase==="rival")assert.ok(run.choose(run.state().choices[0].id));
    const {choices}=run.state();
    const kinds=choices.map(card=>card.kind);
    assert.ok(kinds.includes("upgrade")&&kinds.includes("risk"));
    if(priorNeutral===false)assert.ok(kinds.includes("neutral"));
    priorNeutral=kinds.includes("neutral");
    assert.ok(run.choose(choices[0].id));
  }
  assert.equal(run.state().phase,"complete");
  assert.equal(run.finish({won:true,simulated:true}),false);
  assert.equal(createCampaignDevRun(setup).state().stage.index,0);
});
test("private key matching is digest-only, ignores edited text and disposes cleanly",async()=>{
  const phrase="privatealt";
  const digest=Buffer.from(await webcrypto.subtle.digest("SHA-256",new TextEncoder().encode(phrase))).toString("hex");
  let got=0,time=0,enabled=true;
  const handlers={};
  const document={addEventListener(key,fn){handlers[key]=fn;},removeEventListener(key){delete handlers[key];}};
  const dispose=matchCampaignDevShortcut({crypto:webcrypto,performance:{now:()=>time+=30}},document,()=>got++,{digest,length:phrase.length,canMatch:()=>enabled});
  const type=async (value,target)=>{for(const key of value)await handlers.keydown?.({key,target});};
  const paste=(value,target)=>handlers.paste?.({clipboardData:{getData:()=>value},target});
  await type(phrase,{closest:()=>({})});assert.equal(got,0);
  await paste(phrase,{closest:()=>({})});assert.equal(got,0);
  await type("x"+phrase.slice(0,-1));assert.equal(got,0);
  await paste(phrase+" ");assert.equal(got,0);
  enabled=false;await paste(phrase);assert.equal(got,0);
  enabled=true;await type(phrase);assert.equal(got,1);
  await paste(phrase);assert.equal(got,2);
  dispose();await type(phrase);await paste(phrase);assert.equal(got,2);
});
test("a real-game object cannot enter or be exited by the sandbox driver",async()=>{
  const production={group:{campaignDevSandbox:true}};
  assert.equal(isCampaignDevGroup(production.group),false);
  let called=false;
  assert.equal(await launchCampaignDevGameplay({getGame:()=>production,start(){called=true;},exit(){called=true;}}),null);
  assert.equal(called,false);
});
