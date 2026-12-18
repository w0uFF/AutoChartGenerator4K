import { superFlux } from "./superflux-856.mjs";

export const EXPERIMENTAL_VERSION = "pulse-four-attack-lab-1";

const tiers = Object.freeze({
  easy: { window: .032, gap: .090 },
  normal: { window: .037, gap: .069 },
  hard: { window: .041, gap: .050 },
  expert: { window: .041, gap: .037 },
});
const sampleRate = 22050;
const roundMs = t => Math.round(t * 1000) / 1000;

export function detectAttackAnchors(pcm, rate = sampleRate) {
  if (rate !== sampleRate) throw Error("The experimental analyzer needs 22.05 kHz audio.");
  const hits = superFlux(pcm, 2.4);
  // A local RMS envelope refines the leading edge. Prefix sums keep the
  // attack search bounded and leave the source audio unchanged.
  const sums = new Float64Array(pcm.length + 1);
  for (let i=0; i<pcm.length; i++) sums[i+1] = sums[i] + pcm[i] ** 2;
  const rms = i => {
    const a = Math.max(0, i-88), b = Math.min(pcm.length, i+88);
    return b > a ? Math.sqrt(Math.max(0,sums[b]-sums[a])/(b-a)) : 0;
  };
  const out=[];
  for(const hit of hits){
    const center=Math.round(hit.t*rate), lo=Math.max(0, center-350), hi=Math.min(pcm.length-1, center+1213);
    let at=center, best=0;
    for(let i=lo; i<=hi; i++){
      const delta=Math.max(0,rms(i)-rms(i-80))*Math.exp(-.5*((i-center-397)/595)**2);
      if(delta>best){best=delta;at=i;}
    }
    out.push({t:roundMs(at/rate), strength:hit.strength});
  }
  out.sort((a,b)=>a.t-b.t);
  return out.reduce((list,a)=>{
    if(list.length && a.t-list.at(-1).t<=.014){
      if(a.strength>list.at(-1).strength) list[list.length-1]=a;
    }else list.push(a);
    return list;
  },[]);
}

function nextIndex(anchors,t){
  let a=0,b=anchors.length;
  while(a<b){const m=(a+b)>>1;if(anchors[m].t<t)a=m+1;else b=m;}
  return a;
}
function nearest(anchors,t,window){
  const n=nextIndex(anchors,t), a=n>0?anchors[n-1]:null, b=anchors[n]??null;
  const best=a&&(!b||t-a.t<=b.t-t)?n-1:n;
  return best<anchors.length&&Math.abs(anchors[best].t-t)<=window?best:-1;
}

export function alignTapRows(chart, anchors, tier=chart.difficulty) {
  const limits=tiers[tier];
  if(!limits)throw Error("Unknown WuffMania difficulty.");
  const rows=[];
  for(const input of chart.notes){
    const last=rows.at(-1), note={...input};
    if(last?.t===note.t) last.notes.push(note);
    else rows.push({t:note.t, notes:[note]});
  }
  const claimed=new Set();
  const isFixed=row=>row.notes.length!==1||row.notes.some(n=>n.end>n.t);
  const candidates=rows.map(r=>nearest(anchors,r.t,limits.window));
  const laneEnds=new Map(), notes=[];
  let moved=0, merged=0;
  for(let i=0;i<rows.length;i++){
    const row=rows[i], key=candidates[i];
    const fixed=isFixed(row);
    const anchor=key>=0?anchors[key]:null;
    const origin=row.t, prior=notes.at(-1)?.t??-Infinity, upcoming=rows[i+1]?.t??Infinity;
    if(fixed||!anchor){
      for(const n of row.notes){notes.push(n);if(n.end>n.t)laneEnds.set(n.lane,n.end);}
      if(anchor)claimed.add(key);
      continue;
    }
    const hit=row.notes[0], owned=claimed.has(key);
    // Only collapse two standalone rows within one detector frame-pair.
    // Nearby subdivision patterns and chords are never flattened.
    const neighbors=[i-1,i+1].filter(j=>rows[j]&&candidates[j]===key&&Math.abs(rows[j].t-origin)<=.022);
    const closeFixed=neighbors.some(j=>isFixed(rows[j]));
    if(!closeFixed&&anchor.strength>=3.2&&neighbors.some(j=>{
      const delta=Math.abs(rows[j].t-anchor.t)-Math.abs(origin-anchor.t);
      return delta<-1e-8||Math.abs(delta)<=1e-8&&j<i;
    })){merged++;continue;}
    const coord=anchor.t>=.045&&anchor.t<chart.duration-.025&&
      anchor.t-prior>=limits.gap&&upcoming-anchor.t>=limits.gap&&
      anchor.t>(laneEnds.get(hit.lane)??-Infinity)+.030;
    if(!owned&&!closeFixed&&coord&&anchor.strength>=3.2){
      hit.t=anchor.t;
      moved+=Number(hit.t!==origin);
    }
    claimed.add(key);
    notes.push(hit);
  }
  return {...chart,version:EXPERIMENTAL_VERSION,notes,attackLab:{moved,merged,anchors:anchors.length}};
}

export function experimentalAttackCharts(base,pcm,rate){
  const anchors=detectAttackAnchors(pcm,rate);
  return Object.fromEntries(Object.keys(tiers).map(tier=>[tier,alignTapRows(base[tier],anchors,tier)]));
}
