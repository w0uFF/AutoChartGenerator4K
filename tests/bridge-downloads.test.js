import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendedBridge,bridgeDownloads} from '../src/bridge-downloads.js';

test('Windows and Steam Deck select their platform downloads',()=>{
 assert.equal(recommendedBridge({platform:'Win32',userAgent:'Mozilla Windows NT 10.0; Win64; x64'}),'windows');
 assert.equal(recommendedBridge({platform:'Linux x86_64',userAgentData:{platform:'Linux',mobile:false}}),'linux');
 assert.equal(recommendedBridge({userAgent:'WuffBeat Steam Deck SteamOS'}),'linux');
 assert.match(bridgeDownloads.windows.file,/\.exe$/);
 assert.match(bridgeDownloads.linux.file,/linux-x64\.tar\.gz$/);
});

test('unsupported platforms see the picker, not an adjacent platform’s binary',()=>{
 for(const nav of [
  {platform:'MacIntel',userAgent:'Macintosh'},
  {platform:'Linux aarch64'},
  {userAgentData:{platform:'Linux'},userAgent:'Android 15; Linux'},
  {platform:'Linux x86_64',userAgent:'CrOS x86_64'},
  {userAgentData:{platform:'iOS',mobile:true},userAgent:'iPhone'},
  {},
 ]) assert.equal(recommendedBridge(nav),null,JSON.stringify(nav));
});
