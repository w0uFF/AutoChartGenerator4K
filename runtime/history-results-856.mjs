const maxTime = 10800000;
const maxPoints = 420;
const judgments = ["Marvelous","Perfect","Great","Good","Bad","Miss"];
const finite = (n,min,max) => Number.isFinite(n) && n>=min && n<=max;
const seatOK = n => Number.isInteger(n) && n>=0 && n<4;
const text = (value,max) => typeof value==="string" ? value.trim().slice(0,max) : "";
const levels = ["easy","normal","hard","expert"];

function stats(raw) {
  if(!raw || !finite(raw.score,0,2e6) || !finite(raw.maxCombo,0,1e6) || !finite(raw.accuracy,0,100)) return null;
  const counts=Object.fromEntries(judgments.filter(k=>Number.isSafeInteger(raw.counts?.[k])&&finite(raw.counts[k],0,1e6)).map(k=>[k,raw.counts[k]]));
  return {score:raw.score,maxCombo:raw.maxCombo,accuracy:raw.accuracy,counts,
    ...(finite(raw.completedHolds,0,1e6)&&{completedHolds:raw.completedHolds}),
    ...(finite(raw.total,0,1e6)&&{total:raw.total}),
    ...(Number.isSafeInteger(raw.noteMisses)&&finite(raw.noteMisses,0,counts.Miss)&&{noteMisses:raw.noteMisses}),
    ...(Object.keys(counts).some(k=>k!=="Miss"&&counts[k]>0)&&finite(raw.meanOffset,-1000,1000)&&{meanOffset:raw.meanOffset})};
}
function timelineArchive(raw, seats) {
  if(!finite(raw?.end,1,maxTime) || !finite(raw?.step,500,maxTime) || !Array.isArray(raw?.tracks)) return null;
  const tracks=[];
  for(const entry of raw.tracks.slice(0,4)){
    if(!Array.isArray(entry))continue;
    const [seat,points]=entry;
    if(!seats.has(seat)||!Array.isArray(points)||tracks.some(([s])=>s===seat))continue;
    const clean=[];
    for(const point of points.slice(0,maxPoints)){
      if(!Array.isArray(point))continue;
      const [t,score,combo,accuracy]=point;
      if(finite(t,0,raw.end)&&t>(clean.at(-1)?.[0]??-1)&&finite(score,0,2e6)&&finite(combo,0,1e6)&&finite(accuracy,0,100))
        clean.push([t,score,combo,Number(accuracy.toFixed(5))]);
    }
    if(clean.length)tracks.push([seat,clean]);
  }
  return tracks.length?{end:raw.end,step:raw.step,tracks}:null;
}
export function normalizeHistoryResult(raw) {
  if(raw?.version!==1||!seatOK(raw.ownSeat)||!Array.isArray(raw.players))return null;
  const seats=new Set(),players=[];
  for(const row of raw.players.slice(0,4)){
    if(!seatOK(row?.seat)||seats.has(row.seat)||!text(row.name,64))continue;
    seats.add(row.seat);
    const result=stats(row.result);
    players.push({
      seat:row.seat,name:text(row.name,64),difficulty:text(row.difficulty,32),difficultyLabel:text(row.difficultyLabel,100),
      result,partial:result?null:stats(row.partial),
      state:["finished","disconnected","forfeit","incomplete"].includes(row.state)?row.state:"",
      departureReason:row.departureReason==="left"?"left":"",
      place:result&&Number.isInteger(row.place)&&row.place>=1&&row.place<=4?row.place:null,
      titles:Array.isArray(row.titles)?row.titles.slice(0,5).map(v=>text(v,64)).filter(Boolean):[],
      bot:row.bot===true, strength:levels.includes(row.strength)?row.strength:"",
      dogId:text(row.dogId,48), playful:row.playful===true
    });
  }
  if(!players.some(row=>row.seat===raw.ownSeat&&row.result))return null;
  return {version:1,ownSeat:raw.ownSeat,players,timeline:timelineArchive(raw.timeline,seats)};
}
export function captureHistoryResult(ownSeat,players,timeline) {
  return normalizeHistoryResult({version:1,ownSeat,players,timeline:timeline?{
    end:timeline.end,step:timeline.step,
    tracks:players.map(({seat})=>[seat,timeline.get(seat).map(({t,score,combo,accuracy})=>[t,score,combo,accuracy])])
  }:null});
}
export function restoreHistoryTimeline(raw) {
  if(!raw)return null;
  const tracks=new Map(raw.tracks.map(([seat,points])=>[seat,points.map(([t,score,combo,accuracy])=>({t,score,combo,accuracy}))]));
  return {end:raw.end,step:raw.step,get:seat=>tracks.get(seat)??[]};
}
export function legacyOpponentTimeline(group,duration) {
  const end=Math.round(duration*1000);
  if(!finite(end,1,maxTime)||!seatOK(group?.seat)||!Array.isArray(group.roster))return null;
  const step=Math.max(500,Math.ceil(end/(maxPoints-2)));
  const tracks=new Map(),players=[],seats=new Set();
  for(const row of group.roster.slice(0,4)){
    if(!seatOK(row?.seat)||row.seat===group.seat||seats.has(row.seat)||!text(row.name,64))continue;
    seats.add(row.seat);
    players.push({seat:row.seat,name:text(row.name,64),difficulty:text(row.difficulty,32)});
    const points=[];
    for(const frame of (Array.isArray(row.frames)?row.frames.slice(0,15000):[])){
      const s=frame?.stage;
      if(!finite(s?.t,0,end)||!finite(s.score,0,2e6)||!finite(s.combo,0,1e6))continue;
      if(points.length && s.t-points.at(-1).t<step)continue;
      points.push({t:s.t,score:s.score,combo:s.combo,accuracy:finite(s.accuracy,0,100)?s.accuracy:null});
      if(points.length>=maxPoints)break;
    }
    if(points.length)tracks.set(row.seat,points);
  }
  return {players,ownSeat:group.seat,timeline:tracks.size?{end,step,get:seat=>tracks.get(seat)??[]}:null};
}
