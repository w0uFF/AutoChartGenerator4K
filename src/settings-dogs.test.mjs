import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dogSpecialtyCards} from '../runtime/settings-dogs.mjs';
import {settingsModeMarkup} from '../runtime/settings-mode-tabs.mjs';
import {targetHelp,WORKSPACE_MODES,canImportChart} from '../runtime/chart-workspace-modes.mjs';

test('Dogs Options use the current nine gameplay specialties, without assigning them to Hero or VR',()=>{
  const runtime=readFileSync(new URL('../runtime/game-exp6-81.js',import.meta.url),'utf8');
  const roster=JSON.parse(/var STAGE_DOGS = (\[\[.*?\]\]);/.exec(runtime)[1]);
  const cards=dogSpecialtyCards(roster);
  assert.equal(cards.length,9);
  assert.equal(new Set(cards.map(row=>row.specialty)).size,9);
  assert.ok(cards.every(row=>row.description&&row.example));
  const html=settingsModeMarkup('dogs','<b>Current Mania roster</b>');
  assert.equal((html.match(/role="tab"/g)??[]).length,3);
  assert.equal((html.match(/Not available yet/g)??[]).length,2);
});
test('Studio describes separate libraries the same way for all modes and keeps osu!mania exclusive',()=>{
  for(const {id,label} of WORKSPACE_MODES){
    assert.equal(targetHelp(id),`Generate charts from audio or use the experimental editor. Charts are saved in your ${label} library.`);
    assert.equal(canImportChart(id),label==='WuffMania');
  }
});
