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
export const CHART_VERSION=1;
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

function choreography(previous,candidate,index,localGap){
  const preferred=candidate.band<=1?"jump":candidate.band>=3?"paw":"slide";
  const cycle=families[(index+Math.floor(candidate.t/8))%families.length];
  const order=[preferred,cycle,...families.filter(a=>a!==previous)];
  const available=order.find(action=>action!==previous&&(localGap===Infinity||ACTIONS[action].lock<=localGap+.05));
  return available??order.find(action=>action!==previous)??preferred;
}

export function buildRunChart(analysis,difficulty){
  const cfg=DIFFICULTIES[difficulty];
  const duration=round(analysis?.duration);
  if(!cfg||!finite(duration)||duration<6)throw Error("Choose a song at least six seconds long.");
  const candidates=candidatePeaks(analysis,cfg,duration);
  const obstacles=[];
  let nextTime=.55;
  for(let i=0;i<candidates.length;i++){
    const first=candidates[i];
    if(first.t+1e-6<nextTime)continue;
    let chosen=first, j=i;
    const look=cfg.spacing*.30;
    while(j+1<candidates.length&&candidates[j+1].t-first.t<=look){
      const option=candidates[++j];
      if(option.accent-chosen.accent>.14)chosen=option;
    }
    i=j;
    const previous=obstacles.at(-1);
    const t=round(chosen.t),action=choreography(previous?.action,chosen,obstacles.length,previous?t-previous.t:Infinity);
    obstacles.push({t,action});
    nextTime=t+Math.max(cfg.spacing,ACTIONS[action].lock+.08)+.001;
  }
  if(obstacles.length<3)throw Error("Not enough clear rhythmic accents for a WuffRun chart.");
  const chart={version:CHART_VERSION,difficulty,duration,obstacles};
  assertRunChart(chart);
  return chart;
}

export function assertRunChart(chart){
  const cfg=DIFFICULTIES[chart?.difficulty];
  if(!cfg||chart.version!==CHART_VERSION||!finite(chart.duration)||chart.duration<6||
     !Array.isArray(chart.obstacles)||chart.obstacles.length<3||chart.obstacles.length>10000)throw Error("Invalid WuffRun chart.");
  let prior;
  for(const row of chart.obstacles){
    if(!finite(row?.t)||row.t<.55||row.t>chart.duration-.18||!Object.hasOwn(ACTIONS,row.action)||
      prior&&row.t-prior.t+1e-6<Math.max(cfg.spacing,ACTIONS[prior.action].lock+.08))throw Error("Unplayable WuffRun obstacle sequence.");
    prior=row;
  }
  return chart;
}
