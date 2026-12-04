import {mobilePlatform} from './bridge-downloads.js';
import {playerName} from './player-profile.js';

const platforms=Object.freeze({
 windows:['Windows','<path d="M3 5.2 11 4v7H3zm9-1.4 9-1.3V11h-9zM3 12h8v7l-8-1.2zm9 0h9v8.5l-9-1.3z"/>'],
 linux:['Linux','<path d="M8 9c0-4 1.4-6 4-6s4 2 4 6c0 2.4 2.3 4.7 2.5 7.3.2 1.7-.7 2.7-2 2.8l1 1.5c.3.6-.4 1.1-1 1l-4.5-1-4.5 1c-.6.1-1.3-.4-1-1l1-1.5c-1.3-.1-2.2-1.1-2-2.8C5.7 13.7 8 11.4 8 9Zm4 2.8c-2.2 0-3.5 2-3.5 4S9.9 19 12 19s3.5-1.2 3.5-3.2-1.3-4-3.5-4Z"/><circle cx="10.6" cy="8" r="1" class="platform-cut"/><circle cx="13.4" cy="8" r="1" class="platform-cut"/>'],
 macos:['macOS','<path d="M15.2 2.5c.2 1.2-.3 2.3-1 3-.8.8-1.8 1.2-2.7 1.1 0-1 .4-2.1 1.1-2.8.8-.8 1.8-1.2 2.6-1.3Zm4.7 14c-.5 1.2-2.2 4.5-4 4.5-.9 0-1.6-.6-2.9-.6-1.3 0-2.1.6-3 .6-1.6 0-3.3-2.4-4.1-4.2-1.6-3.6-.9-7.5 1.5-9 1.6-1 3-.7 4.4-.2.5.2 1 .3 1.4.3.5 0 1-.2 1.6-.4 1.3-.4 3.2-.6 4.6 1.2-2.8 1.8-2.7 5.5.5 7.8Z"/>'],
 android:['Android','<path d="m6 5 1.5 2.2A9.8 9.8 0 0 1 12 6c1.6 0 3.1.4 4.5 1.2L18 5l1 .7-1.5 2.2a8.4 8.4 0 0 1 3.4 6.8H3a8.4 8.4 0 0 1 3.4-6.8L5 5.7Zm.8 7.3a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm8.4 0a1 1 0 1 0 2 0 1 1 0 0 0-2 0ZM3 16h18v2.8A2.2 2.2 0 0 1 18.8 21H5.2A2.2 2.2 0 0 1 3 18.8Z"/>'],
 ios:['iOS / iPadOS','<rect x="5.5" y="3" width="13" height="18" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 6h6v1.5H9zm1.5 11h3v1.5h-3z"/>'],
 chromeos:['ChromeOS','<path d="M4 5h16v12H4zm2 2v8h12V7ZM2 18h20v2H2z"/>'],
 unknown:['Unknown platform','<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 9a2 2 0 1 1 3 2c-1 .6-1.2 1.1-1.2 2H10c0-1.5.5-2.3 1.5-3 .5-.4.8-.6.8-1a.9.9 0 1 0-1.8 0Zm0 6h2v2h-2Z"/>']
});
export function roomPlatform(nav=globalThis.navigator){
 const ua=nav?.userAgent??'',p=nav?.userAgentData?.platform||nav?.platform||'';
 const mobile=mobilePlatform(nav);
 if(mobile)return mobile==='android'?'android':'ios';
 if(/CrOS/i.test(ua+' '+p))return 'chromeos';
 if(/Windows|^Win(?:32|64)$/i.test(p)||/Windows NT/i.test(ua))return 'windows';
 if(/Macintosh|MacIntel|MacPPC|macOS/i.test(ua+' '+p))return 'macos';
 if(/Linux|SteamOS|Steam[ -]?(?:Deck|Frame)/i.test(ua+' '+p))return 'linux';
 return 'unknown';
}
export const roomIdentity=(name,platform)=>({name:playerName(typeof name==='string'?name.slice(0,128):''),platform:typeof platform==='string'&&Object.hasOwn(platforms,platform)?platform:'unknown'});
export function makeRoomIdentityExchange({local,send,onChange}){
 const self=roomIdentity(local?.name,local?.platform);
 let other=null;
 const emit=()=>send({kind:'match',op:'identity',...self});
 return {
  announce(){emit();},
  receive(message){
   if(message?.kind!=='match'||message.op!=='identity')return false;
   if(!other&&typeof message.name==='string'){
    other=roomIdentity(message.name,message.platform);
    onChange(other);
    emit();
   }
   return true;
  }
 };
}
export function renderRoomIdentity(row,identity,caption){
 const info=identity??{name:'Waiting for player',platform:'unknown'};
 const icon=row.querySelector('[data-platform-icon]');
 const [label,paths]=platforms[info.platform]??platforms.unknown;
 row.querySelector('[data-player-caption]').textContent=caption;
 row.querySelector('[data-player-name]').textContent=info.name;
 icon.title=label;
 icon.setAttribute('aria-label',label);
 icon.hidden=!identity;
 icon.innerHTML=`<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${paths}</svg>`;
}
