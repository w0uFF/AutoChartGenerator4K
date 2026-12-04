import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveSkinUpdater,replaySkinSnapshot} from '../src/live-skins.js';

const makeRun=()=>({skin:{id:'arrow-neon'},hudSkin:{id:'arrow-neon'},engine:{score:2750},clock:{position:17},holds:[null,{active:true}]});
const deferred=()=>{let resolve,reject;const promise=new Promise((ok,no)=>{resolve=ok;reject=no;});return {promise,resolve,reject};};
function harness(load=async id=>({id})){
 let current=makeRun();
 const run=current,states=[],updates=[];
 const update=createLiveSkinUpdater({load,current:r=>r===current&&!r.ended,apply:(r,next)=>{
  if(next.notes)r.skin=next.notes;
  if(next.hud)r.hudSkin=next.hud;
  updates.push(Object.keys(next));
 },onStatus:(_,kind,roles)=>states.push([kind,roles]),timeoutMs:40});
 return {run,states,updates,update,exit:()=>{current=null;}};
}

test('updates cosmetic roles independently without changing clock, judge or holds',async()=>{
 const {run,update,updates}=harness();
 const {clock,engine,holds}=run;
 await update(run,{notes:'classic-bars',hud:'arrow-neon'});
 assert.deepEqual(updates,[['notes']]);
 assert.equal(run.skin.id,'classic-bars');
 assert.equal(run.hudSkin.id,'arrow-neon');
 await update(run,{notes:'classic-bars',hud:'vinyl-gold'});
 assert.deepEqual(updates,[['notes'],['hud']]);
 assert.equal(run.hudSkin.id,'vinyl-gold');
 assert.equal(run.clock,clock);assert.equal(run.engine,engine);assert.equal(run.holds,holds);
});

test('out-of-order responses, reverted choices and exited sessions cannot restore a stale skin',async()=>{
 const first=deferred(),second=deferred(),third=deferred();
 const {run,update,updates,exit,states}=harness(id=>({first,second,third}[id].promise));
 const a=update(run,{notes:'first'});const b=update(run,{notes:'second'});
 second.resolve({id:'second'});await b;first.resolve({id:'first'});await a;
 assert.equal(run.skin.id,'second');
 assert.deepEqual(updates,[['notes']]);
 const c=update(run,{notes:'third'});
 await update(run,{notes:'second'});
 assert.equal(states.at(-1)[0],'ready');
 const d=update(run,{notes:'third'});exit();third.resolve({id:'third'});await Promise.all([c,d]);
 assert.equal(run.skin.id,'second');
 assert.deepEqual(updates,[['notes']]);
});

test('live capture and replay defer skin updates without loading, and failures don’t block the other role',async()=>{
 const {run,update,states}=harness(id=>id==='denied'?Promise.reject(Error('Unavailable')):Promise.resolve({id}));
 run.autoVideo=true;
 await update(run,{notes:'classic-bars',hud:'vinyl-gold'});assert.equal(states.at(-1)[0],'deferred');
 assert.equal(run.skin.id,'arrow-neon');
 run.autoVideo=false;run.replay={};
 await update(run,{notes:'classic-bars',hud:'vinyl-gold'});assert.equal(states.at(-1)[0],'deferred');
 run.replay=null;run.online={};
 await update(run,{hud:'vinyl-gold'});assert.equal(states.at(-1)[0],'ready');
 assert.equal(run.hudSkin.id,'vinyl-gold');
 run.online=null;
 await update(run,{notes:'denied',hud:'original'});
 assert.equal(run.skin.id,'arrow-neon');assert.equal(run.hudSkin.id,'original');
 assert.deepEqual(states.at(-1),['error',['notes']]);
});

test('single-appearance replays keep original skins without mutating saved appearance',()=>{
 const appearance={notes:'classic-bars',hud:'vinyl-gold',direction:'left'};
 assert.deepEqual(replaySkinSnapshot(appearance,{notes:'arrow-neon',hud:'original'}),{notes:'arrow-neon',hud:'original',direction:'left'});
 assert.equal(appearance.hud,'vinyl-gold');
});
