import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root=new URL("../",import.meta.url);
const read=file=>JSON.parse(readFileSync(new URL(file,root),"utf8"));
const filenames=[
  ["tracks-starter-673.json","tracks-starter-remap-855.json",3],
  ["tracks-dog-campaign.json","tracks-dog-remap-855.json",7],
  ["tracks-empire-gaming.json","tracks-empire-remap-855.json",14],
  ["tracks-campaign-boss.json","tracks-boss-remap-855.json",1]
];
const levels=["easy","normal","hard","expert"];
const ids=new Set();
for (const [archive,next,size] of filenames) test("remap catalog identity and all charts: "+next,()=>{
  const old=read("assets/"+archive), remap=read("assets/"+next);
  assert.equal(remap.length,size);
  assert.deepEqual(remap.map(t=>t.id),old.map(t=>t.id));
  for (const [i,track] of remap.entries()){
    assert.ok(!ids.has(track.id),track.id);
    ids.add(track.id);
    const {legacyChart,chart,...meta}=track, {chart:oldChart,...before}=old[i];
    assert.deepEqual(meta,before,track.id);
    assert.equal(legacyChart,oldChart);
    assert.equal(chart,"assets/charts/remap-855/"+track.id+".json");
    const previous=read(legacyChart),data=read(chart);
    for(const level of levels){
      assert.ok(previous[level]?.notes?.length,track.id+" archived "+level);
      const c=data[level];
      assert.equal(c.version,"pulse-four-layered-holds-855");
      assert.ok(Number.isFinite(c.duration)&&Math.abs(previous[level].duration-c.duration)<.08,track.id+" length");
      assert.ok(c.notes.length,track.id+" "+level);
      let lastTime=-Infinity;
      const laneEnds=Array(4).fill(-Infinity), rows=new Map();
      for(const note of c.notes){
        const {t,lane,end=t}=note;
        assert.ok(Number.isFinite(t)&&t>=0&&t>=lastTime&&Number.isInteger(lane)&&lane>=0&&lane<4,track.id+" invalid row");
        assert.ok(Number.isFinite(end)&&end>=t&&end<=c.duration+.002&&t-laneEnds[lane]>=.12-1e-8,track.id+" invalid lane");
        lastTime=t;
        laneEnds[lane]=end;
        rows.set(t,(rows.get(t)||0)+1);
      }
      if(level==="hard"&&rows.size/c.duration>=2.65){
        assert.ok([...rows.values()].every(width=>width<=2),track.id+" dense Hard cannot have triple taps");
      }
    }
  }
});
