import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accuracyMasteryRank,createVrMasteryGate,wuffRunMasteryCompanion} from './freeplay-mastery-result.mjs';
import {awardCompanionMastery,awardFreePlayMastery,readCompanionMastery,companionMasteryStatus} from './companion-mastery.mjs';

test('guitar overstrums count against the rank and invalid hit counts cannot award mastery',()=>{
  assert.equal(accuracyMasteryRank(92,100),'A');
  assert.equal(accuracyMasteryRank(92,100,1),null);
  assert.equal(accuracyMasteryRank(100,100),'SSS');
  assert.equal(accuracyMasteryRank(100,100,1),'S');
  assert.equal(accuracyMasteryRank(101,100),null);
});
test('VR credits the starting profile and the actual companion, only once per completed run',()=>{
  const results=[];
  let profile={id:'first',createdAt:'first-date'};
  const gate=createVrMasteryGate(()=>profile,result=>(results.push(result),'awarded'));
  gate.start({token:'test-run-1',trackId:'dog-force',dog:'billie'});
  profile={id:'second',createdAt:'second-date'};
  assert.equal(gate.finish({token:'fake-run-1',hits:100,notes:100}),'');
  assert.equal(gate.finish({token:'test-run-1',hits:100,notes:100}),'awarded');
  assert.equal(gate.finish({token:'test-run-1',hits:100,notes:100}),'');
  assert.equal(results.length,1);
  assert.equal(results[0].profile.id,'first');
  assert.equal(results[0].companionId,'staffie');
  assert.equal(results[0].rank,'SSS');
  gate.start({token:'test-run-2',trackId:'dog-force',dog:'brahtan'});
  gate.clear();
  assert.equal(gate.finish({token:'test-run-2',hits:100,notes:100}),'');
});
test('new modes share one rank per track and first boss wins give a separate bonus per dog',()=>{
  const standard={trackId:'dog-force',companionId:'beauceron',rank:'A',eligible:true};
  const first=awardFreePlayMastery(null,standard);
  const same=awardFreePlayMastery(first.state,standard);
  assert.equal(first.earned,.5);
  assert.equal(same.earned,0);
  const boss={trackId:'cat-boss-finale',companionId:'beauceron',mode:'campaign',human:true,goals:[],difficulty:'easy'};
  assert.equal(awardCompanionMastery(first.state,boss).earned,0);
  assert.equal(awardCompanionMastery(first.state,{...boss,trackId:'dog-force',bossWon:true}).earned,0);
  const win=awardCompanionMastery(first.state,{...boss,bossWon:true});
  assert.equal(win.earned,1);
  assert.equal(companionMasteryStatus(readCompanionMastery(JSON.parse(JSON.stringify(win.state)),{strict:true}),'beauceron').points,1.5);
  assert.equal(awardCompanionMastery(win.state,{...boss,mode:'coop',bossWon:true}).earned,0);
  assert.equal(awardCompanionMastery(win.state,{...boss,mode:'coop',companionId:'staffie',bossWon:true}).earned,1);
});

test("completed WuffRun courses credit the actual dog, not failed, early or mixed-companion laps",()=>{
  const summary={failed:false,endAt:40}, replay={failed:false,chart:{duration:40},companion:"billie"};
  assert.equal(wuffRunMasteryCompanion(summary,replay),"staffie");
  assert.equal(wuffRunMasteryCompanion(summary,{...replay,appearance:[{companion:"billie",theme:"other"}]}),"staffie");
  assert.equal(wuffRunMasteryCompanion({...summary,failed:true},replay),null);
  assert.equal(wuffRunMasteryCompanion({...summary,endAt:39},replay),null);
  assert.equal(wuffRunMasteryCompanion(summary,{...replay,appearance:[{companion:"bloom"}]}),null);
  assert.equal(wuffRunMasteryCompanion(summary,{...replay,companion:"unknown"}),null);
});
