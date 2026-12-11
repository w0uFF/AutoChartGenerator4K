import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";
import {DIFFICULTIES,varyRunChart} from "./chart.mjs";
import {RunSession} from "./session.mjs";

function repeats(chart){
  let consecutive=0,previous,extended=0,dense=0;
  for(const note of chart.obstacles){
    const gap=note.t-(previous?.t??-4);
    consecutive=previous?.action===note.action&&gap<1.35?consecutive+1:1;
    if(consecutive>=4)extended++;
    if(consecutive>=3&&gap<.60)dense++;
    previous=note;
  }
  return {extended,dense};
}
test("short, intentional rhythmic motifs keep their original action and timing",()=>{
  const motif={version:4,difficulty:"normal",duration:8,route:[{t:0,dir:1,level:0}],obstacles:[
    {t:1,action:"paw",variant:"crate"},{t:1.55,action:"paw",variant:"stack"},
    {t:2.10,action:"paw",variant:"barricade"},{t:3.70,action:"slide",variant:"beam"},
    {t:4.20,action:"slide",variant:"canopy"}
  ]};
  assert.deepEqual(varyRunChart(motif).obstacles,motif.obstacles);
});
test("all built-in runs preserve fixed musical cues and have no extended repeat",async()=>{
  const dir=new URL("./charts/",import.meta.url);
  const files=(await readdir(dir)).filter(f=>f.endsWith(".json"));
  let variants=0,taps=0,retained=0,beforeExtended=0,afterExtended=0,beforeDense=0,afterDense=0;
  for(const file of files){
    const rows=JSON.parse(await readFile(new URL(file,dir),"utf8"));
    for(const level of Object.keys(DIFFICULTIES)){
      const source=rows[level],snapshot=JSON.stringify(source),course=varyRunChart(source);
      const {extended,dense}=repeats(source),after=repeats(course),label=file+"/"+level;
      beforeExtended+=extended;afterExtended+=after.extended;
      beforeDense+=dense;afterDense+=after.dense;
      variants++;taps+=source.obstacles.length;retained+=course.obstacles.length;
      assert.equal(JSON.stringify(source),snapshot,label);
      assert.equal(course.duration,source.duration,label);
      assert.deepEqual(course.route,source.route,label);
      assert.deepEqual(course.obstacles.filter(n=>n.hold),source.obstacles.filter(n=>n.hold),label);
      assert.equal(varyRunChart(course),course,label);
      const times=new Set(source.obstacles.map(n=>n.t));
      assert.ok(course.obstacles.every(n=>times.has(n.t)),label);
      if(level==="easy"||level==="normal")assert.equal(course.obstacles.length,source.obstacles.length,label);
      const run=new RunSession(course);
      for(const note of course.obstacles){
        run.input(note.action,note.t);
        if(note.hold)run.release(note.action,note.t+note.hold);
      }
      run.advance(course.duration);
      assert.equal(run.result().accuracy,100,label);
    }
  }
  assert.ok(variants>=120);
  if(beforeExtended)assert.ok(afterExtended<beforeExtended);
  assert.equal(afterExtended,0);
  assert.ok(afterDense<=beforeDense);
  assert.ok(retained/taps>.98);
});
