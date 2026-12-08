const rest={transform:'none'};
const motion={
 platform:[rest,{transform:'scale(1.05,.94)'},{transform:'scale(.98,1.04)'},rest],
 home:[rest,{transform:'rotate(-9deg) translateY(-2px)'},{transform:'rotate(6deg)'},rest],
 free:[rest,{transform:'translateX(-4px) scale(1.09,.92)'},{transform:'translate(8px,-5px)'},{transform:'translate(3px,-1px)'},rest],
 studio:[rest,{transform:'scale(1.12,.82)'},{transform:'translateY(-10px) scale(.91,1.08)'},{transform:'scale(1.04,.96)'},rest],
 campaign:[rest,{transform:'translate(-6px,0) rotate(-5deg)'},{transform:'translate(7px,-9px) rotate(4deg)'},{transform:'translate(10px,0)'},rest],
 'campaign-profiles':[rest,{transform:'scale(.96,.85)'},{transform:'scale(1.08,1.02) rotate(-5deg)'},{transform:'scale(1.03,.96) rotate(3deg)'},rest],
 scores:[rest,{transform:'rotate(9deg) translateX(2px)'},{transform:'rotate(11deg) translateX(2px)',offset:.57},{transform:'rotate(-3deg)'},rest],
 'multiplayer-bulldog':[rest,{transform:'rotate(6deg) scale(1.08,.88)'},{transform:'translateY(-5px) rotate(-5deg)'},rest],
 'multiplayer-collie':[rest,{transform:'translateX(-4px) rotate(-6deg)'},{transform:'translateX(5px) rotate(4deg)'},rest],
 background:[rest,{transform:'rotate(-7deg) translate(-4px,-3px)'},{transform:'rotate(6deg) translate(5px,-5px)'},{transform:'rotate(-3deg) translate(-3px,-2px)'},rest]
};
const duration={platform:520,home:430,free:410,studio:420,campaign:480,'campaign-profiles':500,scores:580,background:520,'multiplayer-bulldog':440,'multiplayer-collie':485};
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const menu=document.getElementById('menu');
const groove={
 platform:(d,p)=>'scale('+(1+p*.04)+','+(1-p*.06)+')',
 home:(d,p)=>'rotate('+d*(3+p*5)+'deg) translateY('+(-2-p*3)+'px)',
 free:(d,p)=>'translateX('+d*(2+p*4)+'px) scale(1.05,.94)',
 studio:(d,p)=>'translateY('+(-4-p*7)+'px) scale(.96,1.05)',
 campaign:(d,p)=>'rotate('+d*(2+p*4)+'deg) scale(1.03,.96)',
 'campaign-profiles':(d,p)=>'scale('+(1+p*.11)+','+(1-p*.10)+') rotate('+d*2+'deg)',
 scores:(d,p)=>'rotate('+d*(4+p*4)+'deg)',
 'multiplayer-bulldog':(d,p)=>'scale('+(1+p*.11)+','+(1-p*.09)+') rotate('+d*2+'deg)',
 'multiplayer-collie':(d,p)=>'rotate('+d*(3+p*5)+'deg) translateX('+d*2+'px)',
 background:(d,p)=>'translateY('+(-3-p*5)+'px) rotate('+d*Math.round(3+p*4)+'deg)'
};
function dancingInView(button){
 if(document.hidden||!button.getClientRects().length)return false;
 const rect=button.getBoundingClientRect();
 return rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth;
}
function dog(kind){
 const button=document.createElement('button');
 button.type='button';button.className='menu-dog menu-dog--'+kind;
 button.setAttribute('aria-label','Pet the dog');
 const art=document.createElement('span');
 art.className='menu-dog-art';art.setAttribute('aria-hidden','true');
 button.append(art);
 let animation,dancing,direction=1;
 const scene=()=>kind==='banner'?button.closest('[data-page-banner]')?.dataset.pageBanner:
  kind==='background'&&document.getElementById('landingView')?.hidden===false?'platform':kind;
 document.addEventListener('wuffbeat:preview-beat',event=>{
  if(reduce.matches||!dancingInView(button)||animation?.playState==='running'||typeof art.animate!=='function')return;
  const id=scene(),move=groove[id];
  const count=Number(event.detail?.count);
  if(!move||!Number.isFinite(count)||count<1)return;
  const strength=Math.min(1,.55+.15*(count-1));
  const start=getComputedStyle(art).transform;
  dancing?.cancel();
  dancing=art.animate([{transform:start},{transform:move(direction,strength),offset:.18},rest],{duration:168,easing:'ease-out'});
  direction*=-1;
 });
 const stopDance=()=>dancing?.cancel();
 document.addEventListener('wuffbeat:preview-beat-stop',stopDance);
 reduce.addEventListener?.('change',()=>{if(reduce.matches)stopDance();});
 button.addEventListener('click',()=>{
  const id=scene();
  if(!Object.hasOwn(motion,id)||typeof art.animate!=='function')return;
  animation?.cancel();dancing?.cancel();
  const frames=reduce.matches?[{filter:'none'},{filter:'brightness(1.6)'},{filter:'none'}]:motion[id];
  animation=art.animate(frames,{duration:reduce.matches?300:duration[id],easing:'ease-in-out'});
 });
 return button;
}
function mount(){
 const rivals=document.querySelector('.multiplayer-hero');
 if(rivals&&!rivals.hasAttribute('data-rivals-mounted')){
  rivals.append(dog('multiplayer-bulldog'),dog('multiplayer-collie'));
  rivals.setAttribute('data-rivals-mounted','');
 }
 for(const banner of menu.querySelectorAll('.page-banner-art:not([data-dog-ready])')){
  banner.append(dog('banner'));banner.dataset.dogReady='';
 }
}
mount();
function anchorHomeDog(button){
 const landing=document.getElementById('landingView');
 const tools=landing?.querySelector('.pf-utility-grid');
 if(!tools)return;
 const blocks=[tools,landing.querySelector('.pf-landing-grid'),landing.querySelector('.arcade-essentials')].filter(Boolean);
 // Paw positions on the three left terraces in the 1672 × 941 continuation artwork.
 const platforms=[[151,883,149],[65,805,88],[34,758,49]];
 function place(){
  if(landing.hidden)return;
  const width=document.documentElement.clientWidth,height=document.documentElement.clientHeight;
  const scale=Math.max(width/1672,height/941);
  const edge=Math.min(...blocks.map(block=>block.getBoundingClientRect().left));
  const size=Math.round(Math.min(90,Math.max(64,height/11)));
  const half=size/2;
  const [terraceX,terraceY,terraceSpan]=platforms[0];
  const centered=(width-1672*scale)/2;
  const missingSpace=size+4-(centered+(terraceX+terraceSpan/2)*scale);
  const shift=Math.min(24,Math.max(0,missingSpace))*Math.min(1,Math.max(0,(edge-size)/12));
  const crop=Math.min(0,centered+shift);
  const cropY=Math.max(height-941*scale,Math.min(0,height-8-terraceY*scale));
  document.body.style.setProperty('--home-scene-x',crop+'px');
  document.body.style.setProperty('--home-scene-y',cropY+'px');
  for(const [x,y,span] of platforms){
   const center=crop+x*scale,pawY=cropY+y*scale;
   const min=Math.max(4,center-span*scale/2)+half;
   const max=Math.min(edge-8,center+span*scale/2)-half;
   if(min>max||pawY>height-4||pawY-size/1.12<0)continue;
   const pawX=Math.min(max,Math.max(min,center));
   button.style.setProperty('--home-dog-x',pawX+'px');
   button.style.setProperty('--home-dog-y',pawY+'px');
   button.style.setProperty('--home-dog-size',size+'px');
   button.dataset.homePlatform='';
   return;
  }
  delete button.dataset.homePlatform;
 }
 window.addEventListener('resize',place,{passive:true});
 const observer=new ResizeObserver(place);
 for(const block of blocks)observer.observe(block);
 place();
}
const footer=document.getElementById('menuFooter');
if(footer) {
 const backgroundDog=dog('background');
 footer.append(backgroundDog);
 document.body.dataset.backgroundDogReady='';
 anchorHomeDog(backgroundDog);
}
if(!document.getElementById('campaignProfilesView')){
 const observer=new MutationObserver(()=>{
  if(!document.getElementById('campaignProfilesView'))return;
  mount();observer.disconnect();
 });
 observer.observe(menu,{childList:true});
}
