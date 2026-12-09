import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

for (const path of ['../src/bridge-home.js','../runtime/game-exp6-81.js']) {
 test(`${path}: SoundCloud is supported alongside YouTube`,()=>{
  const text=readFileSync(new URL(path,import.meta.url),'utf8');
  const from=text.search(/(?:const|var) sourceNames\s*=/);
  const to=text.indexOf('function mountBridgeHome',from);
  assert.ok(from>=0&&to>from);
  const copy=runInNewContext(text.slice(from,to).replaceAll('export ','').trimEnd()+'\nconnectedBridgeDetails');
  assert.match(copy(['youtube','soundcloud','bandcamp','vimeo','dailymotion']),/YouTube and SoundCloud links.*Experimental: Bandcamp, Vimeo, Dailymotion/);
  assert.match(copy(['soundcloud']),/permitted SoundCloud links/);
  assert.doesNotMatch(copy(['youtube','soundcloud']),/Experimental/);
 });
}
