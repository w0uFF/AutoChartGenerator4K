import {phrasePatternPreferences} from "./phrase-patterns.mjs";

export const DIFFICULTIES=Object.freeze({
  easy:{label:"Easy",spacing:.49,window:.150,perfect:.066,threshold:.66,grid:1,bodyBias:.48},
  normal:{label:"Normal",spacing:.36,window:.123,perfect:.050,threshold:.49,grid:1,bodyBias:.38},
  hard:{label:"Hard",spacing:.30,window:.104,perfect:.040,threshold:.44,grid:2,bodyBias:.22},
  expert:{label:"Expert",spacing:.27,window:.085,perfect:.034,threshold:.36,grid:2,bodyBias:.14}
});
export const ACTIONS=Object.freeze({
  jump:{lock:.36,key:"Space",label:"Jump"},
  slide:{lock:.27,key:"ArrowDown",label:"Slide"},
  paw:{lock:.20,key:"KeyF",label:"Paw"}
});
export const CHART_VERSION=4;
export const HELD_OBSTACLES=Object.freeze({
  jump:Object.freeze({kind:"pit",label:"Wide gap"}),
  slide:Object.freeze({kind:"duct",label:"Low duct"}),
  paw:Object.freeze({kind:"cart",label:"Push cart"})
});
export const holdObstacle=note=>note?.hold>0&&!note.connector?HELD_OBSTACLES[note.action]:null;
export const VARIANTS=Object.freeze({
  jump:["gate","double-gate","gap"],
  slide:["beam","canopy","tunnel"],
  paw:["crate","stack","barricade"]
});
export const TURN_RADIUS=.57;
export const CONNECTORS=Object.freeze({
  stairs:{label:"Stairs",action:"jump"},
  ladder:{label:"Ladder",action:"paw"},
  zipline:{label:"Zipline",action:"paw"}
});
export const connectorRadius=point=>point?.span?point.span/2:TURN_RADIUS;
const families=["jump","slide","paw"];
const round=value=>Math.round(value*1000)/1000;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const finite=value=>Number.isFinite(value);

const distanceTo=(t,period,phase)=>Math.abs(t-phase-Math.round((t-phase)/period)*period);

function pulseAt(analysis,t){
  const local=analysis.sections?.[Math.floor(t/8)];
  const source=local?.confidence>=.15?local:analysis;
  return {beat:clamp(finite(source.period)?source.period:.5,.29,.88),phase:finite(source.phase)?source.phase:0,
    trusted:finite(source.phase)&&source.confidence>=.15};
}

function candidatePeaks(analysis,cfg,duration){
  const source=(Array.isArray(analysis.peaks)?analysis.peaks:[]).filter(p=>
    finite(p?.t)&&p.t>=.55&&p.t<=duration-.19&&finite(p?.s)&&p.s>0).sort((a,b)=>a.t-b.t);
  const local=Array.from({length:Math.ceil(duration/4)},()=>[]);
  for(const p of source)local[Math.min(local.length-1,Math.floor(p.t/4))].push(Math.log1p(p.s));
  const baseline=local.map(values=>values.sort((a,b)=>a-b)[Math.floor(values.length*.67)]??1);
  const slot=new Map(),unmetered=[];
  for(const p of source){
    const metric=pulseAt(analysis,p.t),grain=metric.beat/cfg.grid;
    const index=Math.round((p.t-metric.phase)/grain),beatIndex=Math.round((p.t-metric.phase)/metric.beat);
    const error=distanceTo(p.t,grain,metric.phase),whole=distanceTo(p.t,metric.beat,metric.phase)<=.052;
    const strength=Math.log1p(p.s),barBaseline=baseline[Math.min(baseline.length-1,Math.floor(p.t/4))];
    const relative=strength/Math.max(.7,barBaseline);
    const weight=strength*.54+relative*.61+cfg.bodyBias*(p.band<=1?1:.24);
    if(strength<cfg.threshold||relative<.48)continue;
    const sounding={t:p.t,band:p.band??2,beat:metric.beat,strength,relative,score:weight};
    if(!metric.trusted){
      if(relative>=.85||strength>=1.5)unmetered.push({...sounding,gap:Math.max(cfg.spacing,.52)});
      continue;
    }
    const tolerance=Math.min(.076,grain*.25);
    if(error>tolerance){
      if(cfg.grid>1&&relative>1.61&&strength>1.25)unmetered.push({...sounding,score:weight-.48,gap:cfg.spacing});
      continue;
    }
    const merit=weight+(whole?.63:.09)-.66*error/tolerance;
    const zone=Math.floor(p.t/8),key=zone+":"+index;
    const existing=slot.get(key);
    const next={...sounding,score:merit,whole,beatIndex,zone,gap:cfg.spacing};
    if(!existing||merit>existing.score)slot.set(key,next);
  }
  const inMeter=[...slot.values()];
  if(cfg===DIFFICULTIES.easy){
    const votes=new Map();
    for(const p of inMeter){
      const count=votes.get(p.zone)??[0,0];
      count[Math.abs(p.beatIndex)%2]+=p.score;
      votes.set(p.zone,count);
    }
    for(const p of inMeter){
      const vote=votes.get(p.zone),parity=vote[0]>=vote[1]?0:1;
      p.gap=Math.max(cfg.spacing,p.beat*1.52);
      if(Math.abs(p.beatIndex)%2!==parity)p.score-=1.1;
    }
  }
  if(cfg===DIFFICULTIES.normal){
    const groups=new Map();
    const sorted=baseline.filter(a=>a>0).sort((a,b)=>a-b),mid=sorted[Math.floor(sorted.length/2)]??1;
    for(const peak of inMeter){
      const key=peak.zone+":"+Math.floor(peak.beatIndex/4);
      const group=groups.get(key)??[];
      group.push(peak);groups.set(key,group);
    }
    const phrased=[];
    for(const group of groups.values()){
      const at=Math.floor(group[0].t/4),quiet=baseline[at]<mid*.86;
      const allStrong=group.length===4&&group.every(p=>p.relative>=1.13);
      const limit=quiet?2:allStrong?4:3;
      group.sort((a,b)=>(b.score+(b.band<=1?.16:0))-(a.score+(a.band<=1?.16:0))||a.t-b.t);
      phrased.push(...group.slice(0,limit));
    }
    return [...phrased,...unmetered].sort((a,b)=>a.t-b.t);
  }
  return [...inMeter,...unmetered].sort((a,b)=>a.t-b.t);
}

function supportedHolds(analysis,candidates,duration){
  const peaks=Array.isArray(analysis.peaks)?analysis.peaks:[];
  const set=[];
  for(const span of analysis.sustains??[]){
    if(!finite(span?.t)||!finite(span.end)||span.t<.85||span.end>duration-.23||span.end-span.t<.61||
       span.confidence<.34||span.prominence<.10)continue;
    const onset=peaks.find(p=>Math.abs(p.t-span.t)<=.038);
    if(!onset)continue;
    const local=candidates.find(p=>Math.abs(p.t-span.t)<.047);
    const score=span.confidence+span.prominence*.83+Math.min(3,Math.log1p(onset.s))*.22;
    const metric=pulseAt(analysis,span.t);
    const onBeat=!metric.trusted||distanceTo(span.t,metric.beat,metric.phase)<=.086;
    if(!local&&!onBeat&&score<1.10)continue;
    const end=span.end,hold=round(end-span.t);
    if(hold>2.65)continue;
    set.push({t:round(span.t),end:round(end),hold,score,band:onset.band??2,
      phrase:(onBeat||score>=1.40&&onset.s>=5)&&hold>=1.40&&hold<=2.40&&(score>=.86||local?.relative>=1.17)});
  }
  return set.sort((a,b)=>a.t-b.t);
}

function routeFrom(sustains,duration){
  const route=[{t:0,dir:1,level:0}],notes=[];
  const candidates=sustains.filter(x=>x.phrase&&x.t>8&&x.end<duration-4);
  for(let i=0;i<candidates.length;i++){
    let next=candidates[i];
    if(next.t-(notes.at(-1)?.t??0)<11)continue;
    const from=next.t;
    let j=i;
    while(j+1<candidates.length&&candidates[j+1].t-from<4.2){
      const option=candidates[++j];
      if(option.score>next.score+.10)next=option;
    }
    i=j;
    const previous=route.at(-1),at=route.length;
    const level=at%4===0?0:at%4===1?1:at%4===2?2:1;
    const connector=level<previous.level?"zipline":previous.connector==="stairs"?"ladder":"stairs";
    const center=round(next.t+next.hold/2);
    route.push({t:center,level,dir:-previous.dir,connector,span:next.hold});
    notes.push({t:next.t,hold:next.hold,connector,transition:center,action:CONNECTORS[connector].action});
  }
  return {route,notes};
}

function audioHolds(sustains,stageNotes,cfg){
  const holds=[...stageNotes];
  let recent=-Infinity,lastAction=null,lastEnd=0;
  const minGap=cfg===DIFFICULTIES.easy?8:5.8;
  const counts={jump:0,slide:0,paw:0};
  for(let i=0;i<sustains.length;i++){
    let s=sustains[i];
    if(s.t-recent<minGap||s.t<lastEnd+1.6||s.score<.81)continue;
    const overlap=x=>stageNotes.some(y=>x.t<y.t+y.hold+.54&&x.end>y.t-.55);
    if(overlap(s))continue;
    const from=s.t;let j=i;
    while(j+1<sustains.length&&sustains[j+1].t-from<1.45){
      const next=sustains[++j];
      if(!overlap(next)&&next.score>s.score+.10)s=next;
    }
    i=j;
    const signalAction=s.band<2?"jump":s.band>2?"paw":"slide";
    const minCount=Math.min(...Object.values(counts));
    const action=[signalAction,...families].find(a=>a!==lastAction&&counts[a]<=minCount+1)??signalAction;
    holds.push({t:s.t,hold:s.hold,action});
    counts[action]++;recent=s.t;lastEnd=s.end;lastAction=action;
  }
  return holds.sort((a,b)=>a.t-b.t);
}

const compactAlternatives={"double-gate":"gate",tunnel:"beam",barricade:"crate"};
const motionSpacing=(action,cfg)=>Math.max(cfg.spacing,ACTIONS[action].lock+.06);
function fitCloseObstacles(obstacles,cfg){
  for(let i=1;i<obstacles.length;i++){
    const a=obstacles[i-1],b=obstacles[i],gap=b.t-a.t;
    if(a.hold||b.connector||gap>Math.max(.79,cfg.spacing+.10)||a.action===b.action)continue;
    a.variant=compactAlternatives[a.variant]??a.variant;
    if(gap<.65&&a.variant==="gap"&&b.action==="slide")a.variant="gate";
    if(gap<.55&&a.variant==="canopy"&&b.action==="jump")a.variant="beam";
    if(!b.hold)b.chain=true;
  }
}

function tapAnchors(candidates,holds,cfg){
  const pool=candidates.filter(p=>p.score>0&&holds.every(h=>{
    const lead=h.connector ? .36 : .25;
    const tail=h.connector ? .46 : .23;
    return !(p.t>h.t-lead&&p.t<h.t+h.hold+tail);
  }));
  const total=new Float64Array(pool.length+1),take=new Uint8Array(pool.length),prev=new Int32Array(pool.length);
  for(let i=0;i<pool.length;i++){
    const row=pool[i];
    let j=i;
    while(j>0&&row.t-pool[j-1].t<Math.max(row.gap,pool[j-1].gap)-.0001)j--;
    const yes=total[j]+row.score;
    if(yes>total[i]+1e-8){prev[i]=j;take[i]=1;total[i+1]=yes;}
    else total[i+1]=total[i];
  }
  const chosen=[];
  for(let i=pool.length-1;i>=0;)if(take[i]){chosen.push(pool[i]);i=prev[i]-1;}else i--;
  return chosen.reverse();
}

const MAX_REPEAT=5;
const safeChange={
  jump:{jump:.42,slide:.51,paw:.42},
  slide:{jump:.46,slide:.33,paw:.33},
  paw:{jump:.29,slide:.29,paw:.26}
};
const compact={jump:"gate",slide:"beam",paw:"crate"};
function canFollow(previous,next,cfg){
  if(!previous||!next)return true;
  const gap=previous.hold?previous.hold+.22:safeChange[previous.action][next.action];
  return next.t-previous.t+1e-6>=Math.max(cfg.spacing,gap);
}
function adjacentRun(notes,index,action){
  let count=0;
  for(let i=index-1;i>=0&&notes[i].action===action;i--)count++;
  for(let i=index+1;i<notes.length&&notes[i].action===action;i++)count++;
  return count;
}
export function capRepeatedActions(notes,cfg,analysis){
  const accents=new Map((analysis.peaks??[]).map(peak=>[round(peak.t),peak]));
  for(let i=MAX_REPEAT;i<notes.length;i++){
    const same=notes[i].action,first=i-MAX_REPEAT;
    if(notes.slice(first,i).some(row=>row.action!==same))continue;
    let repaired=false;
    for(let includeHolds=0;includeHolds<=1&&!repaired;includeHolds++)for(let j=i;j>=first&&!repaired;j--){
      const row=notes[j];
      if(row.connector||row.hold&&!includeHolds)continue;
      const band=accents.get(row.t)?.band;
      const tone=band===undefined?null:band<=1?"jump":band>=3?"paw":"slide";
      for(const action of new Set(tone?[tone,...families]:families)){
        if(action===same||adjacentRun(notes,j,action)>=MAX_REPEAT)continue;
        const candidate={...row,action,...!row.hold&&{variant:compact[action]}};
        if(!canFollow(notes[j-1],candidate,cfg)||!canFollow(candidate,notes[j+1],cfg))continue;
        notes[j]=candidate;repaired=true;break;
      }
    }
    if(!repaired){
      const disposable=notes.slice(first,i+1).map((row,offset)=>({row,index:first+offset}))
        .filter(({row})=>!row.hold&&!row.connector)
        .sort((a,b)=>(accents.get(a.row.t)?.s??1)-(accents.get(b.row.t)?.s??1)||b.index-a.index);
      if(disposable.length){notes.splice(disposable[0].index,1);i=Math.max(MAX_REPEAT-1,first-1);}
    }
  }
  return notes;
}

const VARIETY_VERSION=1;
const phraseGap=1.35;
const varietyBeam=14;
function varietyOptions(row, index) {
  if(row.hold||row.connector)return [row];
  const turn=(Math.round(row.t*32)+index)%families.length;
  const alternatives=[...families.slice(turn),...families.slice(0,turn)].filter(action=>action!==row.action);
  return [row,...alternatives.map(action=>({...row,action,variant:compact[action]}))];
}
function varietyStates(notes,cfg,analysis){
  const accents=new Map((analysis?.peaks??[]).map(peak=>[round(peak.t),peak]));
  const preference=analysis&&phrasePatternPreferences(notes,{
    difficulty:Object.keys(DIFFICULTIES).find(level=>DIFFICULTIES[level]===cfg),
    accentAt:t=>accents.get(round(t)),
    beatAt:t=>pulseAt(analysis,t).beat
  });
  let candidates=[{index:-1,note:null,run:0,streak:0,recent:"",cost:0,back:null}];
  for(let i=0;i<notes.length;i++){
    const row=notes[i],options=varietyOptions(row,i),states=new Map(),mode=preference?.get(row.t);
    const retain=(key,state)=>{
      if(!states.has(key)||states.get(key).cost>state.cost)states.set(key,state);
    };
    for(const previous of candidates){
      const gap=previous.note?row.t-previous.note.t:Infinity;
      const phraseContinues=gap<phraseGap;
      const repeated=!row.hold&&!row.connector&&(previous.note?.action===row.action||notes[i+1]?.action===row.action);
      if(repeated)retain(previous.index+"|"+previous.recent+"|"+previous.streak,{...previous,cost:previous.cost+3.7+(accents.get(row.t)?.s??1)*.35});
      for(let j=0;j<options.length;j++){
        const note=options[j],kept=note===row;
        if(previous.note&&!(previous.note===notes[i-1]&&kept)&&!canFollow(previous.note,note,cfg))continue;
        if(!kept&&notes[i+1]&&(notes[i+1].hold||notes[i+1].connector)&&!canFollow(note,notes[i+1],cfg))continue;
        const id=String(families.indexOf(note.action));
        const recent=(phraseContinues?previous.recent:"").slice(-4)+id;
        const run=phraseContinues&&previous.note?.action===note.action?previous.run+1:1;
        const streak=previous.note?.action===note.action?previous.streak+1:1;
        const dense=gap<Math.max(.60,cfg.spacing*1.35);
        const matching=recent.split(id).length-1;
        const penalty=(run>=4?14+(run-4)*5:run===3&&dense?.64:0)+(recent.length===5&&matching>=4&&dense?1.35:0)+(streak>=6?10+(streak-6)*5:0);
        const shapeCost=mode&&note.action!==mode.action?(mode.accent?1.4:1.0):0;
        const strength=accents.get(row.t)?.s??1;
        const changeCost=kept?0:(mode?.action===note.action?0.34+j*.012+Math.min(4,strength)*.1:1.04+j*.012+strength*.1);
        const cost=previous.cost+penalty+shapeCost+changeCost;
        retain(i+"|"+recent+"|"+streak,{index:i,note,run,streak,recent,cost,back:previous});
      }
    }
    const next=[...states.values()].sort((a,b)=>a.cost-b.cost||b.index-a.index).slice(0,varietyBeam);
    if(!next.length)return notes;
    candidates=next;
  }
  const picked=[];
  for(let state=candidates[0];state?.note;state=state.back)picked.push(state.note);
  return picked.reverse();
}

export function varyRunChart(chart,analysis){
  if(chart?.variety===VARIETY_VERSION)return assertRunChart(chart);
  assertRunChart(chart);
  if(chart.version!==CHART_VERSION)return chart;
  const cfg=DIFFICULTIES[chart.difficulty];
  const selected=varietyStates(chart.obstacles,cfg,analysis);
  if(selected.length<3)return chart;
  const obstacles=selected.map(note=>{
    if(note.hold||note.connector)return note;
    const {chain,...tap}=note;
    return tap;
  });
  fitCloseObstacles(obstacles,cfg);
  return assertRunChart({...chart,variety:VARIETY_VERSION,obstacles});
}

export function mixTapPhrases(chart,analysis){
  const cfg=DIFFICULTIES[chart.difficulty];
  const notes=[...chart.obstacles];
  const peaks=new Map((analysis.peaks??[]).map(peak=>[round(peak.t),peak]));
  const size=chart.difficulty==="easy"?7:6;
  let start=0;
  let changed=false;
  const mixed=(first,last,replace=-1,action="")=>new Set(notes.slice(first,last+1).map((row,offset)=>first+offset===replace?action:row.action)).size;
  for(let i=0;i<notes.length;i++){
    const row=notes[i],previous=notes[i-1];
    if(row.hold||row.connector){start=i+1;continue;}
    if(previous&&row.t-previous.t>Math.max(.82,pulseAt(analysis,row.t).beat*1.65))start=i;
    const first=i-size+1;
    if(first<start||mixed(first,i)!==2)continue;
    const missing=families.find(action=>!notes.slice(first,i+1).some(note=>note.action===action));
    let best=null;
    for(let j=first+1;j<=i;j++){
      const before=notes[j-1],source=notes[j],after=notes[j+1];
      if(source.hold||source.connector||adjacentRun(notes,j,missing)>=3)continue;
      const note={...source,action:missing,variant:compact[missing]};
      if(mixed(first,i,j,missing)!==3||!canFollow(before,note,cfg)||!canFollow(note,after,cfg))continue;
      const peak=peaks.get(source.t);
      if(!peak)continue;
      const tone=peak.band<=1?"jump":peak.band>=3?"paw":"slide";
      let score=tone===missing?2.8:tone===source.action?-.40:0;
      const strong=peak.s??1;
      score-=Math.min(7,strong)*(tone===missing?0:.18);
      if(before.action===after?.action&&tone!==missing)score-=.20;
      score+=(j-first)*.12;
      if(j>=first+2&&mixed(Math.max(start,first-1),i-1,j,missing)===3)score+=.16;
      if(!best||score>best.score)best={j,note,score};
    }
    if(!best)continue;
    notes[best.j]=best.note;
    changed=true;
  }
  if(!changed)return chart;
  const obstacles=notes.map(note=>{
    if(note.hold||note.connector)return note;
    const {chain,...tap}=note;
    return tap;
  });
  fitCloseObstacles(obstacles,cfg);
  return assertRunChart({...chart,obstacles});
}

export function buildRunChart(analysis,difficulty){
  const cfg=DIFFICULTIES[difficulty];
  const duration=round(analysis?.duration);
  if(!cfg||!finite(duration)||duration<6)throw Error("Choose a song at least six seconds long.");
  const candidates=candidatePeaks(analysis,cfg,duration);
  const sustains=supportedHolds(analysis,candidates,duration);
  const {route,notes}=routeFrom(sustains,duration);
  const holds=audioHolds(sustains,notes,cfg);
  const timeline=[...tapAnchors(candidates,holds,cfg),...holds].sort((a,b)=>a.t-b.t);
  const obstacles=[],variants={jump:0,slide:0,paw:0};
  for(let i=0;i<timeline.length;i++){
    const row=timeline[i],t=round(row.t),next=timeline[i+1],previous=obstacles.at(-1);
    if(row.hold){
      obstacles.push({t,action:row.action,hold:row.hold,...row.connector&&{connector:row.connector,transition:row.transition}});
      continue;
    }
    if(previous&&t-previous.t+1e-6<Math.max(motionSpacing(previous.action,cfg),previous.hold?previous.hold+.22:0))continue;
    const nextGap=(next?round(next.t):Infinity)-t;
    const byTone=row.band<=1?"jump":row.band>=3?"paw":"slide";
    const candidates=[byTone,...families].filter(action=>nextGap+1e-6>=motionSpacing(action,cfg));
    if(!candidates.length)continue;
    const close=previous&&t-previous.t<(row.beat??.5)*.8;
    const action=close&&candidates[0]===previous.action?candidates.find(a=>a!==previous.action)??candidates[0]:candidates[0];
    const profiles=VARIANTS[action],variant=profiles[variants[action]++%profiles.length];
    obstacles.push({t,action,variant});
  }
  if(obstacles.length<3)throw Error("Not enough clear rhythmic accents for a WuffRun chart.");
  return mixTapPhrases(varyRunChart({version:CHART_VERSION,difficulty,duration,route,obstacles},analysis),analysis);
}

export function assertRunChart(chart){
  const cfg=DIFFICULTIES[chart?.difficulty];
  if(!cfg||![1,2,3,CHART_VERSION].includes(chart.version)||!finite(chart.duration)||chart.duration<6||
     !Array.isArray(chart.obstacles)||chart.obstacles.length<3||chart.obstacles.length>10000)throw Error("Invalid WuffRun chart.");
  const route=chart.route??[{t:0,dir:1,level:0}];
  if(!Array.isArray(route)||!route.length||route[0].t!==0||route[0].dir!==1||
     route.some((point,i)=>!finite(point?.t)||point.t>chart.duration-3||
       ![0,1,2].includes(point.level)||i&&(point.t-route[i-1].t<8||point.dir!==-route[i-1].dir||
       chart.version>=3&&(!Object.hasOwn(CONNECTORS,point.connector)||!finite(point.span)||point.span<1.4||point.span>2.4||
       point.level===route[i-1].level||(point.connector==="zipline")!==(point.level<route[i-1].level)))))throw Error("Invalid WuffRun route.");
  let prior,section=0;
  const crossings=new Map(route.slice(1).map(point=>[point.t,point]));
  const scored=new Set();
  for(const row of chart.obstacles){
    while(route[section+1]?.t<=row?.t)section++;
    const hold=row?.hold??0,connector=row?.connector?crossings.get(row.transition):null;
    const action=row?.action;
    const lead=route[section+1],after=route[section];
    if(!finite(hold)||hold<0||hold>3||hold&&hold<.55||row?.t+hold>chart.duration-.18||
      row?.variant&&!VARIANTS[action]?.includes(row.variant)||
      row?.connector&&(!connector||row.connector!==connector.connector||CONNECTORS[row.connector]?.action!==action||
        scored.has(row.transition)||Math.abs(connector.span-hold)>.002||Math.abs(row.t+hold/2-connector.t)>.002)||
      !row?.connector&&(section>0&&row.t-after.t<connectorRadius(after)+(chart.version===4?.22:.30)||
        lead&&lead.t-row.t-hold<connectorRadius(lead)+(chart.version===4?.20:.21))||
      !finite(row?.t)||row.t<.55||row.t>chart.duration-.18||!Object.hasOwn(ACTIONS,action)||
      prior&&row.t-prior.t+1e-6<Math.max(motionSpacing(prior.action,cfg),prior.hold?prior.hold+.22:0))
      throw Error("Unplayable WuffRun obstacle sequence.");
    if(row.connector)scored.add(row.transition);
    prior=row;
  }
  if(chart.version===4&&scored.size!==crossings.size)throw Error("Each WuffRun crossing needs a held cue.");
  return chart;
}
