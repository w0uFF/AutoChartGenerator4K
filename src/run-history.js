import {gameplayModifier} from './gameplay-modifiers.js';
import {normalizeReplayAppearance} from './replay-appearance.js';
import {normalizeNickname,playerName} from './player-profile.js';
import {normalizeKeyBindings} from './bindings.js';
import {sanitizeReplayEvents} from './run-replay.js';
export const RUN_HISTORY_KEY='pulse-four-run-history-v1:'+new URL('../',import.meta.url).pathname;
export const MAX_RUNS=160;
const MAX_CHARS=900000, DIFFICULTIES=['easy','normal','hard','expert'];
const DEFAULT_SETTINGS={speed:1.55,offset:0};
let sessionFallback=[];
const trim=(v,n)=>typeof v==='string'?v.slice(0,n).trim():'';
const label=s=>s?s[0].toUpperCase()+s.slice(1):'—';
const clamp=(v,lo,hi,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):fallback;
const makeId=()=>globalThis.crypto?.randomUUID?.()??`run-${Date.now()}-${Math.random().toString(36).slice(2,12)}`;
const keysAreValid=keys=>Array.isArray(keys)&&keys.length===4&&new Set(keys).size===4&&keys.every(k=>typeof k==='string'&&/^(Key[A-Z]|Digit[0-9]|Arrow(Left|Right|Up|Down))$/.test(k));

function normalize(raw,{isNew=false,legacy=false}={}){
 if(!raw||typeof raw!=='object')return null;
 const trackId=trim(raw.trackId,512),difficulty=trim(raw.difficulty??raw.diff,32),title=trim(raw.title,200)||trim(trackId,200)||'Unknown song';
 const modifier=gameplayModifier(raw.settings?.modifier);
 const score=clamp(raw.score,0,modifier==='strict-timing'?1030000:1000000,NaN),accuracy=clamp(raw.accuracy,0,100,NaN);
 const timestamp=raw.date==null?(isNew?Date.now():NaN):new Date(raw.date).getTime();
 if(!trackId||!difficulty||!Number.isFinite(timestamp)||!Number.isFinite(score)||!Number.isFinite(accuracy))return null;
 const date=new Date(timestamp).toISOString();
 const mode=['campaign','free','multiplayer'].includes(raw.mode)?raw.mode:'';
 const fingerprint=trim(raw.fingerprint,96),chartVersion=trim(raw.chartVersion,128);
 const settings={...(modifier==='standard'?{}:{modifier}),speed:clamp(raw.settings?.speed,.5,3,DEFAULT_SETTINGS.speed),offset:clamp(raw.settings?.offset,-250,250,DEFAULT_SETTINGS.offset)};
 if(keysAreValid(raw.settings?.keys)){
  const bindings=normalizeKeyBindings(raw.settings.keys,raw.settings.altKeys);
  settings.keys=bindings.keys;
  if(bindings.altKeys.some(Boolean))settings.altKeys=bindings.altKeys;
 }
 const events=legacy||!fingerprint?null:sanitizeReplayEvents(raw.events);
 const appearance=legacy?null:normalizeReplayAppearance(raw.appearance);
 const id=trim(raw.historyId??raw.runId??raw.id,128)||(legacy?`old|${trackId}|${difficulty}|${date}|${score}|${accuracy}`:makeId());
 return {id,trackId,title,difficulty,...(trim(raw.difficultyLabel,100)?{difficultyLabel:trim(raw.difficultyLabel,100)}:{}),mode,date,nickname:normalizeNickname(raw.nickname),score:Math.round(score),accuracy,
  titleStyle:raw.titleStyle===1?1:0,maxCombo:Math.round(clamp(raw.maxCombo,0,1000000,0)),chartVersion,fingerprint,settings,events,...(Number.isFinite(raw.rawScore)?{rawScore:Math.round(clamp(raw.rawScore,0,1000000,0))}:{}),
  useRecordedAdvance:raw.useRecordedAdvance===true,...(appearance?{appearance}:{})};
}

function fromStore(storage){
 try{
  const raw=JSON.parse((storage??globalThis.localStorage)?.getItem(RUN_HISTORY_KEY)||'[]');
  return Array.isArray(raw)?raw.slice(0,MAX_RUNS).map(x=>normalize(x)).filter(Boolean):[];
 }catch{return [];}
}

function sorted(entries){return [...entries].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));}
const signature=r=>JSON.stringify([r.trackId,r.difficulty,r.date,r.score,r.accuracy]);

export function readRunHistory(legacy=[],{storage}={}){
 const saved=sorted([...sessionFallback,...fromStore(storage)]);
 const seenIds=new Set(),seenScores=new Set(),entries=[];
 for(const r of saved){
  if(seenIds.has(r.id))continue;
  seenIds.add(r.id);seenScores.add(signature(r));entries.push(r);
 }
 for(const raw of Array.isArray(legacy)?legacy:[]){
  const r=normalize(raw,{legacy:true});
  if(!r||seenIds.has(r.id)||seenScores.has(signature(r)))continue;
  seenIds.add(r.id);seenScores.add(signature(r));entries.push(r);
 }
 return sorted(entries).slice(0,MAX_RUNS);
}

function dropOldestReplay(rows){
 for(let i=rows.length-1;i>=0;i--)if(Array.isArray(rows[i].events)){
  rows[i]={...rows[i],events:null};return true;
 }
 return false;
}
export function saveRun(raw,{storage}={}){
 const run=normalize(raw,{isNew:true});
 if(!run)throw Error('Run summary is incomplete.');
 const rows=sorted([run,...readRunHistory([],{storage}).filter(r=>r.id!==run.id)]).slice(0,MAX_RUNS);
 let payload=JSON.stringify(rows);
 while(payload.length>MAX_CHARS&&dropOldestReplay(rows))payload=JSON.stringify(rows);
 try{
  const target=storage??globalThis.localStorage;
  if(!target)throw Error('Storage unavailable.');
  for(;;){
   try{target.setItem(RUN_HISTORY_KEY,payload);break;}
   catch(e){if(!dropOldestReplay(rows))throw e;payload=JSON.stringify(rows);}
  }
  sessionFallback=[];
  return {run:rows.find(r=>r.id===run.id)??run,stored:rows.some(r=>r.id===run.id),replayStored:rows.some(r=>r.id===run.id&&Array.isArray(r.events))};
 }catch{
  sessionFallback=rows;return {run:rows.find(r=>r.id===run.id)??run,stored:false,replayStored:false};
 }
}

export function renderRunHistory(host,{entries=readRunHistory(),onWatch,onExport,onDownload,hasVideo=()=>false,hasReplay:hasStoredReplay=run=>Array.isArray(run.events),canWatch=()=>true,renderCover}={}){
 const previousSearch=host.querySelector?.('[data-history-search]')?.value??'';
 const previousDiff=host.querySelector?.('[data-history-diff]')?.value??'';
 const doc=host.ownerDocument??document;
 const el=(tag,cls,text)=>{
  const e=doc.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;
 };
 const controls=el('div','run-history-controls');
 const search=el('input');search.type='search';search.placeholder='Search songs';search.setAttribute('aria-label','Filter run history by song');search.value=previousSearch;search.dataset.historySearch='';
 const diff=el('select');diff.setAttribute('aria-label','Filter run history by difficulty');diff.dataset.historyDiff='';
 for(const value of ['',...DIFFICULTIES]){const opt=el('option','',value?label(value):'All difficulties');opt.value=value;diff.append(opt);}
 diff.value=previousDiff;controls.append(search,diff);
 const summary=el('p','muted run-history-summary');summary.setAttribute('aria-live','polite');
 const list=el('ol','run-history-list');
 const filtered=sorted(entries);
 host.replaceChildren(controls,summary,list);
 const fmtNumber=new Intl.NumberFormat(undefined),fmtDate=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
 const redraw=()=>{
  const q=search.value.trim().toLocaleLowerCase();
  const shown=filtered.filter(r=>(!q||r.title.toLocaleLowerCase().includes(q))&&(!diff.value||r.difficulty===diff.value));
  summary.textContent=shown.length?`${shown.length} ${shown.length===1?'run':'runs'} · newest first`:filtered.length?'No runs match these filters.':'No completed runs yet.';
  list.replaceChildren();
  for(const run of shown){
   const item=el('li','run-history-card');
   const identity=el('div','run-history-identity');
   const cover=el('div','run-history-cover');
   cover.setAttribute('aria-hidden','true');
   const wave=el('span','run-history-cover-wave');
   for(let i=0;i<5;i++)wave.append(el('i'));
   cover.append(wave);
   renderCover?.(cover,run);
   const detail=el('div','run-history-detail');
   const title=el('h3','run-history-title',run.title);
   const meta=el('div','run-history-meta');
   const badge=el('span','run-history-difficulty',run.difficultyLabel||label(run.difficulty));
   badge.dataset.difficulty=run.difficulty;
   meta.append(badge);
   if(run.mode)meta.append(el('span','run-history-mode',run.mode==='free'?'Free Play':run.mode==='multiplayer'?'Multiplayer · 1v1':'Campaign'));
   const credits=el('div','run-history-credits');
   const player=el('span','run-history-player',playerName(run.nickname));
   const playedBy=el('span','run-history-played-by','Played by ');
   playedBy.append(player);
   const time=el('time','run-history-time',fmtDate.format(new Date(run.date)));time.dateTime=run.date;
   credits.append(playedBy,time);
   detail.append(title,meta,credits);
   identity.append(cover,detail);
   const stats=el('dl','run-history-stats');
   for(const [name,value] of [['Score',fmtNumber.format(run.score)],['Accuracy',run.accuracy.toFixed(2)+'%'],['Combo',fmtNumber.format(run.maxCombo)]]){
    const metric=el('div','run-history-metric');
    metric.append(el('dt','',name),el('dd','',value));stats.append(metric);
   }
   const action=el('button','secondary run-history-watch','Watch replay');action.type='button';
   const hasReplay=hasStoredReplay(run)&&typeof onWatch==='function';
   const available=hasReplay&&canWatch(run);
   action.disabled=!available;
   const reason=!hasReplay?'No replay saved for this run.':!available?'The original audio or chart is unavailable.':'';
   const actionBox=el('div','run-history-action');
   actionBox.append(action);
   if(available&&typeof onExport==='function'){
    const exportButton=el('button','secondary run-history-export','Export video');exportButton.type='button';
    exportButton.addEventListener('click',()=>onExport(run));actionBox.append(exportButton);
   }
   if(hasVideo(run)&&typeof onDownload==='function'){
    const download=el('button','secondary run-history-export run-history-download','Download video');download.type='button';
    download.addEventListener('click',()=>onDownload(run));actionBox.append(download);
   }
   if(reason){const notice=el('small','run-history-unavailable',reason);actionBox.append(notice);action.title=reason;}
   if(available)action.addEventListener('click',()=>onWatch(run));
   item.append(identity,stats,actionBox);list.append(item);
  }
 };
 search.addEventListener('input',redraw);diff.addEventListener('change',redraw);redraw();
}
