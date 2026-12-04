import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendedBridge,bridgeDownloads,mobilePlatform} from '../src/bridge-downloads.js';

test('Windows and Steam Deck select their platform downloads',()=>{
 assert.equal(recommendedBridge({platform:'Win32',userAgent:'Mozilla Windows NT 10.0; Win64; x64'}),'windows');
 assert.equal(recommendedBridge({platform:'Linux x86_64',userAgentData:{platform:'Linux',mobile:false}}),'linux');
 assert.equal(recommendedBridge({userAgent:'WuffBeat Steam Deck SteamOS'}),'linux');
 assert.match(bridgeDownloads.windows.file,/\.exe$/);
 assert.match(bridgeDownloads.linux.file,/linux-x64\.tar\.gz$/);
});

test('unsupported platforms see the picker, not an adjacent platform’s binary',()=>{
 for(const nav of [
  {platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:5},
  {platform:'Linux armv7l'},
  {userAgentData:{platform:'Linux'},userAgent:'Android 15; Linux'},
  {platform:'Linux x86_64',userAgent:'CrOS x86_64'},
  {userAgentData:{platform:'iOS',mobile:true},userAgent:'iPhone'},
  {},
 ]) assert.equal(recommendedBridge(nav),null,JSON.stringify(nav));
});

test('selects native ARM64 for Steam Frame and compatible Linux browsers',()=>{
 assert.equal(recommendedBridge({platform:'Linux aarch64'}),'linux-arm64');
 assert.equal(recommendedBridge({platform:'Linux armv8l'}),'linux-arm64');
 assert.equal(recommendedBridge({userAgent:'Mozilla Steam Frame'}),'linux-arm64');
 assert.equal(recommendedBridge({platform:'Linux x86_64'},{architecture:'arm',bitness:'64'}),'linux-arm64');
 assert.equal(recommendedBridge({platform:'Linux'},{architecture:'arm',bitness:'32'}),null);
 assert.match(bridgeDownloads['linux-arm64'].file,/linux-arm64\.tar\.gz$/);
});

test('uses the universal macOS download but keeps iPad desktop browsing distinct',()=>{
 assert.equal(recommendedBridge({platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:0}),'macos');
 assert.equal(recommendedBridge({platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:5}),null);
 assert.equal(mobilePlatform({platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:5}),'apple-mobile');
 assert.equal(mobilePlatform({userAgent:'Android 15'}),'android');
 assert.match(bridgeDownloads.macos.file,/macos-universal\.tar\.gz$/);
});
