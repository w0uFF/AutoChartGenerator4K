import {mobilePlatform} from './bridge-downloads.js';

export function mobileAppOffer({navigator,android,apple,base}={}){
 const platform=mobilePlatform(navigator);
 if(!platform||/WuffBeatNative\//.test(navigator?.userAgent??''))return null;
 const supplied=platform==='android'?android:apple;
 if(typeof supplied!=='string'||!supplied.trim())return null;
 let url,origin;
 try{origin=new URL(base);url=new URL(supplied,origin);}catch{return null;}
 if(url.protocol!=='https:'||url.port||url.username||url.password)return null;
 if(platform==='android'){
  const play=url.hostname==='play.google.com'&&url.pathname==='/store/apps/details'&&Boolean(url.searchParams.get('id'));
  const apk=url.origin===origin.origin&&url.pathname.startsWith(new URL('downloads/',origin).pathname)&&/\.apk$/i.test(url.pathname);
  return play||apk?{href:url.href,label:'Get WuffBeat for Android'}:null;
 }
 const store=url.hostname==='apps.apple.com'&&/\/id\d+\/?$/.test(url.pathname);
 const testFlight=url.hostname==='testflight.apple.com'&&/^\/join\/[A-Za-z0-9]+\/?$/.test(url.pathname);
 return store||testFlight?{href:url.href,label:'Get WuffBeat for iPhone or iPad'}:null;
}

export function mountMobileAppOffer(host){
 if(!host)return;
 const doc=host.ownerDocument;
 const offer=mobileAppOffer({navigator:doc.defaultView.navigator,android:host.dataset.androidApp,apple:host.dataset.appleApp,base:doc.baseURI});
 if(!offer)return;
 const link=doc.createElement('a');
 link.className='secondary';
 link.href=offer.href;
 link.textContent=offer.label;
 const note=doc.createElement('small');
 note.textContent='Optional. You can keep playing in your browser.';
 host.replaceChildren(link,note);
 host.hidden=false;
}
