import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const generic = 'Use one public YouTube, SoundCloud, Bandcamp, Vimeo or Dailymotion track or video URL.';
for (const path of ['../src/youtube-import.js','../runtime/game-exp6-81.js']) {
 test(`${path}: malformed links identify the host without hiding import failures`,()=>{
  const text=readFileSync(new URL(path,import.meta.url),'utf8');
  const from=text.indexOf('const genericImportLinkError');
  const to=text.indexOf('function mediaLink',from);
  assert.ok(from>=0&&to>from);
  const {guide,problem}=runInNewContext(text.slice(from,to).replaceAll('export ','').trimEnd()+'\n;({guide:importLinkGuidance,problem:importLinkProblem})',{URL});
  assert.match(problem(Error(generic),'https://soundcloud.com/band',true),/SoundCloud track, album, or playlist/);
  assert.match(guide('youtube.com/invalid'),/YouTube video, Short, or playlist/);
  assert.match(guide('https://youtu.be/invalid',false),/single public YouTube video/);
  assert.match(guide('https://on.soundcloud.com/short',false),/single public SoundCloud track/);
  assert.match(guide('https://band.bandcamp.com'),/Bandcamp links can't be imported directly/);
  assert.match(guide('https://vimeo.com'),/Vimeo links can't be imported directly/);
  assert.match(guide('https://www.dailymotion.com'),/Dailymotion links can't be imported directly/);
  for (const unknown of ['garbage','https://example.com/soundcloud.com','https://soundcloud.com.example.com/a','https://soundcloud.com@bad.example/a'])
    assert.equal(guide(unknown),generic);
  assert.equal(problem(Error('This track is not available.'),'https://soundcloud.com/a/b',true),'This track is not available.');
  assert.equal(problem(Error('Could not reach the local helper.'),'https://youtu.be/test',true),'Could not reach the local helper.');
 });
}
