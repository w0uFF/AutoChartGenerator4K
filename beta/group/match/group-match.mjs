import {countdownStep,validCountdownStep} from "../../../runtime/countdown-815.mjs?v=5";
import {cleanBuild,lobbyBuildStatus} from "./lobby-build.mjs?v=795";
export const DIFFICULTIES = Object.freeze(["easy","normal","hard","expert"]);
const LIMIT = 1_000_000;
export const GROUP_QUEUE_LIMIT = 12;
const finite = value => typeof value === "number" && Number.isFinite(value);
const seatOk = seat => Number.isInteger(seat) && seat >= 0 && seat < 4;
const mapIdOk = id => typeof id === "string" && /^[A-Za-z0-9._:-]{1,96}$/.test(id);
const hashOk = value => typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
export function groupImportMeta(meta){
  if(!meta||!hashOk(meta.key)||!hashOk(meta.audioKey)||!hashOk(meta.setKey)||typeof meta.title!=="string"||
    !meta.title.length||meta.title.length>120||!Number.isSafeInteger(meta.size)||meta.size<1||meta.size>32*1024*1024||
    !Array.isArray(meta.levels)||!meta.levels.length||meta.levels.length>4||
    new Set(meta.levels).size!==meta.levels.length||!meta.levels.every(level=>DIFFICULTIES.includes(level)))return null;
  return {key:meta.key,audioKey:meta.audioKey,setKey:meta.setKey,title:meta.title,size:meta.size,levels:[...meta.levels]};
}
const JUDGMENT_NAMES=["Marvelous","Perfect","Great","Good","Bad","Miss"];
const countsOk = counts => counts && JUDGMENT_NAMES.every(name=>Number.isSafeInteger(counts[name])&&counts[name]>=0&&counts[name]<=LIMIT);
export const TEAM_ACCURACY_TARGET = 75;
const compareResults = (a,b) => b.score-a.score || b.accuracy-a.accuracy || b.maxCombo-a.maxCombo;
export function roundScoreboard(rows) {
  const ranked=rows.filter(row=>row.state==="finished"&&resultOk(row.result)).sort((a,b)=>
    compareResults(a.result,b.result)||a.seat-b.seat);
  const completed=ranked.length, complete=rows.length>=2&&completed===rows.length;
  const awards=[
    ["Combo Master",r=>r.maxCombo],
    ["Perfect Magnet",r=>r.counts?.Perfect??0],
    ["Marvelous Machine",r=>r.counts?.Marvelous??0],
    ["Top Accuracy",r=>r.accuracy]
  ].map(([title,value])=>({title,value,best:Math.max(0,...ranked.map(row=>value(row.result)))}));
  let place=0;
  const players=ranked.map((row,index)=>{
    const r=row.result;
    if(index===0||compareResults(ranked[index-1].result,r)!==0)place=index+1;
    const playful=complete&&place===completed&&r.accuracy<TEAM_ACCURACY_TARGET&&r.score<LIMIT*0.75;
    const titles=[];
    if(place===1)titles.push("MVP");
    for(const {title,value,best} of awards)if(best>0&&value(r)===best)titles.push(title);
    if(playful)titles.push("Emotional Support Rhythm");
    if(!titles.length)titles.push(r.accuracy>=TEAM_ACCURACY_TARGET?"Pack Power":"Rhythm Crew");
    return {...row,place,titles,playful};
  });
  players.push(...rows.filter(row=>!ranked.includes(row)).sort((a,b)=>a.seat-b.seat)
    .map(row=>({...row,place:null,titles:[],playful:false})));
  return {complete,completed,players};
}
export function campaignTeamResults(rows) {
  const board=roundScoreboard(rows);
  const accuracy=board.complete?board.players.reduce((sum,row)=>sum+row.result.accuracy,0)/board.completed:null;
  const score=board.complete?Math.round(board.players.reduce((sum,row)=>sum+row.result.score,0)/board.completed):null;
  return {...board,score,accuracy,passed:board.complete&&accuracy>=TEAM_ACCURACY_TARGET};
}
const resultOk = v => v && Number.isSafeInteger(v.score) && v.score >= 0 && v.score <= LIMIT &&
  finite(v.accuracy) && v.accuracy >= 0 && v.accuracy <= 100 && Number.isSafeInteger(v.maxCombo) && v.maxCombo >= 0 && v.maxCombo <= LIMIT &&
  (v.counts===undefined||countsOk(v.counts));
const progressOk = v => v && resultOk(v) && finite(v.time) && v.time >= -10 && v.time < 36_000;
const rosterOk = roster => Array.isArray(roster) && roster.length >= 1 && roster.length <= 4 && roster.every(item =>
  item && seatOk(item.seat) && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 96 &&
  typeof item.name === "string" && item.name.length <= 64
) && new Set(roster.map(item=>item.seat)).size === roster.length && new Set(roster.map(item=>item.id)).size === roster.length && roster.some(item=>item.seat===0);
const snap = result => ({score:result.score,accuracy:result.accuracy,maxCombo:result.maxCombo});
const finishSnap = result => ({...snap(result),...(countsOk(result.counts)&&{counts:Object.fromEntries(JUDGMENT_NAMES.map(name=>[name,result.counts[name]]))})});
const boundedInt = (v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
function stageSnapshot(p){
  if(!p||!boundedInt(p.t,-10000,1810000)||!boundedInt(p.score,0,LIMIT)||!boundedInt(p.combo,0,LIMIT)||
    !boundedInt(p.pressed,0,15)||!boundedInt(p.pulses,0,15)||!Array.isArray(p.holds)||p.holds.length!==4||
    !p.holds.every(i=>boundedInt(i,-1,LIMIT))||!Array.isArray(p.judged)||p.judged.length>48||
    !p.judged.every(i=>boundedInt(i,0,LIMIT)))return null;
  const {t,score,combo,pressed,pulses,holds,judged,accuracy,appearance,stageDog,stageJudgment:judgment,stageMisses,stageMissStreak:missStreak}=p;
  const ids = appearance && Object.fromEntries(["notes","hud","highway"].flatMap(key=>mapIdOk(appearance[key])?[[key,appearance[key]]]:[]));
  const effect = judgment && ["Marvelous","Perfect","Great","Good","Bad","Miss"].includes(judgment.kind) &&
    boundedInt(judgment.t,-10000,t) ? {kind:judgment.kind,t:judgment.t} : null;
  return {t,score,combo,pressed,pulses,holds:[...holds],judged:[...judged],
    ...(finite(accuracy)&&accuracy>=0&&accuracy<=100?{accuracy}:{}),...(ids&&{appearance:ids}),
    ...(mapIdOk(stageDog)?{stageDog}:{}),...(effect&&{stageJudgment:effect}),...(boundedInt(missStreak,0,256)?{stageMissStreak:missStreak}:{}),...(boundedInt(stageMisses,0,LIMIT)?{stageMisses}:{})};
}
function sanitizedProgress(value) {
  const stage = stageSnapshot(value.stage);
  return {...snap(value),time:value.time,...(stage&&{stage})};
}

export function createGroupMatch({seat, send, getTrack, build, clock = () => performance.now(), timers = globalThis, onState = () => {},
  onStart = () => {}, onKick = () => {}, onRemoved = () => {}, onProgress = () => {}, onResults = () => {}, onError = () => {}}) {
  if (!seatOk(seat) || typeof send !== "function" || typeof getTrack !== "function") throw Error("Invalid group match setup.");
  const host = seat === 0;
  let members = [], channels = new Set(), track = null, revision = 0, roundSerial = 0, guestRound = 0, lobbyVersion = 0;
  let players = new Map(), pending = null, round = null, closed = false, finishTimer = null, lastSent = -Infinity;
  let view = null, hostSeat = 0;
  const songEditors = new Set(), coHosts = new Map(), removed = new Set();
  const isCoHost=seat=>coHosts.has(seat)&&members.some(p=>p.seat===seat&&p.id===coHosts.get(seat));
  const controlsLobby=seat=>seat===hostSeat||isCoHost(seat);
  const mayChooseSongs=seat=>controlsLobby(seat)||songEditors.has(seat);
  const clientControlsLobby=()=>view?.hostSeat===seat||view?.members.some(p=>p.seat===seat&&p.coHost===true);
  let queue=[], savedQueue=[], mode="ffa", previewTrack=null;
  const stageAccess=new Map(), builds=new Map([[seat,cleanBuild(build)]]);
  const coop=()=>mode==="coop";
  const canPlay=(p)=>!coop()||Boolean(track&&stageAccess.get(p)?.includes(track.id));
  const wire = (to, op, data = {}) => !closed && send(to, { protocol:"wuffbeat-group-1",op,...data });
  const publish = () => {
    if (host) {
      view = { version:++lobbyVersion, revision, hostSeat, mode, teamScoring:true, track:track?.id ?? null, previewTrack, queue:queue.map(p=>({...p})),
        members:members.map(p=>({ ...p, build:builds.get(p.seat)??null, ...(coop()&&{unlockedStages:stageAccess.get(p.seat)??null}), canPickSong:mayChooseSongs(p.seat), coHost:isCoHost(p.seat), connected:p.seat===0||channels.has(p.seat),
          difficulty:players.get(p.seat)?.difficulty ?? null, ready:players.get(p.seat)?.ready===true })),
        phase:pending?"syncing":round?"playing":"lobby" };
      for(let to of channels) wire(to, "lobby", { view });
    }
    onState(view);
  };
  function localTrack(id) {
    if(!mapIdOk(id)) return null;
    const available=getTrack(id), levels=DIFFICULTIES.filter(level=>available?.charts?.[level]?.notes?.length);
    return levels.length ? { ...available,id,levels } : null;
  }
  function stopSync(message) {
    if(!pending)return;
    timers.clearTimeout(pending.timer);
    pending=null;
    publish();
    if(message) onError(message);
  }
  function canAct(from){
    return host&&!closed&&!pending&&!round&&(from===0||channels.has(from))&&members.some(p=>p.seat===from);
  }
  function applyQueue(){
    const row=queue[0];
    if(previewTrack===row?.id||!queue.some(song=>song.id===previewTrack))previewTrack=null;
    if(track?.id!==row?.id){
      track=row?(row.import?{id:row.id,levels:row.import.levels}:localTrack(row.id)):null;
      revision++;
      players.clear();
    }
    publish();
  }
  function applyMode(from,value){
    if(!canAct(from)||!controlsLobby(from)||!["ffa","coop"].includes(value)||value===mode)return false;
    [queue,savedQueue]=[savedQueue,queue];
    mode=value;previewTrack=null;stageAccess.clear();
    if(!coop())queue=queue.filter(row=>!row.import||row.owner===0||channels.has(row.owner));
    revision++;players.clear();track=null;
    applyQueue();
    return true;
  }
  function changeMode(value){
    if(host)return applyMode(seat,value);
    if(view?.phase!=="lobby"||!clientControlsLobby())return false;
    return wire(0,"mode",{value});
  }
  function installCampaignAccess(from,ids){
    if(!coop()||!canAct(from)||!Array.isArray(ids)||ids.length>48||!ids.every(id=>mapIdOk(id)&&!id.startsWith("import:")&&localTrack(id)))return false;
    stageAccess.set(from,[...new Set(ids)]);
    players.delete(from);
    publish();
    return true;
  }
  function setCampaignAccess(ids){
    if(host)return installCampaignAccess(seat,ids);
    if(view?.mode!=="coop"||view.phase!=="lobby")return false;
    return view.teamScoring===true&&wire(0,"campaign-team-access",{ids});
  }
  function applyPreview(from,id){
    if(!canAct(from)||coop()||!mayChooseSongs(from)||
       (id!==null&&(!mapIdOk(id)||!queue.some(row=>row.id===id))))return false;
    previewTrack=id===queue[0]?.id?null:id;
    publish();
    return true;
  }
  function choosePreview(id){
    if(host)return applyPreview(seat,id);
    if(view?.phase!=="lobby"||view.mode==="coop"||!view.members.find(row=>row.seat===seat)?.canPickSong)return false;
    return wire(0,"preview-track",{id});
  }
  function applyTrack(from,action,id,meta){
    if(!canAct(from)||!mapIdOk(id)||!mayChooseSongs(from))return false;
    if(coop()){
      if(!controlsLobby(from)||action!=="add"||meta||!localTrack(id)||
         !members.filter(p=>p.seat===0||channels.has(p.seat)).every(p=>stageAccess.get(p.seat)?.includes(id)))return false;
      const chosen=localTrack(id);
      queue=[{id,title:String(chosen.title??id).slice(0,120),owner:from}];
      applyQueue();
      return true;
    }
    const at=queue.findIndex(p=>p.id===id);
    if(action==="move"){
      if(at<0||!mapIdOk(meta?.target)||typeof meta.after!=="boolean"||meta.target===id||!queue.some(row=>row.id===meta.target))return false;
      const [moved]=queue.splice(at,1);
      const destination=queue.findIndex(row=>row.id===meta.target)+(meta.after?1:0);
      queue.splice(destination,0,moved);
      applyQueue();
      return true;
    }
    if(action==="add"){
      const imported=groupImportMeta(meta), official=!imported&&localTrack(id);
      if(at>=0||queue.length>=GROUP_QUEUE_LIMIT||(!official&&!imported)||(imported&&id!=="import:"+imported.key))return false;
      if(!imported&&id.startsWith("import:"))return false;
      const before=mapIdOk(meta?.before)?queue.findIndex(row=>row.id===meta.before):-1;
      queue.splice(before<0?queue.length:before,0,{id,title:imported?.title??String(official.title??id).slice(0,120),owner:from,...(imported&&{import:imported})});
    }else{
      if(at<0||(!controlsLobby(from)&&queue[at].owner!==from))return false;
      if(action==="remove")queue.splice(at,1);
      else if(controlsLobby(from)&&(action==="up"||action==="down")){
        const next=at+(action==="up"?-1:1);
        if(next<0||next>=queue.length)return false;
        [queue[at],queue[next]]=[queue[next],queue[at]];
      }else return false;
    }
    applyQueue();
    return true;
  }
  function editQueue(action,id,meta=null){
    if(host)return applyTrack(seat,action,id,meta);
    if(view?.phase!=="lobby"||!view.members.find(p=>p.seat===seat)?.canPickSong||!mapIdOk(id))return false;
    return wire(0,"queue",{action,track:id,meta});
  }
  function chooseTrack(id){return editQueue("add",id);}
  function dropImports(from){
    if(!host||pending||round||!queue.some(p=>p.import&&p.owner===from))return;
    queue=queue.filter(p=>!p.import||p.owner!==from);
    applyQueue();
  }
  function applyManage(from,action,target,id){
    if(!canAct(from)||from!==hostSeat||target===from||!members.some(p=>p.seat===target&&p.id===id)||
       (target!==0&&!channels.has(target)))return false;
    if(action==="transfer"){
      hostSeat=target;
      coHosts.clear();
      songEditors.delete(target);
    }else if(action==="grant-cohost")coHosts.set(target,id);
    else if(action==="revoke-cohost")coHosts.delete(target);
    else if(action==="grant")songEditors.add(target);
    else if(action==="revoke")songEditors.delete(target);
    else if(action==="kick"&&target!==0){
      wire(target,"removed");
      removed.add(id);
      channels.delete(target);
      players.delete(target);
      songEditors.delete(target);coHosts.delete(target);
      members=members.filter(p=>p.seat!==target);
      onKick(target);
      dropImports(target);
    }else return false;
    publish();
    return true;
  }
  function manage(action,target){
    const row=view?.members.find(p=>p.seat===target);
    if(view?.phase!=="lobby"||view.hostSeat!==seat||!row)return false;
    return host?applyManage(seat,action,target,row.id):wire(0,"manage",{action,target,id:row.id});
  }
  function installReady(from, difficulty, ready, against){
    if (!host || !track || pending || round || revision!==against || !track.levels.includes(difficulty) ||
      !members.some(p=>p.seat===from) || from!==0&&!channels.has(from) || typeof ready!=="boolean" ||
      ready&&!canPlay(from)) return false;
    players.set(from,{difficulty,ready});
    publish();
    return true;
  }
  function setReady(difficulty, ready) {
    if(closed || typeof ready!=="boolean")return false;
    if(host)return installReady(seat,difficulty,ready,revision);
    if(!channels.has(0)||view?.phase!=="lobby"||!localTrack(view.track)?.levels.includes(difficulty))return false;
    return wire(0,"ready",{revision:view.revision,difficulty,ready});
  }
  function launch(sync){
    if(pending!==sync)return;
    const timing=localTrack(track.id)?.charts?.[track.levels[0]]?.bpm;
    const step=countdownStep(timing);
    const deadline=clock()+Math.max(3500,step*3000+850);
    const roster=sync.roster.map(p=>({...p,difficulty:players.get(p.seat).difficulty}));
    for(const entry of roster){
      if(entry.seat===0)continue;
      const best=[...sync.guests.get(entry.seat).samples.values()].sort((a,b)=>a.rtt-b.rtt).slice(0,3).sort((a,b)=>a.offset-b.offset);
      const offset=best[Math.floor(best.length/2)].offset;
      wire(entry.seat,"start",{id:sync.id,revision,track:track.id,mode,roster,deadline:deadline+offset,countdownStep:step});
    }
    timers.clearTimeout(sync.timer);
    pending=null;
    beginRound(sync.id,track.id,roster,deadline,mode,step);
    publish();
  }
  function startRoundFor(from){
    if(!canAct(from) || !controlsLobby(from) || !track || members.length<2 || lobbyBuildStatus(view?.members??[]).older.length ||
       !members.every(p=>(p.seat===0||channels.has(p.seat)) && canPlay(p.seat) && players.get(p.seat)?.ready))return false;
    const current={id:++roundSerial,roster:members.map(p=>({...p})),guests:new Map(),timer:null};
    pending=current;
    current.timer=timers.setTimeout(()=>stopSync("Could not sync every player. Try starting again."),3000);
    for(const member of current.roster.slice(1)) current.guests.set(member.seat,{sent:new Map(),samples:new Map()});
    publish();
    for(let i=0;i<5;i++)timers.setTimeout(()=>{
      if(pending!==current)return;
      for(const [to,guest] of current.guests){guest.sent.set(i,clock());wire(to,"ping",{id:current.id,i});}
    },i*40);
    return true;
  }
  function startRound(){
    if(host)return startRoundFor(seat);
    if(view?.phase!=="lobby"||!clientControlsLobby()||view.members.length<2||!view.members.every(p=>p.connected&&p.ready))return false;
    return wire(0,"launch",{revision:view.revision});
  }
  function beginRound(id, song, roster, deadline, roundMode="ffa", step=1){
    round={id,song,roster,deadline,mode:roundMode,results:new Map(),lastProgress:new Map(),positions:new Map(),disconnected:new Set()};
    lastSent=-Infinity;
    if(host){
      const seconds=Number(localTrack(song)?.duration);
      const timeout=Math.min(3_600_000,Math.max(30_000,Number.isFinite(seconds)?seconds*1000+25_000:900_000));
      finishTimer=timers.setTimeout(()=>endRound(),Math.max(0,deadline-clock())+timeout);
    }
    onStart({id,track:song,roster,deadline,seat,mode:roundMode,countdownStep:step});
  }
  function acceptStart(m){
    if(host||round||!view||!Number.isSafeInteger(m.id)||m.id<=guestRound||m.revision!==view.revision||m.track!==view.track||!rosterOk(m.roster) ||
      !m.roster.some(p=>p.seat===seat)||m.roster.length!==view.members.length || !m.roster.every(p=>view.members.some(v=>v.seat===p.seat&&v.id===p.id)))return;
    const choice=localTrack(m.track), left=m.deadline-clock();
    if(!choice || !m.roster.every(p=>choice.levels.includes(p.difficulty))||!finite(left)||left<600||left>8000){
      onError("Missed the synced start. Return to the group lobby and try again.");
      return;
    }
    guestRound=m.id;
    beginRound(m.id,m.track,m.roster,m.deadline,m.mode===view.mode&&m.mode==="coop"?"coop":"ffa",validCountdownStep(m.countdownStep));
  }
  function relayProgress(from, value, id) {
    if (!host||id!==round?.id||!round.roster.some(p=>p.seat===from)||round.results.has(from)||round.disconnected.has(from)||!progressOk(value))return false;
    const now=clock();
    if (now<(round.lastProgress.get(from)??-Infinity)+32 || value.time<(round.positions.get(from)??-Infinity))return false;
    round.lastProgress.set(from,now);
    round.positions.set(from,value.time);
    const progress=sanitizedProgress(value);
    for(const player of round.roster)if(player.seat!==0&&player.seat!==from&&channels.has(player.seat))wire(player.seat,"progress",{id,seat:from,progress});
    if(from!==0)onProgress(from,progress);
    return true;
  }
  function reportProgress(value){
    if (!round||!progressOk(value)||clock()<lastSent+40)return false;
    lastSent=clock();
    return host?relayProgress(seat,value,round.id):wire(0,"progress",{id:round.id,progress:sanitizedProgress(value)});
  }
  function receiveResult(from, value, id) {
    if(!host||id!==round?.id||!round.roster.some(p=>p.seat===from)||round.results.has(from)||round.disconnected.has(from)||
       clock()<round.deadline-200||!resultOk(value))return false;
    round.results.set(from,finishSnap(value));
    checkFinish();
    return true;
  }
  function checkFinish() {
    if(round?.roster.every(p=>round.results.has(p.seat)||round.disconnected.has(p.seat)))endRound();
  }
  function endRound(){
    if(!host||!round)return;
    timers.clearTimeout(finishTimer);
    finishTimer=null;
    const rows=round.roster.map(p=>({...p,result:round.results.get(p.seat)??null,
      state:round.results.has(p.seat)?"finished":round.disconnected.has(p.seat)?"disconnected":"unfinished"})).sort((a,b)=>
      (b.result?.score??-1)-(a.result?.score??-1)||(b.result?.accuracy??-1)-(a.result?.accuracy??-1)||a.seat-b.seat);
    for(const to of channels)wire(to,"results",{id:round.id,rows});
    round=null;
    for(const [key,p] of players)players.set(key,{...p,ready:false});
    onResults(rows);
    previewTrack=null;
    if(!coop()&&queue.length>1)queue.shift();
    queue=queue.filter(p=>!p.import||p.owner===0||channels.has(p.owner));
    applyQueue();
  }
  function reportResult(value){
    if(!round||!resultOk(value))return false;
    return host?receiveResult(seat,value,round.id):wire(0,"result",{id:round.id,result:finishSnap(value)});
  }
  function roster(next){
    if(closed||!rosterOk(next)||!next.some(p=>p.seat===seat))return false;
    const list=next.filter(p=>!removed.has(p.id)).map(p=>({seat:p.seat,id:p.id,name:p.name})).sort((a,b)=>a.seat-b.seat);
    for(const old of members)if(!list.some(p=>p.seat===old.seat&&p.id===old.id)){
      channels.delete(old.seat);
      players.delete(old.seat);builds.delete(old.seat);
      songEditors.delete(old.seat);coHosts.delete(old.seat);stageAccess.delete(old.seat);
      if(hostSeat===old.seat){hostSeat=0;coHosts.clear();}
      if(host && round?.roster.some(p=>p.seat===old.seat&&p.id===old.id)) round.disconnected.add(old.seat);
    }
    const changed=JSON.stringify(list)!==JSON.stringify(members);
    members=list;
    if(host&&changed){
      if(pending)stopSync("The room changed. Ready up again.");
      if(round)checkFinish();
      else for(const row of [...queue])if(row.import&&row.owner!==0&&!list.some(p=>p.seat===row.owner))dropImports(row.owner);
      publish();
    }
    return true;
  }
  function peerState(remote, state){
    if(closed||!seatOk(remote)||remote===seat||(!host&&remote!==0))return;
    if(state==="open"){
      if(channels.has(remote))return;
      channels.add(remote);
      if(!host)wire(0,"hello",{build:builds.get(seat)});
    }
    else if(state==="closed"||state==="failed"){
      if(!channels.delete(remote))return;
      players.delete(remote);builds.delete(remote);
      songEditors.delete(remote);coHosts.delete(remote);stageAccess.delete(remote);
      if(hostSeat===remote){hostSeat=0;coHosts.clear();}
      if(host&&pending)stopSync("A player lost connection. Ready up again.");
      dropImports(remote);
      if(host&&round?.roster.some(p=>p.seat===remote)){
        round.disconnected.add(remote);
        checkFinish();
      }
      if(!host&&round){round=null;onError("The host disconnected.");}
    }
    if(host)publish();
  }
  function receive(from,m){
    if(closed||!channels.has(from)||m?.protocol!=="wuffbeat-group-1")return;
    if(host){
      if(m.op==="hello"){
        if(members.some(p=>p.seat===from))builds.set(from,cleanBuild(m.build));
        publish();
      }
      else if(m.op==="choose"&&m.revision===revision)applyTrack(from,"add",m.track,null);
      else if(m.op==="mode")applyMode(from,m.value);
      else if(m.op==="campaign-team-access")installCampaignAccess(from,m.ids);
      else if(m.op==="preview-track")applyPreview(from,m.id);
      else if(m.op==="queue")applyTrack(from,m.action,m.track,m.meta);
      else if(m.op==="manage")applyManage(from,m.action,m.target,m.id);
      else if(m.op==="launch"&&m.revision===revision)startRoundFor(from);
      else if(m.op==="ready")installReady(from,m.difficulty,m.ready,m.revision);
      else if(m.op==="pong"&&pending&&m.id===pending.id){
        const guest=pending.guests.get(from), sent=guest?.sent.get(m.i), now=clock();
        if (sent===undefined||guest.samples.has(m.i)||!finite(m.stamp)||now<sent||now-sent>2500)return;
        guest.samples.set(m.i,{offset:m.stamp-(sent+now)/2,rtt:now-sent});
        if([...pending.guests.values()].every(g=>g.samples.size>=5))launch(pending);
      }else if(m.op==="progress")relayProgress(from,m.progress,m.id);
      else if(m.op==="result")receiveResult(from,m.result,m.id);
      return;
    }
    if(from!==0)return;
    if(m.op==="removed"){onRemoved();return;}
    if(m.op==="lobby"&&Number.isSafeInteger(m.view?.version)&&m.view.version>(view?.version??0)&&rosterOk(m.view.members)&&m.view.members.some(p=>p.seat===seat)){
      view=m.view;
      publish();
    }
    else if(m.op==="ping"&&Number.isSafeInteger(m.id)&&m.id>guestRound&&Number.isInteger(m.i)&&m.i>=0&&m.i<5)wire(0,"pong",{id:m.id,i:m.i,stamp:clock()});
    else if(m.op==="start")acceptStart(m);
    else if(m.op==="progress"&&round&&m.id===round.id&&m.seat!==seat&&round.roster.some(p=>p.seat===m.seat)&&progressOk(m.progress))onProgress(m.seat,sanitizedProgress(m.progress));
    else if(m.op==="results"&&round&&m.id===round.id&&Array.isArray(m.rows)&&m.rows.length===round.roster.length&&rosterOk(m.rows)&&m.rows.every(p=>round.roster.some(r=>r.seat===p.seat&&r.id===p.id)&&(p.result===null||resultOk(p.result)))){
      round=null;onResults(m.rows);
    }
  }
  function close(){
    if(closed)return;
    stopSync();
    timers.clearTimeout(finishTimer);
    closed=true;round=null;channels.clear();players.clear();
  }
  return {chooseTrack, choosePreview, editQueue, changeMode, setCampaignAccess, manage, startRound, setReady, roster, peerState, receive, reportProgress, reportResult, close, getState:()=>view};
}
