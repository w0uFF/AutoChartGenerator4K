const rest={transform:'none'};
const motion={
 home:[rest,{transform:'rotate(-9deg) translateY(-2px)'},{transform:'rotate(6deg)'},rest],
 free:[rest,{transform:'translateX(-4px) scale(1.09,.92)'},{transform:'translate(8px,-5px)'},{transform:'translate(3px,-1px)'},rest],
 studio:[rest,{transform:'scale(1.12,.82)'},{transform:'translateY(-10px) scale(.91,1.08)'},{transform:'scale(1.04,.96)'},rest],
 campaign:[rest,{transform:'translate(-6px,0) rotate(-5deg)'},{transform:'translate(7px,-9px) rotate(4deg)'},{transform:'translate(10px,0)'},rest],
 'campaign-profiles':[rest,{transform:'scale(.96,.85)'},{transform:'scale(1.08,1.02) rotate(-5deg)'},{transform:'scale(1.03,.96) rotate(3deg)'},rest],
 scores:[rest,{transform:'rotate(9deg) translateX(2px)'},{transform:'rotate(11deg) translateX(2px)',offset:.57},{transform:'rotate(-3deg)'},rest],
 background:[rest,{transform:'rotate(-7deg) translate(-4px,-3px)'},{transform:'rotate(6deg) translate(5px,-5px)'},{transform:'rotate(-3deg) translate(-3px,-2px)'},rest]
};
const duration={home:430,free:410,studio:420,campaign:480,'campaign-profiles':500,scores:580,background:520};
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const menu=document.getElementById('menu');
function dog(kind){
 const button=document.createElement('button');
 button.type='button';button.className='menu-dog menu-dog--'+kind;
 button.setAttribute('aria-label','Pet the dog');
 const art=document.createElement('span');
 art.className='menu-dog-art';art.setAttribute('aria-hidden','true');
 button.append(art);
 let animation,dancing,direction=1;
 if(kind==='background'){
  document.addEventListener('wuffbeat:preview-beat',event=>{
   if(reduce.matches||!button.getClientRects().length||animation?.playState==='running')return;
   const strength=Math.min(1,.55+.15*(Number(event.detail?.count)-1));
   if(!Number.isFinite(strength))return;
   const start=getComputedStyle(art).transform;
   dancing?.cancel();
   const swing=direction*Math.round(3+strength*4);
   direction*=-1;
   dancing=art.animate([{transform:start},{transform:'translateY('+(-3-strength*5)+'px) rotate('+swing+'deg)',offset:.18},rest],{duration:168,easing:'ease-out'});
  });
  document.addEventListener('wuffbeat:preview-beat-stop',()=>dancing?.cancel());
 }
 button.addEventListener('click',()=>{
  const id=kind==='background'?'background':button.closest('[data-page-banner]')?.dataset.pageBanner;
  if(!Object.hasOwn(motion,id)||typeof art.animate!=='function')return;
  animation?.cancel();dancing?.cancel();
  const frames=reduce.matches?[{filter:'none'},{filter:'brightness(1.6)'},{filter:'none'}]:motion[id];
  animation=art.animate(frames,{duration:reduce.matches?300:duration[id],easing:'ease-in-out'});
 });
 return button;
}
function mount(){
 for(const banner of menu.querySelectorAll('.page-banner-art:not([data-dog-ready])')){
  banner.append(dog('banner'));banner.dataset.dogReady='';
 }
}
mount();
const footer=document.getElementById('menuFooter');
if(footer) {
 footer.append(dog('background'));
 document.body.dataset.backgroundDogReady='';
}
if(!document.getElementById('campaignProfilesView')){
 const observer=new MutationObserver(()=>{
  if(!document.getElementById('campaignProfilesView'))return;
  mount();observer.disconnect();
 });
 observer.observe(menu,{childList:true});
}
