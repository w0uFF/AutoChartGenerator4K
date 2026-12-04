const LOOKAHEAD=1.6;
import {CAMPAIGN_REWARDS} from './campaign-rewards.js';
import {holdSpan,paintHold} from './hold-render.js';
import {paintHoldArt} from './skin-hold-art.js';
import {loadSkin,spriteSize,skinSpriteURL} from './skins.js';

const ARROW='arrow-neon';
const ARROW_COLORS=['#f287ee','#55d8fb','#dcf96a','#ffbb63'];
const FALLBACK={id:ARROW,colors:ARROW_COLORS,tap:[0,1,2,3],idle:[0,1,2,3],pressed:[0,1,2,3],
 noteScale:.75,noteAspect:1};
const hasAccuracy=value=>Number.isFinite(value)&&value>=0&&value<=100;
export const opponentAccuracy=value=>hasAccuracy(value)?value.toFixed(2)+'%':'—';
const official=new Map(CAMPAIGN_REWARDS.map(({id,role})=>[id,role]));
export function publicOpponentAppearance(appearance){
 const known=(id,role)=>official.get(id)===role?id:ARROW;
 return {notes:known(appearance?.notes,'notes'),hud:known(appearance?.hud,'hud')};
}
export function firstNote(notes,time){
 let first=0,last=notes.length;
 while(first<last){const mid=(first+last)>>>1;if(notes[mid].t<time)first=mid+1;else last=mid;}
 return first;
}
export function opponentSnapshot(engine,t,pressed,pulses,indexByNote,appearance){
 const notes=engine.notes;
 const judged=[];
 for(let i=firstNote(notes,t-.72);i<notes.length&&notes[i].t<=t+.22&&judged.length<48;i++){
  if(notes[i].state===1)judged.push(i);
 }
 return {t:Math.round(t*1000),score:engine.score,combo:engine.combo,accuracy:engine.accuracy,
  pressed:pressed.reduce((mask,down,lane)=>mask|(down?1<<lane:0),0),pulses,
  holds:engine.holds.map(note=>note?(indexByNote.get(note)??-1):-1),judged,...(appearance?{appearance:publicOpponentAppearance(appearance)}:{})};
}
export function validOpponentSnapshot(p){
 const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 return Boolean(p&&int(p.t,-10000,1810000)&&int(p.score,0,1000000)&&int(p.combo,0,1000000)&&int(p.pressed,0,15)&&int(p.pulses,0,15)
  &&(p.accuracy===undefined||hasAccuracy(p.accuracy))
  &&Array.isArray(p.holds)&&p.holds.length===4&&p.holds.every(i=>int(i,-1,1000000))
  &&Array.isArray(p.judged)&&p.judged.length<=48&&p.judged.every(i=>int(i,0,1000000)));
}
export function mountOpponentStage(root,chart,{getSkin=loadSkin,replay}={}){
 const board=root.querySelector('canvas'),ctx=board.getContext('2d',{alpha:true});
 const score=root.querySelector('[data-opponent-score]'),combo=root.querySelector('[data-opponent-combo]');
 const accuracy=root.querySelector('[data-opponent-accuracy]');
 const state=root.querySelector('[data-opponent-state]'),notes=replay?.engine.notes??chart.notes;
 let info=null,arrived=0,lastFrame=-Infinity,flashes=[-1,-1,-1,-1],closed=false,noteSkin=null;
 const desired={},generation={},retryAt={};
 const clearSkin=role=>{
  if(role==='notes'){noteSkin=null;delete root.dataset.noteSkin;}
  else{
   delete root.dataset.hudSkin;
   root.style.removeProperty('--opponent-score-art');root.style.removeProperty('--opponent-combo-art');
  }
 };
 function useSkin(role,id){
  const now=performance.now();
  if(desired[role]===id&&(!(retryAt[role]>=0)||now<retryAt[role]))return;
  retryAt[role]=-1;desired[role]=id;const version=Symbol();generation[role]=version;
  const apply=skin=>{
   if(closed||generation[role]!==version)return;
   if(role==='notes'){noteSkin=skin;root.dataset.noteSkin=skin.id;}
   else{
    root.dataset.hudSkin=skin.id;
    for(const kind of ['score','combo'])root.style.setProperty('--opponent-'+kind+'-art',`url("${skinSpriteURL(skin,skin.hud[kind])}")`);
   }
   lastFrame=-Infinity;
  };
  const current=()=>!closed&&generation[role]===version;
  return Promise.resolve().then(()=>getSkin(id)).then(skin=>{
   if(!skin||skin.native)throw Error('Missing opponent skin');
   apply(skin);
  }).catch(async()=>{
   if(!current())return;
   if(role==='notes'){noteSkin=FALLBACK;root.dataset.noteSkin=ARROW;}
   else clearSkin(role);
   if(id!==ARROW){
    try{const arrow=await getSkin(ARROW);if(arrow&&!arrow.native)apply(arrow);}catch{}
   }
   if(current())retryAt[role]=performance.now()+2400;
  });
 }
 function update(snapshot,stamp=performance.now()){
  if(closed||!validOpponentSnapshot(snapshot)||snapshot.t<((info?.t??-Infinity)-80))return;
  const appearance=publicOpponentAppearance(snapshot.appearance);
  useSkin('notes',appearance.notes);useSkin('hud',appearance.hud);
  info=snapshot;arrived=stamp;
  for(let l=0;l<4;l++)if(snapshot.pulses&(1<<l))flashes[l]=stamp+150;
  score.textContent=snapshot.score.toLocaleString();combo.textContent=String(snapshot.combo);if(accuracy)accuracy.textContent=opponentAccuracy(snapshot.accuracy);state.textContent='Live';
 }
 function draw(stamp,localTime){
  if(closed||!ctx||stamp-lastFrame<30)return;
  lastFrame=stamp;
  const width=board.clientWidth,height=board.clientHeight,dpr=Math.min(globalThis.devicePixelRatio||1,2);
  const turn=replay?.direction,side=turn==='left'||turn==='right';
  const w=side?height:width,h=side?width:height;
  if(!w||!h)return;
  const pxw=Math.round(width*dpr),pxh=Math.round(height*dpr);
  if(board.width!==pxw||board.height!==pxh){board.width=pxw;board.height=pxh;}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  if(turn==='up'){ctx.translate(0,height);ctx.scale(1,-1);}
  if(side){ctx.translate(width/2,height/2);ctx.rotate(turn==='left'?Math.PI/2:-Math.PI/2);ctx.translate(-w/2,-h/2);}
  const lw=w/4,line=h*.83,skin=noteSkin??FALLBACK;
  const [nw,nh]=spriteSize(skin,lw);
  if(replay){
   if(localTime>=0)replay.queue.advance(replay.engine,localTime+replay.offset/1000);
   replay.engine.events.length=0;
   score.textContent=replay.engine.score.toLocaleString();combo.textContent=String(replay.engine.combo);
   if(accuracy)accuracy.textContent=opponentAccuracy(replay.engine.accuracy);
  }
  const gap=info?(stamp-arrived)/1000:0;
  if(info&&gap>1.5)state.textContent='Waiting for update';
  const time=replay?Math.max(0,localTime)+(localTime>=0?replay.offset/1000:0):info?info.t/1000+Math.min(.35,Math.max(0,gap)):localTime;
  const lookahead=replay?.speed??LOOKAHEAD;
  const litLane=l=>replay?replay.queue.pressed[l]:Boolean((info?.pressed??0)&(1<<l))||stamp<flashes[l];
  const yFor=t=>line-(t-time)*line/lookahead;
  const drawSprite=(id,x,y,dim=false)=>{
   if(skin.sprites){ctx.drawImage(skin.sprites[id],x-nw/2,y-nh/2,nw,nh);return;}
   ctx.save();ctx.translate(x,y);ctx.rotate([-Math.PI/2,Math.PI,0,Math.PI/2][id]);ctx.scale(nw,nh);
   ctx.beginPath();ctx.moveTo(0,-.47);ctx.lineTo(.44,-.01);ctx.lineTo(.21,-.01);ctx.lineTo(.21,.41);
   ctx.lineTo(-.21,.41);ctx.lineTo(-.21,-.01);ctx.lineTo(-.44,-.01);ctx.closePath();
   ctx.globalAlpha=dim ? .48 : 1;ctx.lineWidth=.06;ctx.strokeStyle=skin.colors[id];ctx.fillStyle=dim?'#27202b':skin.colors[id];
   ctx.fill();ctx.stroke();ctx.restore();
  };
  for(let l=0;l<4;l++){
   const lit=litLane(l);
   ctx.fillStyle=lit?'#b7875c49':l%2?'#15101e50':'#100d173c';
   ctx.fillRect(l*lw,0,lw,h);
   ctx.fillStyle='#edd2a929';ctx.fillRect(l*lw,0,1,h);
  }
  ctx.fillStyle='#eed1ab7f';ctx.fillRect(0,line,w,1);
  for(let l=0;l<4;l++){
   const lit=litLane(l);
   drawSprite(lit?skin.pressed[l]:skin.idle[l],(l+.5)*lw,line,!lit);
  }
  const gone=new Set(info?.judged??[]),holds=replay?replay.engine.holds.map(n=>n?(replay.index.get(n)??-1):-1):info?.holds??[-1,-1,-1,-1],visible=[];
  function note(index,holding=false){
   const n=notes[index];if(!n||(replay?n.state===1:gone.has(index))||n.lane<0||n.lane>3)return;
   const lane=n.lane,x=(lane+.5)*lw,y=holding?line:yFor(n.t);
   if(y<-nh/2||y>line+nh/2||(holding&&n.end<time))return;
   const span=holdSpan(holding?{...n,state:2}:n,time,lookahead,line);
   if(span&&skin.hold){
    ctx.globalAlpha=holding?1:.82;
    paintHoldArt(ctx,span,x,nw*.53,skin.sprites[skin.hold.body[lane]],skin.sprites[skin.hold.tail[lane]]);
    ctx.globalAlpha=1;
   }else if(span)paintHold(ctx,span,x,nw*.42,skin.colors[lane]);
   visible.push({id:span&&skin.hold?skin.hold.head[lane]:skin.tap[lane],x,y});
  }
  for(const idx of holds)if(idx>=0)note(idx,true);
  for(let i=firstNote(notes,time-.10);i<notes.length&&notes[i].t<=time+lookahead+.05;i++){
   if(!holds.includes(i))note(i);
  }
  for(const {id,x,y} of visible)drawSprite(id,x,y);
 }
 state.textContent=replay?'Recorded play':'Waiting for opponent';
 score.textContent='—';combo.textContent='—';if(accuracy)accuracy.textContent='—';root.hidden=false;
 const appearance=publicOpponentAppearance(replay?.appearance);
 const ready=Promise.all([useSkin('notes',appearance.notes),useSkin('hud',appearance.hud)]);
 return {ready,update,draw,close(){closed=true;root.hidden=true;clearSkin('notes');clearSkin('hud');}};
}
