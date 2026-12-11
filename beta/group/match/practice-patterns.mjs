const patterns={
  rolls:["Rolls","Fast staircases across all four lanes."],
  holds:["Long notes","Notes you keep held to the end."],
  lnLayering:["LN layering","Keep one lane held while tapping notes in other lanes."],
  jumpstreams:["Jumpstreams","Steady single notes mixed with two-key chords."],
  handstreams:["Handstreams","Steady streams that include three-key chords."],
  jacks:["Jacks","Three or more fast repeated notes in one lane."],
  trills:["Trills","Fast notes alternating between two lanes."],
  shields:["Shields & Reverse Shields","A quick tap just before a long note starts or just after it ends, in the same lane."],
  chordjacks:["Chordjacks","Fast chords repeatedly using a shared lane."],
  anchors:["Anchors","A heavily repeated lane with other notes woven around it."],
};
export const DOG_SPECIALTY=Object.freeze({
  beauceron:"rolls", collie:"lnLayering", swiss:"handstreams", aussie:"trills",
  malinois:"jacks", beagle:"anchors", staffie:"shields", husky:"jumpstreams", corgi:"chordjacks",
});
export const practiceSpecialty=dogId=>patterns[DOG_SPECIALTY[dogId]]??null;

const cache=new WeakMap();
export function classifyPracticePatterns(notes,bpm){
  const prior=cache.get(notes);
  if(prior && prior.bpm===bpm)return prior.tags;
  const tags=new Map();
  cache.set(notes,{bpm,tags});
  const mark=(notes,name)=>{
    for(const n of notes){let set=tags.get(n);if(!set)tags.set(n,set=new Set());set.add(name);}
  };
  const maxGap=Number.isFinite(bpm)&&bpm>=40&&bpm<=400?Math.min(.33,Math.max(.09,60/bpm*.56)):.25;
  const heads=[], lanes=[[],[],[],[]];
  let prev=-Infinity;
  for(const n of notes){
    if(!Number.isInteger(n?.lane)||!lanes[n.lane]||!Number.isFinite(n.t))continue;
    lanes[n.lane].push(n);
    if(n.t<prev)heads.unsorted=true;
    prev=n.t;
    heads.push(n);
  }
  if(heads.unsorted){heads.sort((a,b)=>a.t-b.t);for(const lane of lanes)lane.sort((a,b)=>a.t-b.t);}
  const groups=[];
  for(const n of heads){
    const last=groups.at(-1), bit=1<<n.lane;
    if(last&&n.t-last.t<=.004){last.notes.push(n);last.bits|=bit;}
    else groups.push({notes:[n],t:n.t,bits:bit});
    if(n.end>n.t)mark([n],"holds");
  }
  const heldByLane=[null,null,null,null];
  for(const note of heads){
    if(note.end>note.t){
      const held=heldByLane[note.lane];
      if(!held||note.end>held.end)heldByLane[note.lane]=note;
      continue;
    }
    for(let lane=0;lane<heldByLane.length;lane++){
      const held=heldByLane[lane];
      if(lane===note.lane||!held||note.t-held.t<=.004||held.end-note.t<=.004)continue;
      mark([held,note],"lnLayering");
    }
  }
  for(const lane of lanes)for(let i=1;i<lane.length;i++){
    const a=lane[i-1],b=lane[i];
    const aHold=a.end>a.t,bHold=b.end>b.t;
    const gap=b.t-(aHold?a.end:a.t);
    if(aHold!==bHold&&gap>0&&gap<=maxGap)mark([a,b],"shields");
  }
  const adjacent=(a,b)=>b.t-a.t>=.023 && b.t-a.t<=maxGap;
  const single=g=>g.notes.length===1;
  for(let i=0;i<groups.length;i++){
    const a=groups[i],b=groups[i+1],c=groups[i+2],d=groups[i+3];
    if(c&&adjacent(a,b)&&adjacent(b,c)){
      const repeated=a.bits&b.bits&c.bits;
      const trio=[a,b,c];
      if(repeated){
        if(trio.every(single)&&trio.every(g=>g.bits===a.bits))mark(trio.flatMap(g=>g.notes),"jacks");
        else if(trio.every(g=>g.notes.length>=2))mark(trio.flatMap(g=>g.notes),"chordjacks");
      }
      if(d&&adjacent(c,d)&&[a,b,c,d].every(single)){
        const sequence=[a,b,c,d].map(g=>g.notes[0]);
        const key=sequence.map(n=>n.lane).join("");
        if(key==="0123"||key==="3210")mark(sequence,"rolls");
        else if(key[0]===key[2]&&key[1]===key[3]&&key[0]!==key[1])mark(sequence,"trills");
      }
    }
    const run=groups.slice(i,i+7);
    if(run.length!==7||run.slice(1).some((g,j)=>!adjacent(run[j],g)))continue;
    const gaps=run.slice(1).map((g,j)=>g.t-run[j].t);
    if(Math.max(...gaps)>Math.min(...gaps)*1.27)continue;
    const singles=run.filter(single).length;
    if(singles>=2&&run.filter(g=>g.notes.length===2).length>=2)mark(run.flatMap(g=>g.notes),"jumpstreams");
    if(singles>=2&&run.filter(g=>g.notes.length===3).length>=2)mark(run.flatMap(g=>g.notes),"handstreams");
    if(singles===run.length){
      const hist=[0,0,0,0];
      for(const row of run)hist[row.notes[0].lane]++;
      const hot=hist.indexOf(Math.max(...hist));
      const pattern=run.filter(g=>g.notes[0].lane===hot);
      if(hist[hot]>=4&&hist.filter(Boolean).length>=3&&pattern.every((g,j)=>!j||g.t-pattern[j-1].t>Math.min(...gaps)*1.35))mark(pattern.flatMap(g=>g.notes),"anchors");
    }
  }
  return tags;
}
