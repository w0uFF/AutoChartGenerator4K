import test from "node:test";
import assert from "node:assert/strict";
import {access,readFile,readdir} from "node:fs/promises";
import {DIFFICULTIES,ACTIONS,assertRunChart,buildRunChart} from "./chart.mjs";
import {loadRunLibrary} from "./catalog.mjs";
import {RunSession} from "./session.mjs";

const pulse={
  duration:15,period:.5,phase:0,confidence:.6,
  peaks:Array.from({length:58},(_,i)=>({t:.3+i*.25,s:i%4===0?1.8:1,band:i%5}))
};

test("a deterministic native course uses musical accents, never an old chart lane",()=>{
  for(const key of Object.keys(DIFFICULTIES)){
    const course=buildRunChart(pulse,key);
    assert.deepEqual(course,buildRunChart(pulse,key));
    assert.equal(assertRunChart(course),course);
    const accents=new Set(pulse.peaks.map(p=>Math.round(p.t*1000)/1000));
    for(const cue of course.obstacles){
      assert.ok(accents.has(cue.t));
      assert.ok(Object.hasOwn(ACTIONS,cue.action));
      assert.equal(cue.lane,undefined);
    }
    assert.ok(new Set(course.obstacles.map(cue=>cue.action)).size>=2);
  }
  assert.throws(()=>buildRunChart({duration:12,peaks:[]},"normal"),/rhythmic accents/);
});
test("each of the 30 built-ins has a full-length, validated course in all four difficulties",async()=>{
  const tracks=await loadRunLibrary(async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,"utf8"))}));
  assert.equal(tracks.length,30);
  const stores=await readdir(new URL("./charts/",import.meta.url));
  assert.deepEqual(stores.sort(),tracks.map(t=>t.id+".json").sort());
  for(const row of tracks){
    await access(new URL(row.audio));
    const saved=JSON.parse(await readFile(new URL(`./charts/${row.id}.json`,import.meta.url),"utf8"));
    for(const level of Object.keys(DIFFICULTIES)){
      const c=assertRunChart(saved[level]);
      assert.equal(c.difficulty,level);
      assert.ok(c.duration>120 && c.obstacles.at(-1).t>c.duration*.89,row.id+"/"+level);
      const run=new RunSession(c);
      c.obstacles.forEach(note=>assert.equal(run.input(note.action,note.t),"perfect"));
      assert.deepEqual(run.result(),{score:1000000,accuracy:100,maxCombo:c.obstacles.length,total:c.obstacles.length,perfect:c.obstacles.length,good:0,miss:0});
    }
  }
});
test("misses don't end the song; later rhythm inputs still count",()=>{
  const chart={version:1,difficulty:"normal",duration:8,obstacles:[{t:1,action:"jump"},{t:2,action:"slide"},{t:3,action:"paw"}]};
  const run=new RunSession(chart);
  assert.equal(run.input("jump",.4),null);
  assert.equal(run.input("slide",1),"miss");
  assert.equal(run.input("slide",2.09),"good");
  assert.equal(run.input("paw",3.016),"perfect");
  run.advance(8);
  assert.deepEqual(run.result(),{score:550000,accuracy:55,maxCombo:2,total:3,perfect:1,good:1,miss:1});
  assert.equal(run.input("paw",8.01),null);
});
