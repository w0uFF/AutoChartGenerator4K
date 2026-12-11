import test from 'node:test';
import assert from 'node:assert/strict';
import {MANIA,HERO,VR,RUN,canImportChart,canEditChart,chartTargets,chartTargetPicker,trackSupportsMode} from '../runtime/chart-workspace-modes.mjs';
import {loadCatalog} from '../vr-a/catalog.mjs';
import {validLocalTrack} from '../vr-a/local-library.mjs';

test('existing charts stay WuffMania-only; previews and controls cannot enable incompatible modes',()=>{
  assert.equal(canImportChart(MANIA),true);
  assert.equal(canEditChart(MANIA),true);
  for(const mode of [HERO,VR]){
    assert.equal(canImportChart(mode),false);
    assert.equal(canEditChart(mode),true);
    assert.equal(trackSupportsMode({source:'osu',chartTarget:mode},mode),false);
    assert.equal(trackSupportsMode({source:'native'},mode),false);
  }
  assert.equal(trackSupportsMode({source:'osu'},MANIA),true);
});
test('choose several distinct generation destinations and keep their charts separate',()=>{
  assert.deepEqual(chartTargets([MANIA,HERO,HERO,VR,'unknown']),[MANIA,HERO,VR]);
  assert.equal((chartTargetPicker('picker',[MANIA,VR],{multiple:true}).match(/ checked/g)||[]).length,2);
  assert.ok(chartTargetPicker('picker',HERO).includes('type="radio"'));
  for(const mode of [MANIA,HERO,VR]){
    for(const other of [MANIA,HERO,VR])assert.equal(trackSupportsMode({source:'file',chartTarget:mode},other),mode===other);
    assert.equal(trackSupportsMode({official:true},mode),true);
  }
  assert.equal(trackSupportsMode({source:'file'},HERO),false);
});
test('VR catalog uses the canonical display title instead of the legacy title',async()=>{
  const {groups}=await loadCatalog(async path=>({ok:true,json:async()=>path.href.includes('tracks-dog-campaign')?[{id:'dog-force',title:'old',displayTitle:'Dog Force - Through the fire and the flames',audio:'assets/audio/dog-force.mp3',chart:'assets/charts/dog-force.json'}]:[]}));
  assert.equal(groups[0].tracks[0].title,'Dog Force - Through the fire and the flames');
});
test('VR local persistence accepts only VR-keyed playable records',()=>{
  const row={id:'vr-local-'+'a'.repeat(64),title:'Local song',file:new Blob(['audio']),charts:Object.fromEntries(['easy','normal','hard','expert'].map(level=>[level,{notes:[{t:0,lane:0}]}]))};
  assert.equal(validLocalTrack(row),true);
  assert.equal(validLocalTrack({...row,id:'hero-local-'+ 'a'.repeat(64)}),false);
  assert.equal(validLocalTrack({...row,charts:{}}),false);
});

test('WuffRun is a distinct auto-only generation destination',()=>{
  assert.equal(canImportChart(RUN),false);
  assert.equal(canEditChart(RUN),false);
  assert.deepEqual(chartTargets([MANIA,RUN,HERO,RUN,VR]),[MANIA,RUN,HERO,VR]);
  const runCharts=Object.fromEntries(["easy","normal","hard","expert"].map(difficulty=>[difficulty,{obstacles:[{action:"jump"}]}]));
  const generated={source:"file",chartTarget:RUN,runCharts};
  assert.equal(trackSupportsMode(generated,RUN),true);
  assert.equal(trackSupportsMode(generated,MANIA),false);
  assert.equal(trackSupportsMode(generated,HERO),false);
  assert.equal(trackSupportsMode({source:"file",chartTarget:RUN},RUN),false);
  assert.equal(trackSupportsMode({source:"osu",chartTarget:RUN,runCharts},RUN),false);
});
