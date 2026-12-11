import {test} from "node:test";
import assert from "node:assert/strict";
import {RunSession} from "./session.mjs";
import {assertReplay,makeReplay,ReplayCursor} from "./replay.mjs";

const chart={version:4,difficulty:"normal",duration:8,route:[{t:0,dir:1,level:0}],obstacles:[
  {t:1,action:"jump",hold:.82},{t:2.55,action:"slide",hold:.90},{t:4,action:"paw",variant:"crate"},
  {t:5,action:"jump",variant:"gate"}
]};
const events=[
  {t:1.04,action:"jump",down:true},{t:1.83,action:"jump",down:false},
  {t:2.55,action:"slide",down:true},{t:2.96,action:"slide",down:false},
  {t:4.08,action:"paw",down:true},{t:4.08,action:"paw",down:false}
];
const saved=()=>makeReplay({chart,events,companion:"brahtan",theme:"night-yard",endedAt:8,failed:false});

test("replay reconstructs full and dropped holds, tap timing, and misses across frame rates",()=>{
  const result={accuracy:41.25,score:412500,maxCombo:1,total:4,perfect:1,good:1,miss:2};
  for(const frame of [1/120,1/30,.17,4.2]){
    const replay=structuredClone(saved()),cursor=new ReplayCursor(replay),session=new RunSession(replay.chart);
    const drawn=[];
    for(let i=0;i<8;i+=frame)cursor.advance(i,session,e=>drawn.push(e));
    cursor.advance(9,session,e=>drawn.push(e));
    assert.deepEqual(session.result(),result);
    assert.deepEqual(drawn,events);
  }
});
test("rejects foreign mode or version, nonmonotone/repeated events, out-of-course terminal time",()=>{
  const replay=saved();
  assert.throws(()=>assertReplay({...replay,version:2}));
  assert.throws(()=>assertReplay({...replay,difficulty:"hard"}));
  assert.throws(()=>assertReplay({...replay,events:events.slice().reverse()}));
  assert.throws(()=>assertReplay({...replay,events:[events[0],events[0]]}));
  assert.throws(()=>assertReplay({...replay,events:[{t:9,action:"paw",down:true}]}));
  assert.throws(()=>assertReplay({...replay,endedAt:1}));
});
