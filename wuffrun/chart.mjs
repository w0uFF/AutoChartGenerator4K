export const DIFFICULTIES=Object.freeze({
  easy:{label:"Easy",spacing:.93,window:.150,perfect:.066,threshold:.58},
  normal:{label:"Normal",spacing:.73,window:.123,perfect:.050,threshold:.45},
  hard:{label:"Hard",spacing:.60,window:.104,perfect:.040,threshold:.34},
  expert:{label:"Expert",spacing:.50,window:.085,perfect:.034,threshold:.25}
});
export const ACTIONS=Object.freeze({
  jump:{lock:.49,key:"Space",label:"Jump"},
  slide:{lock:.38,key:"ArrowDown",label:"Slide"},
  paw:{lock:.27,key:"KeyF",label:"Paw"}
});
export const CHART_VERSION=3;
export const VARIANTS=Object.freeze({
  jump:["gate","double-gate","gap"],
  slide:["beam","canopy","tunnel"],
  paw:["crate","stack","barricade"]
});
export const TURN_RADIUS=.57;
export const CONNECTORS=Object.freeze({
  stairs:{label:"Stairs",beats:4},
  ladder:{label:"Ladder",beats:4},
  zipline:{label:"Zipline",beats:3}
});
export const connectorRadius=point=>point?.span?point.span/2:TURN_RADIUS;
const families=["jump","slide","paw"];
const round=value=>Math.round(value*1000)/1000;
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const finite=value=>Number.isFinite(value);

function candidatePeaks(analysis,cfg,duration){
  const source=(Array.isArray(analysis.peaks)?analysis.peaks:[]).filter(p=>
    finite(p?.t)&&p.t>=.55&&p.t<=duration-.19&&finite(p?.s)&&p.s>0).sort((a,b)=>a.t-b.t);
  const own=[];
  for(const peak of source){
    const sec=analysis.sections?.[Math.floor(peak.t/8)];
    const period=sec?.confidence>=.15?sec.period:analysis.confidence>=.15?analysis.period:null;
    const phase=sec?.confidence>=.15?sec.phase:analysis.phase;
    const sub=period/2;
    const offset=finite(phase)&&sub>0?Math.abs(peak.t-phase-Math.round((peak.t-phase)/sub)*sub):.10;
    const onSubdivision=offset<=.05;
    const accent=Math.log1p(peak.s)+(onSubdivision?.27:0)+(peak.band<=1?.13:0);
    if(accent>=cfg.threshold)own.push({t:peak.t,accent,band:peak.band??2});
  }
  return own;
}

function pulseAt(analysis,t){
  const local=analysis.sections?.[Math.floor(t/8)];
  const source=local?.confidence>=.15?local:analysis;
  return {beat:clamp(finite(source.period)?source.period:.5,.30,.86),phase:finite(source.phase)?source.phase:0};
}

function sectionsFor(candidates,analysis,duration){
  const sections=[{t:0,dir:1,level:0}];
  let prev=0;
  while(prev+12<duration-7){
    const {beat,phase}=pulseAt(analysis,prev+7);
    const desired=prev+clamp(beat*32,12.5,23);
    const bar=4*beat, target=phase+Math.round((desired-phase)/bar)*bar;
    const window=candidates.filter(c=>c.t>prev+9&&c.t<duration-5&&Math.abs(c.t-target)<=bar*.8);
    if(!window.length){prev=desired;continue;}
    const best=window.reduce((winner,c)=>{
      const strength=point=>point.accent*.50-Math.abs(point.t-target)/bar;
      return strength(c)>strength(winner)?c:winner;
    });
    const earlier=sections.at(-1),i=sections.length;
    const level=i%4===0?0:i%4===1?1:i%4===2?2:1;
    const connector=level<earlier.level?"zipline":earlier.connector==="stairs"?"ladder":"stairs";
    const span=round(clamp(pulseAt(analysis,best.t).beat*CONNECTORS[connector].beats,1.42,2.38));
    sections.push({t:round(best.t),dir:-earlier.dir,level,connector,span});
    prev=best.t;
  }
  return sections;
}

function sectionMotion(candidates,point,prior){
  const nearby=candidates.filter(c=>c.t>=point.t-3.5&&c.t<=point.t+3.5);
  const mean=nearby.reduce((sum,c)=>sum+c.accent,0)/Math.max(1,nearby.length);
  const low=nearby.filter(c=>c.band<=1).length;
  const high=nearby.filter(c=>c.band>=3).length;
  const lead=low>high*1.25?"jump":high>low*1.25?"paw":"slide";
  const lift=prior&&point.level>prior.level;
  return {lead:lift?"jump":lead,intensity:mean, sparse:nearby.length<19};
}

function choreography(previous,candidate,profile,index,quick){
  const tone=candidate.band<=1?"jump":candidate.band>=3?"paw":"slide";
  if(quick){
    const exits={jump:["slide","paw"],slide:["paw","jump"],paw:["jump","slide"]}[previous.action];
    return exits.includes(tone)?tone:exits[0];
  }
  const contrast=families[(index+candidate.band)%families.length];
  if(index%5===0&&previous?.run!==2)return profile.lead;
  const preferred=candidate.accent>profile.intensity+.18?tone:index%3===0?contrast:tone;
  return previous?.action===preferred&&previous.run>=2 ?
    [profile.lead,contrast,...families].find(action=>action!==preferred):preferred;
}

const chainedShapes={
  "jump:slide":["gate","beam"],"jump:paw":["gate","crate"],
  "slide:paw":["beam","crate"],"slide:jump":["beam","gate"],
  "paw:jump":["crate","gap"],"paw:slide":["crate","beam"]
};
const quickLimit=cfg=>Math.max(.82,cfg.spacing+.10);
function fitCloseObstacles(obstacles,cfg){
  for(let i=1;i<obstacles.length;i++){
    const a=obstacles[i-1],b=obstacles[i];
    if(a.hold||b.t-a.t>quickLimit(cfg))continue;
    const pair=chainedShapes[a.action+":"+b.action];
    if(!pair)continue;
    a.variant=pair[0];b.variant=pair[1];b.chain=true;
  }
}

export function buildRunChart(analysis,difficulty){
  const cfg=DIFFICULTIES[difficulty];
  const duration=round(analysis?.duration);
  if(!cfg||!finite(duration)||duration<6)throw Error("Choose a song at least six seconds long.");
  const candidates=candidatePeaks(analysis,cfg,duration);
  const route=sectionsFor(candidates,analysis,duration);
  const obstacles=[];
  const recently={jump:0,slide:0,paw:0},variantCount={jump:0,slide:0,paw:0};
  let nextTime=.55,index=0,section=0,prior=null,lastHold=-Infinity,profile=sectionMotion(candidates,route[0]);
  for(let i=0;i<candidates.length;i++){
    const first=candidates[i];
    if(first.t+1e-6<nextTime)continue;
    let chosen=first,j=i;
    while(j+1<candidates.length&&candidates[j+1].t-first.t<=cfg.spacing*.30){
      const option=candidates[++j];
      if(option.accent-chosen.accent>.14)chosen=option;
    }
    i=j;
    const t=round(chosen.t);
    while(route[section+1]?.t<=t){
      section++;
      prior=null;index=0;profile=sectionMotion(candidates,route[section],route[section-1]);
    }
    const next=route[section+1]?.t??Infinity,lead=connectorRadius(route[section+1]);
    if(section>0&&t-route[section].t<connectorRadius(route[section])+.34||next-t<lead+.33)continue;
    const {beat}=pulseAt(analysis,t);
    const canHold=t-lastHold>(difficulty==="easy"?9:6.5)
      &&t>.9&&Math.min(next-lead-.34,duration-.24)-t>=beat*2
      &&(chosen.accent>=profile.intensity+.11||profile.sparse||t-lastHold>17);
    const least=families.reduce((a,b)=>recently[a]<=recently[b]?a:b);
    const quick=prior&&!prior.hold&&t-prior.t<=quickLimit(cfg);
    const action=canHold?least:choreography(prior,chosen,profile,index,quick);
    const choices=VARIANTS[action];
    const variant=choices[(variantCount[action]++ + Math.floor(chosen.accent*2))%choices.length];
    const hold=canHold?round(beat*(difficulty!=="easy"&&chosen.accent>profile.intensity+.37&&Math.min(next-lead-.34,duration-.24)-t>=beat*3?3:2)):0;
    obstacles.push({t,action,variant,...hold&&{hold}});
    if(hold){lastHold=t;recently[action]++;}
    prior={action,t,hold,run:prior?.action===action?prior.run+1:1};index++;
    nextTime=t+Math.max(cfg.spacing,ACTIONS[action].lock+.08,hold?hold+.22:0)+.001;
  }
  if(obstacles.length<3)throw Error("Not enough clear rhythmic accents for a WuffRun chart.");
  fitCloseObstacles(obstacles,cfg);
  const chart={version:CHART_VERSION,difficulty,duration,route,obstacles};
  assertRunChart(chart);
  return chart;
}

export function assertRunChart(chart){
  const cfg=DIFFICULTIES[chart?.difficulty];
  if(!cfg||![1,2,CHART_VERSION].includes(chart.version)||!finite(chart.duration)||chart.duration<6||
     !Array.isArray(chart.obstacles)||chart.obstacles.length<3||chart.obstacles.length>10000)throw Error("Invalid WuffRun chart.");
  const route=chart.route??[{t:0,dir:1,level:0}];
  if(!Array.isArray(route)||!route.length||route[0].t!==0||route[0].dir!==1||
     route.some((point,i)=>!finite(point?.t)||point.t>chart.duration-3||
       ![0,1,2].includes(point.level)||i&&(point.t-route[i-1].t<8||point.dir!==-route[i-1].dir||
       chart.version>=3&&(!Object.hasOwn(CONNECTORS,point.connector)||!finite(point.span)||point.span<1.4||point.span>2.4||
       point.level===route[i-1].level||(point.connector==="zipline")!==(point.level<route[i-1].level)))))throw Error("Invalid WuffRun route.");
  let prior,section=0;
  for(const row of chart.obstacles){
    while(route[section+1]?.t<=row?.t)section++;
    const hold=row?.hold??0;
    if(!finite(hold)||hold<0||hold>3||hold&&hold<.55||row?.t+hold>chart.duration-.18||
      row?.variant&&!VARIANTS[row.action]?.includes(row.variant)||
      section>0&&row?.t-route[section].t<connectorRadius(route[section])+.30||
      route[section+1]&&route[section+1].t-row?.t-hold<connectorRadius(route[section+1])+.21||
      !finite(row?.t)||row.t<.55||row.t>chart.duration-.18||!Object.hasOwn(ACTIONS,row.action)||
      prior&&row.t-prior.t+1e-6<Math.max(cfg.spacing,ACTIONS[prior.action].lock+.08,prior.hold?prior.hold+.22:0))throw Error("Unplayable WuffRun obstacle sequence.");
    prior=row;
  }
  return chart;
}
