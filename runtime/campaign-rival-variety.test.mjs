import test from "node:test";
import assert from "node:assert/strict";
import {campaignRivalCandidates,campaignRivalTeam} from "./campaign-rival-variety.mjs";

const roster=["bloom","siouda","brahtan","billie","biscuit","torro","gamine","cat"];
const avoidDogs=["brahtan","cat"];

test("full solo routes use every eligible dog without an immediate rematch",()=>{
  for(let turn=0;turn<100;turn++){
    const history=[];
    for(let i=0;i<24;i++){
      const config={roster,avoidDogs,history,seed:turn+":"+i};
      const rivals=campaignRivalTeam({...config,count:i===23?2:1});
      assert.deepEqual(campaignRivalTeam({...config,count:i===23?2:1}),rivals);
      assert.equal(rivals.length,i===23?2:1);
      assert.ok(rivals.every(dog=>!avoidDogs.includes(dog)&&!history.at(-1)?.includes(dog)));
      history.push(rivals);
    }
    assert.equal(new Set(history.slice(0,6).flat()).size,6);
    assert.equal(new Set(history.at(-1)).size,2);
  }
});

test("last regular track uses an unseen second rival wherever possible",()=>{
  const config={roster,avoidDogs,history:[["bloom"],["billie"]],seed:"final"};
  const eligible=campaignRivalCandidates(config);
  assert.deepEqual(eligible,["siouda","biscuit","torro","gamine"]);
  const team=campaignRivalTeam({...config,count:2,lead:"siouda"});
  assert.equal(team[0],"siouda");
  assert.ok(team.every(dog=>eligible.includes(dog)));
  assert.equal(new Set(team).size,2);
});

test("last unseen dog stays the only draft candidate; overflow takes a rested dog",()=>{
  const history=[["bloom"],["siouda"],["billie"],["biscuit"],["torro"]];
  const config={roster,avoidDogs,history,seed:"final"};
  assert.deepEqual(campaignRivalCandidates(config),["gamine"]);
  const team=campaignRivalTeam({...config,count:2,lead:"gamine"});
  assert.deepEqual(team,["gamine","bloom"]);
  assert.ok(!campaignRivalCandidates({...config,history:[...history,team]}).some(id=>team.includes(id)));
});

test("co-op fills its original team size, avoids participants, and only repeats when necessary",()=>{
  const config={roster,avoidDogs:["cat","brahtan","torro"],history:[["siouda","bloom","billie","biscuit"]],seed:"four"};
  const team=campaignRivalTeam({...config,count:4});
  assert.equal(team[0],"gamine");
  assert.equal(new Set(team).size,4);
  assert.ok(team.every(dog=>!config.avoidDogs.includes(dog)));
  assert.deepEqual(campaignRivalCandidates({...config,history:[roster]}).sort(),["billie","biscuit","bloom","gamine","siouda"]);
});

test("one-dog fallback tolerates a rematch without duplicating a rival within the same team",()=>{
  const config={roster:["bloom","bloom","cat"],avoidDogs:["cat"],history:[["bloom"]]};
  assert.deepEqual(campaignRivalCandidates(config),["bloom"]);
  assert.deepEqual(campaignRivalTeam({...config,count:2}),["bloom"]);
  assert.deepEqual(campaignRivalTeam({...config,avoidDogs:["bloom","cat"],count:2}),[]);
});
