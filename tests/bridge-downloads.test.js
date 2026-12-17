import test from 'node:test';
import assert from 'node:assert/strict';
import {recommendedBridge,bridgeDownloads,mobilePlatform,bridgeDownloadMarkup,linuxBridgeInstall,steamBridgeDevice,steamFrameBridgeHelpMarkup} from '../src/bridge-downloads.js';

test('Windows and Steam Deck select their platform downloads',()=>{
 assert.equal(recommendedBridge({platform:'Win32',userAgent:'Mozilla Windows NT 10.0; Win64; x64'}),'windows');
 assert.equal(recommendedBridge({platform:'Linux x86_64',userAgentData:{platform:'Linux',mobile:false}}),'linux');
 assert.equal(recommendedBridge({userAgent:'WuffBeat Steam Deck SteamOS'}),'linux');
 assert.equal(bridgeDownloads.windows.file,'downloads/WuffBridge-1.0.exe');
 assert.match(bridgeDownloadMarkup('windows'),/Windows · 1[.]0/);
 assert.match(bridgeDownloads.linux.file,/-x86_64\.flatpak$/);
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
 assert.match(bridgeDownloads['linux-arm64'].file,/-aarch64\.flatpak$/);
});

test('uses the universal macOS download but keeps iPad desktop browsing distinct',()=>{
 assert.equal(recommendedBridge({platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:0}),'macos');
 assert.equal(recommendedBridge({platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:5}),null);
 assert.equal(mobilePlatform({platform:'MacIntel',userAgent:'Macintosh',maxTouchPoints:5}),'apple-mobile');
 assert.equal(mobilePlatform({userAgent:'Android 15'}),'android');
 assert.match(bridgeDownloads.macos.file,/macos-universal\.tar\.gz$/);
});

test('Linux primary download is an architecture-specific Flatpak; tarballs are separate fallbacks',()=>{
 for(const [os,arch] of [['linux','x86_64'],['linux-arm64','aarch64']]){
  assert.match(bridgeDownloads[os].file,new RegExp(arch+'[.]flatpak$'));
  assert.match(bridgeDownloads[os].archive,/[.]tar[.]gz$/);
  assert.match(bridgeDownloads[os].instructions,/software center.*Install/);
  assert.doesNotMatch(bridgeDownloads[os].instructions,/Steam Frame|Desktop Mode/);
  const html=bridgeDownloadMarkup(os);
  assert.match(html,new RegExp(arch+'[.]flatpak" download'));
  assert.doesNotMatch(html,/[.]tar[.]gz/);
 }
 assert.match(linuxBridgeInstall,/Flatpak-enabled software center/);
 assert.match(bridgeDownloadMarkup('windows'),/WuffBridge-1[.]0[.]exe" download/);
 assert.match(bridgeDownloadMarkup('macos'),/universal[.]tar[.]gz" download/);
});

test('only an explicit Steam Frame identity gets Frame setup copy, not general ARM Linux',()=>{
 const frame={userAgent:'Mozilla/5.0 (X11; Linux aarch64; Steam Frame)', userAgentData:{platform:'Linux',mobile:false}};
 const generic={userAgent:'Mozilla/5.0 (X11; Linux aarch64; SteamOS)'};
 assert.equal(steamBridgeDevice(frame),'frame');
 assert.equal(recommendedBridge(frame,{architecture:'x86',bitness:'64'}),'linux-arm64');
 assert.equal(steamBridgeDevice({userAgent:'Mozilla Linux Steam Framework'}),null);
 assert.equal(steamBridgeDevice(generic),null);
 assert.equal(recommendedBridge(generic,{architecture:'arm',bitness:'64'}),'linux-arm64');
 assert.match(bridgeDownloadMarkup('linux-arm64','frame'),/Download for Steam Frame \(ARM64\)/);
 assert.match(bridgeDownloadMarkup('linux-arm64',null),/Download for Linux ARM64/);
 const setup=steamFrameBridgeHelpMarkup();
 assert.match(setup,/Desktop Mode.*Dolphin → Downloads.*Discover.*Install.*Check connection/);
 assert.match(setup,/flatpak install --user .*aarch64[.]flatpak/);
 assert.match(setup,/not been tested on Steam Frame hardware/);
});
