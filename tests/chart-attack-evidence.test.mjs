import test from "node:test";
import assert from "node:assert/strict";
import {markSustainRipples,rhythmEvidenceWeight} from "../runtime/chart-attack-evidence.mjs";

const dt=.004,times=Array.from({length:20},(_,i)=>2.2+i*.43);
const fake=(allWeak=false)=>times.map((t,i)=>({t,s:allWeak||i%3?2.45:9,band:1,bands:allWeak||i%3?[.1,2.1,.2,0]:[.6,7,2,0]}));
test("only ambiguous peaks in a passage with clearly stronger attacks are marked",()=>{
  const envelope=new Float32Array(4000).fill(.04);
  times.forEach((t,i)=>{if(i%3===0){const f=Math.round(t/dt);envelope.fill(.15,f,f+12);}});
  const peaks=fake();
  const marked=markSustainRipples(peaks,envelope,envelope,dt);
  assert.deepEqual(marked.map(x=>x.t),times);
  assert(marked.every((p,i)=> i%3===0 ? p===peaks[i] : p.sustainContrast!==undefined));
  const quiet=fake(true);
  assert.deepEqual(markSustainRipples(quiet,envelope,envelope,dt),quiet);
  assert(peaks.every(p=>!Object.hasOwn(p,"sustainContrast")));
});
test("real attacks need no grid alignment, and trusted rhythm can rescue a weak attack",()=>{
  assert.equal(rhythmEvidenceWeight({s:9},"hard",0),1);
  assert.equal(rhythmEvidenceWeight({sustainContrast:1.45,s:1.9},"hard",.2),0);
  assert(rhythmEvidenceWeight({sustainContrast:1.45,s:1.9},"hard",.7)>0);
  assert.equal(rhythmEvidenceWeight({sustainContrast:1.3,s:1.7},"normal",.8),0);
  assert(rhythmEvidenceWeight({sustainContrast:1.3,s:1.7},"expert",.8)>0);
});
