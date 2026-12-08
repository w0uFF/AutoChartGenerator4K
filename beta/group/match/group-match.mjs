import {selectCampaignRoute} from "../../../runtime/campaign-procedural-872.mjs";
import {BOSS_CHAPTER,BOSS_RIVAL,bossChallenge} from "../../../runtime/campaign-route-871.mjs";
import {coopCampaignCourse, coopCampaignAdvance} from "../../../runtime/coop-campaign.mjs?v=872";
import {pickPracticeBotDog} from "./practice-bot.mjs?v=850";
import { PLAYER_PLACES, ROOM_CAPACITY, isRoomPlace, isPlayerPlace, reconcileRoomPlaces, moveRoomMember, swapRoomMembers } from "./room-places.mjs?v=839";
import {countdownStep,validCountdownStep} from "../../../runtime/countdown-815.mjs?v=5";
import {cleanBuild,lobbyBuildStatus} from "./lobby-build.mjs?v=795";
export const DIFFICULTIES = Object.freeze(["easy","normal","hard","expert"]);
export const PRACTICE_BOT_STRENGTHS = Object.freeze(["easy","normal","hard","expert"]);
const LIMIT = 1_000_000;
export const GROUP_QUEUE_LIMIT = 12;
const finite = value => typeof value === "number" && Number.isFinite(value);
const seatOk = isRoomPlace;
const botSeatOk = value => Number.isInteger(value) && value >= ROOM_CAPACITY && value < ROOM_CAPACITY + PLAYER_PLACES;
const roomSeatOk = item => item.bot === true
  ? botSeatOk(item.seat) && isPlayerPlace(item.place) && mapIdOk(item.dogId) && PRACTICE_BOT_STRENGTHS.includes(item.strength)
  : seatOk(item.seat);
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
const rosterOk = (roster, round = false, allowBots = round) => Array.isArray(roster) && roster.length >= 1 && roster.length <= (round ? PLAYER_PLACES : ROOM_CAPACITY) && roster.every(item =>
  item && (allowBots ? roomSeatOk(item) : seatOk(item.seat) && !item.bot) && typeof item.id === "string" && item.id.length > 0 && item.id.length <= 96 &&
  typeof item.name === "string" && item.name.length <= 64
) && new Set(roster.map(item=>item.seat)).size === roster.length && new Set(roster.map(item=>item.id)).size === roster.length && (round || roster.some(item=>item.seat===0));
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
const watchDirection = new Set(["down","up","left","right","perspective"]);
function watchView(value){
  if(!value||!watchDirection.has(value.direction))return null;
  const within=(n,min,max,base)=>finite(n)?Math.min(max,Math.max(min,n)):base;
  return {direction:value.direction,speed:within(value.speed,.5,3,1.55),offset:within(value.offset,-250,250,0),
    visualOffset:within(value.visualOffset,-250,250,0),
    ...(mapIdOk(value.dogId)&&{dogId:value.dogId}),camera:{tilt:within(value.camera?.tilt,-100,200,80),depth:within(value.camera?.depth,-100,200,80),width:within(value.camera?.width,75,145,120)}};
}
function sanitizedProgress(value) {
  const stage = stageSnapshot(value.stage);
  return {...snap(value),time:value.time,...(stage&&{stage})};
}

export function createGroupMatch({seat, send, getTrack, build, dogRoster = [], campaignCatalog = null, rivalScores = null, campaignSeed = () => Date.now().toString(36), clock = () => performance.now(), timers = globalThis, onState = () => {},
  onStart = () => {}, onBossIntro = () => {}, onKick = () => {}, onRemoved = () => {}, onProgress = () => {}, onResults = () => {}, onError = () => {}, onDeparture = () => {}}) {
  if (!seatOk(seat) || typeof send !== "function" || typeof getTrack !== "function") throw Error("Invalid group match setup.");
  const host = seat === 0;
  let members = [], channels = new Set(), track = null, revision = 0, roundSerial = 0, guestRound = 0, lobbyVersion = 0;
  let players = new Map(), pending = null, intro = null, round = null, closed = false, finishTimer = null, lastSent = -Infinity;
  let view = null, hostSeat = 0;
  let places = new Map(), swapSerial = 0, botSerial = 0;
  const dogs = [...new Map(dogRoster.filter(dog=>mapIdOk(dog?.id)&&typeof dog.name==="string"&&dog.name.trim()).map(dog=>[dog.id,dog])).values()];
  const bots = new Map();
  const participants = () => [...members,...bots.values()];
  const viable = list => list.filter(p=>!p.bot&&p.connected).length>=2 || list.some(p=>p.bot);
  const rosterMatches = (a,b) => a.seat===b.seat&&a.id===b.id&&Boolean(a.bot)===Boolean(b.bot)&&(!a.bot||(a.strength===b.strength&&a.dogId===b.dogId));
  const chartForBot = () => track?.levels.includes("normal")?"normal":track?.levels[0];
  const botDogAssignments = () => {
    const used = new Set(members.flatMap(p=>p.dogId?[p.dogId]:[]));
    const assigned = new Map();
    const assign = (bot,dog) => {
      used.add(dog.id);
      assigned.set(bot.seat,{...bot,name:dog.name.slice(0,58)+" (Bot)",dogId:dog.id});
    };
    for(const bot of bots.values()){
      const dog=dogs.find(dog=>dog.id===bot.dogId&&!used.has(dog.id));
      if(dog)assign(bot,dog);
    }
    for(const bot of bots.values()){
      if(assigned.has(bot.seat))continue;
      const dog=pickPracticeBotDog(dogs,used);
      if(!dog)break;
      assign(bot,dog);
    }
    return assigned;
  };
  function addBot(place,strength="normal",dogId=null){
    if(!host||hostSeat!==seat||!canAct(seat)||coop()||!isPlayerPlace(place)||!PRACTICE_BOT_STRENGTHS.includes(strength)||
       [...places.values()].includes(place)||bots.size>=PLAYER_PLACES)return false;
    const id = "practice-bot-"+(++botSerial);
    let virtual=ROOM_CAPACITY;
    while(bots.has(virtual))virtual++;
    if(dogId&&(!dogs.some(dog=>dog.id===dogId)||[...botDogAssignments().values()].some(bot=>bot.dogId===dogId)||members.some(p=>p.dogId===dogId)))return false;
    bots.set(virtual,{seat:virtual,id,bot:true,strength,dogId});
    if(botDogAssignments().size!==bots.size){bots.delete(virtual);return false;}
    places.set(id,place);
    publish();
    return true;
  }
  function removeBot(place){
    if(!host||hostSeat!==seat||!canAct(seat)||!isPlayerPlace(place))return false;
    const bot=[...bots.values()].find(p=>places.get(p.id)===place);
    if(!bot)return false;
    bots.delete(bot.seat);places.delete(bot.id);
    publish();
    return true;
  }
  function setBotStrength(place,id,strength){
    if(!host||hostSeat!==seat||!canAct(seat)||coop()||!isPlayerPlace(place)||!PRACTICE_BOT_STRENGTHS.includes(strength))return false;
    const bot=[...bots.values()].find(p=>p.id===id&&places.get(p.id)===place);
    if(!bot)return false;
    if(bot.strength!==strength){
      bot.strength=strength;
      publish();
    }
    return true;
  }
  const swaps = new Map();
  const active = () => participants().filter(p=>isPlayerPlace(places.get(p.id))).sort((a,b)=>places.get(a.id)-places.get(b.id));
  const activeView = () => view?.members.filter(p=>isPlayerPlace(p.place)) ?? [];
  const clearSwap = request => { timers.clearTimeout(request.timer); swaps.delete(request.id); };
  const cancelSwaps = (...ids) => { for(const request of swaps.values())if(!ids.length||ids.includes(request.from)||ids.includes(request.to))clearSwap(request); };
  const commitPlaces = (next, ...ids) => {
    places=next;
    for(const id of ids){const row=members.find(p=>p.id===id);if(row)players.delete(row.seat);}
    cancelSwaps(...ids);
    publish();
  };
  function choosePlaceFor(from, place){
    if(!canAct(from)||!isRoomPlace(place))return false;
    const member=members.find(p=>p.seat===from);
    const fromPlace=places.get(member.id);
    if(fromPlace===place||!isRoomPlace(fromPlace))return false;
    const target=participants().find(p=>places.get(p.id)===place);
    if(target?.bot)return false;
    if(!target){const next=moveRoomMember(places,member.id,place);if(!next)return false;commitPlaces(next,member.id);return true;}
    if(target.seat!==0&&!channels.has(target.seat))return false;
    if([...swaps.values()].some(p=>[p.from,p.to].some(id=>id===member.id||id===target.id)))return false;
    const id=++swapSerial;
    const timer=timers.setTimeout(()=>{if(swaps.delete(id))publish();},20000);
    swaps.set(id,{id,from:member.id,to:target.id,fromPlace,toPlace:place,timer});
    publish();
    return true;
  }
  function answerSwapFor(from,id,accept){
    const request=swaps.get(id);
    if(!canAct(from)||!request||typeof accept!=="boolean")return false;
    const member=members.find(p=>p.seat===from);
    if(member.id!==request.to&&(accept||member.id!==request.from))return false;
    if(!accept){clearSwap(request);publish();return true;}
    const source=members.find(p=>p.id===request.from);
    const next=source&&(source.seat===0||channels.has(source.seat))&&swapRoomMembers(places,request);
    if(!next){clearSwap(request);publish();return false;}
    commitPlaces(next,request.from,request.to);
    return true;
  }
  function choosePlace(place){
    if(host)return choosePlaceFor(seat,place);
    return view?.phase==="lobby"&&isRoomPlace(place)&&wire(0,"choose-place",{place});
  }
  function answerSwap(id,accept){
    if(host)return answerSwapFor(seat,id,accept);
    return view?.phase==="lobby"&&Number.isSafeInteger(id)&&typeof accept==="boolean"&&wire(0,"answer-swap",{id,accept});
  }
  const songEditors = new Set(), coHosts = new Map(), removed = new Set();
  const isCoHost=seat=>coHosts.has(seat)&&members.some(p=>p.seat===seat&&p.id===coHosts.get(seat));
  const controlsLobby=seat=>seat===hostSeat||isCoHost(seat);
  const mayChooseSongs=seat=>controlsLobby(seat)||songEditors.has(seat);
  const clientControlsLobby=()=>view?.hostSeat===seat||view?.members.some(p=>p.seat===seat&&p.coHost===true);
  let queue=[], savedQueue=[], mode="ffa", previewTrack=null;
  let campaignCourse=null, campaignRun=null;
  const completedCollections=new Set(), previousRoutes=new Map();
  const stageAccess=new Map(), builds=new Map([[seat,cleanBuild(build)]]);
  const coop=()=>mode==="coop";
  const newCampaign=()=>coop()&&typeof campaignCatalog==="function"&&typeof rivalScores==="function";
  const activeConnected=()=>active().filter(p=>!p.bot&&(p.seat===0||channels.has(p.seat)));
  const currentStage=()=>campaignCourse?.stages[campaignRun?.index]??null;
  const stageDifficulty=()=>currentStage()?.difficulty??campaignCourse?.difficulty;
  const stageModifier=()=>currentStage()?.modifier??campaignCourse?.modifier;
  const selectedCampaignLevel=participant=>players.get(participant.seat)?.difficulty??campaignCourse?.baseDifficulty??campaignCourse?.difficulty??"normal";
  const highestCampaignLevel=levels=>DIFFICULTIES.reduce((hardest,level)=>levels.includes(level)?level:hardest,DIFFICULTIES[0]);
  const campaignChart=(level, stage)=>stage?.rivals.includes(BOSS_RIVAL)?bossChallenge(level):{difficulty:level,modifier:"standard"};
  function campaignStagePlan(){
    const stage=currentStage();
    if(!stage)return null;
    const levels=activeConnected().map(selectedCampaignLevel);
    const highest=highestCampaignLevel(levels);
    const isBoss=stage.rivals.includes(BOSS_RIVAL);
    const rivalDifficulties=stage.rivals.map((_,i)=>isBoss?stage.difficulty:levels[i]??highest);
    const rivalModifiers=stage.rivals.map(()=>isBoss?stage.modifier:"standard");
    const plan={...stage,rivalDifficulties,rivalModifiers};
    if(stage.allies?.length){
      plan.allyDifficulties=stage.allies.map(()=>stage.difficulty);
      plan.allyModifiers=stage.allies.map(()=>stage.modifier);
    }
    return plan;
  }
  function unreadyCampaignPlayers(){
    for(const [seat,player] of players)players.set(seat,{difficulty:player.difficulty,ready:false,look:null});
  }
  const coopView=()=>newCampaign()?{
    collections:campaignCatalog().filter(c=>campaignUnlocked(c)).map(c=>({id:c.id,title:c.title,locked:false})),
    ...(campaignCourse&&campaignRun&&{collection:campaignCourse.collection,difficulty:stageDifficulty(),baseDifficulty:campaignCourse.baseDifficulty,modifier:stageModifier(),
      index:campaignRun.index,length:campaignCourse.stages.length,attempts:campaignRun.attempts,teamChanged:!campaignTeamUnchanged(),trackIds:campaignCourse.stages.map(stage=>stage.track),stage:campaignStagePlan()})
  }:null;
  const campaignUnlocked=c=>{
    const routes=c.routes??(c.requires?.length?[c.requires]:[]);
    return !routes.length||routes.some(route=>route.every(id=>completedCollections.has(id)||
      activeConnected().length>=1&&activeConnected().every(p=>stageAccess.get(p.seat)?.includes("collection:"+id))));
  };
  const canPlay=(p)=>!coop()||Boolean(track&&(newCampaign()
    ? campaignTeamUnchanged()&&currentStage()?.track===track.id&&campaignCourse.team.includes(members.find(m=>m.seat===p)?.id)&&stageAccess.has(p)
    : stageAccess.get(p)?.includes(track.id)));
  function campaignTeamUnchanged(){
    const ids=activeConnected().map(p=>p.id);
    return campaignCourse&&ids.length===campaignCourse.team.length&&ids.every(id=>campaignCourse.team.includes(id));
  }
  function selectCampaignTrack(){
    const stage=currentStage(), found=stage&&localTrack(stage.track);
    queue=found?[{id:stage.track,title:String(found.title??stage.track).slice(0,120),owner:hostSeat}]:[];
    applyQueue();
  }
  function installCampaignCourse(from,collection,difficulty){
    if(!newCampaign()||!canAct(from)||!controlsLobby(from)||!DIFFICULTIES.includes(difficulty))return false;
    const c=campaignCatalog().find(c=>c.id===collection), playing=activeConnected();
    if(!c||!campaignUnlocked(c)||playing.length<1||!playing.every(p=>stageAccess.has(p.seat)))return false;
    const seed=campaignSeed(), key=collection+"/"+difficulty;
    const tracks=c.procedural?selectCampaignRoute({length:collection.slice(6),tracks:c.tracks,
      trackInfo:c.trackInfo,difficulty,seed,previous:previousRoutes.get(key)??[]}):c.tracks;
    if(!tracks.length)return false;
    const next=coopCampaignCourse({collection,difficulty,tracks,dogs:dogs.map(d=>d.id),
      players:playing.map(p=>({id:p.id,dog:p.dogId??"unknown"})),seed});
    if(!next||!next.stages.every(stage=>localTrack(stage.track)?.levels.includes(stage.difficulty??difficulty)))return false;
    if(c.procedural)previousRoutes.set(key,tracks);
    campaignCourse={...next,...((c.procedural||collection===BOSS_CHAPTER)&&{baseDifficulty:difficulty})};
    campaignRun={index:0,attempts:0,lastRound:0,wins:[]};
    revision++;unreadyCampaignPlayers();selectCampaignTrack();
    return true;
  }
  function setCampaignCourse(collection,difficulty="normal"){
    if(host)return installCampaignCourse(seat,collection,difficulty);
    if(!view?.campaign||view.phase!=="lobby"||!clientControlsLobby())return false;
    return wire(0,"campaign-course",{collection,difficulty});
  }
  const wire = (to, op, data = {}) => !closed && send(to, { protocol:"wuffbeat-group-1",op,...data });
  const publish = () => {
    if (host) {
      const botRows = botDogAssignments();
      for(const row of botRows.values())bots.get(row.seat).dogId=row.dogId;
      view = { version:++lobbyVersion, revision, hostSeat, mode, teamScoring:true, campaign:coopView(), track:track?.id ?? null, previewTrack, queue:queue.map(p=>({...p})),
        swaps:[...swaps.values()].map(({timer,...request})=>request),
        members:members.map(p=>({ ...p, place:places.get(p.id), build:builds.get(p.seat)??null, ...(coop()&&{unlockedStages:stageAccess.get(p.seat)??null}), canPickSong:mayChooseSongs(p.seat), coHost:isCoHost(p.seat), connected:p.seat===0||channels.has(p.seat),
          difficulty:players.get(p.seat)?.difficulty ?? null, ready:players.get(p.seat)?.ready===true })).concat(
          [...botRows.values()].map(bot=>({...bot,place:places.get(bot.id),connected:true,difficulty:chartForBot()??null,ready:Boolean(chartForBot())}))),
        phase:(pending||intro)?"syncing":round?"playing":"lobby", bossIntro:introView() };
      for(let to of channels) wire(to, "lobby", { view });
    }
    onBossIntro(view?.bossIntro??null);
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
    return host&&!closed&&!pending&&!intro&&!round&&(from===0||channels.has(from))&&members.some(p=>p.seat===from);
  }
  function applyQueue(){
    const row=queue[0];
    if(previewTrack===row?.id||!queue.some(song=>song.id===previewTrack))previewTrack=null;
    if(track?.id!==row?.id){
      track=row?(row.import?{id:row.id,levels:row.import.levels}:localTrack(row.id)):null;
      revision++;
      if(newCampaign())unreadyCampaignPlayers();
      else players.clear();
    }
    publish();
  }
  function applyMode(from,value){
    if(!canAct(from)||!controlsLobby(from)||!["ffa","coop"].includes(value)||value===mode)return false;
    if(value==="coop"){for(const bot of bots.values())places.delete(bot.id);bots.clear();}
    [queue,savedQueue]=[savedQueue,queue];
    mode=value;previewTrack=null;stageAccess.clear();campaignCourse=null;campaignRun=null;
    if(newCampaign())queue=[];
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
  function installCampaignAccess(from,ids,dogId){
    if(!coop()||!canAct(from)||!Array.isArray(ids)||ids.length>48||!ids.every(id=>mapIdOk(id)&&(newCampaign()?campaignCatalog().some(c=>"collection:"+c.id===id):!id.startsWith("import:")&&localTrack(id))))return false;
    if(newCampaign()&&dogs.some(d=>d.id===dogId))members.find(p=>p.seat===from).dogId=dogId;
    stageAccess.set(from,[...new Set(ids)]);
    if(newCampaign()&&players.has(from))players.set(from,{difficulty:players.get(from).difficulty,ready:false,look:null});
    else players.delete(from);
    publish();
    return true;
  }
  function setCampaignAccess(ids,dogId){
    if(host)return installCampaignAccess(seat,ids,dogId);
    if(view?.mode!=="coop"||view.phase!=="lobby")return false;
    return view.teamScoring===true&&wire(0,"campaign-team-access",{ids,dogId});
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
      if(newCampaign())return false;
      if(!controlsLobby(from)||action!=="add"||meta||!localTrack(id)||
         !active().filter(p=>p.seat===0||channels.has(p.seat)).every(p=>stageAccess.get(p.seat)?.includes(id)))return false;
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
      const departing=members.find(p=>p.seat===target);
      if(departing)cancelSwaps(departing.id);
      members=members.filter(p=>p.seat!==target);
      places=reconcileRoomPlaces(participants(),places);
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
  function installReady(from, difficulty, ready, against, look){
    if (!host || pending || intro || round || revision!==against || !DIFFICULTIES.includes(difficulty) ||
      !active().some(p=>p.seat===from) || from!==0&&!channels.has(from) || typeof ready!=="boolean")return false;
    const campaign=newCampaign();
    const actual=campaign?campaignChart(difficulty,currentStage()).difficulty:difficulty;
    if((!campaign||ready)&&!track?.levels.includes(actual)||ready&&!canPlay(from))return false;
    const member=members.find(p=>p.seat===from);
    const chosen=watchView(look);
    const priorDog=member.dogId;
    if(chosen?.dogId&&!newCampaign())member.dogId=chosen.dogId;
    if(botDogAssignments().size!==bots.size){member.dogId=priorDog;return false;}
    players.set(from,{difficulty,ready,look:ready?chosen:null});
    publish();
    return true;
  }
  function setReady(difficulty, ready, look) {
    if(closed || typeof ready!=="boolean")return false;
    if(host)return installReady(seat,difficulty,ready,revision,look);
    if(!DIFFICULTIES.includes(difficulty)||!channels.has(0)||view?.phase!=="lobby"||!activeView().some(p=>p.seat===seat))return false;
    const campaign=view.campaign;
    const actual=campaign?campaignChart(difficulty,campaign.stage).difficulty:difficulty;
    if((!campaign||ready)&&!localTrack(view.track)?.levels.includes(actual))return false;
    return wire(0,"ready",{revision:view.revision,difficulty,ready,look:watchView(look)});
  }
  function launch(sync){
    if(pending!==sync)return;
    const timing=localTrack(track.id)?.charts?.[newCampaign()?stageDifficulty():track.levels[0]]?.bpm;
    const step=countdownStep(timing);
    const deadline=clock()+Math.max(3500,step*3000+850);
    const assigned=botDogAssignments();
    const campaign=newCampaign();
    const roster=sync.roster.map(p=>{
      if(p.bot)return {...assigned.get(p.seat),place:places.get(p.id),difficulty:chartForBot(),look:null};
      const {difficulty:baseDifficulty,look}=players.get(p.seat);
      return {...p,place:places.get(p.id),look,...(campaign?{baseDifficulty,...campaignChart(baseDifficulty,currentStage())}:{difficulty:baseDifficulty})};
    });
    const rivalRound=campaign?{
      collection:campaignCourse.collection,difficulty:stageDifficulty(),baseDifficulty:campaignCourse.baseDifficulty,modifier:stageModifier(),index:campaignRun.index,stage:campaignStagePlan()
    }:null;
    let opponents=null, allies=null;
    if(rivalRound){
      try{
        const {stage}=rivalRound;
        const scoreTeam=(ids,difficulties,modifiers)=>{
          const groups=new Map();
          ids.forEach((id,index)=>{
            const difficulty=difficulties[index],modifier=modifiers[index],key=difficulty+"/"+modifier;
            if(!groups.has(key))groups.set(key,{difficulty,modifier,ids:[]});
            groups.get(key).ids.push(id);
          });
          const scores=new Map();
          for(const {difficulty,modifier,ids:groupIds} of groups.values()){
            const found=rivalScores(track.id,difficulty,groupIds,sync.id,modifier);
            if(!Array.isArray(found)||found.length!==groupIds.length||!found.every((r,i)=>r?.id===groupIds[i]))return null;
            for(const result of found)scores.set(result.id,result);
          }
          return ids.map(id=>scores.get(id));
        };
        opponents=scoreTeam(stage.rivals,stage.rivalDifficulties,stage.rivalModifiers);
        if(stage.allies?.length)allies=scoreTeam(stage.allies,stage.allyDifficulties,stage.allyModifiers);
      }
      catch{stopSync("The rivals could not load.");return;}
      if(!Array.isArray(opponents)||opponents.length!==rivalRound.stage.rivals.length||!opponents.every((r,i)=>
          r?.id===rivalRound.stage.rivals[i]&&r.finished===true&&resultOk(r))||
          (rivalRound.stage.allies?.length&&(!Array.isArray(allies)||allies.length!==rivalRound.stage.allies.length||
          !allies.every((r,i)=>r?.id===rivalRound.stage.allies[i]&&r.finished===true&&resultOk(r))))){
        stopSync("The rivals could not load.");return;
      }
    }
    for(const [remote,guest] of sync.guests){
      const best=[...guest.samples.values()].sort((a,b)=>a.rtt-b.rtt).slice(0,3).sort((a,b)=>a.offset-b.offset);
      const offset=best[Math.floor(best.length/2)]?.offset;
      wire(remote,"start",{id:sync.id,revision,track:track.id,mode,roster,deadline:offset==null?null:deadline+offset,remaining:deadline-clock(),countdownStep:step,...(rivalRound&&{rivalRound})});
    }
    timers.clearTimeout(sync.timer);
    pending=null;
    beginRound(sync.id,track.id,roster,deadline,mode,step,rivalRound,opponents,allies);
    publish();
  }
  function startRoundFor(from){
    const playing=active();
    if(!canAct(from) || !controlsLobby(from) || !track || newCampaign()&&!campaignTeamUnchanged() || !playing.length || (!newCampaign()&&!viable(view?.members??[])) ||
       lobbyBuildStatus(view?.members.filter(p=>!p.bot)??[]).older.length || !playing.every(p=>p.bot ? Boolean(chartForBot()) : (p.seat===0||channels.has(p.seat)) && canPlay(p.seat) && players.get(p.seat)?.ready))return false;
    cancelSwaps();
    const id=++roundSerial;
    if(newCampaign()&&currentStage()?.rivals.includes(BOSS_RIVAL)){
      intro={id,phase:"intro",playing,skipped:new Set(),watched:new Set(),ready:new Set()};
      publish();
      return true;
    }
    return syncStart(playing,id);
  }
  function introView(){
    if(!intro)return pending?.introState??null;
    const {id,phase,playing,skipped,watched,ready}=intro;
    return {id,phase,required:playing.map(p=>p.seat),skipped:[...skipped],watched:[...watched],ready:[...ready]};
  }
  function introAction(from,id,action){
    if(!intro||intro.id!==id||!intro.playing.some(p=>p.seat===from)||from!==0&&!channels.has(from))return false;
    const {playing,phase,skipped,watched,ready}=intro;
    if(phase==="intro"){
      if(action==="skip")skipped.add(from);
      else if(action==="ended")watched.add(from);
      else return false;
      if(playing.every(p=>skipped.has(p.seat))||playing.every(p=>watched.has(p.seat)))intro.phase="ready";
    }else{
      if(action!=="ready")return false;
      ready.add(from);
      if(playing.every(p=>ready.has(p.seat))){
        const introState=introView();
        intro=null;
        return syncStart(playing,id,introState);
      }
    }
    publish();
    return true;
  }
  function setBossIntroAction(action){
    if(closed||!["skip","ended","ready"].includes(action))return false;
    if(host)return introAction(seat,intro?.id,action);
    const state=view?.bossIntro;
    return state?.required.includes(seat)&&wire(0,"boss-intro-action",{id:state.id,action});
  }
  function cancelBossIntro(message){
    if(!intro)return;
    intro=null;
    for(const [key,p] of players)players.set(key,{...p,ready:false});
    publish();
    if(message)onError(message);
  }
  function syncStart(playing,id,introState=null){
    const current={id,introState,roster:playing.map(p=>({...p})),guests:new Map(),timer:null};
    pending=current;
    current.timer=timers.setTimeout(()=>stopSync("Could not sync every player. Try starting again."),3000);
    for(const member of members)if(member.seat!==0&&channels.has(member.seat))current.guests.set(member.seat,{required:playing.includes(member),sent:new Map(),samples:new Map()});
    publish();
    for(let i=0;i<5;i++)timers.setTimeout(()=>{
      if(pending!==current)return;
      for(const [to,guest] of current.guests){guest.sent.set(i,clock());wire(to,"ping",{id:current.id,i});}
      if(i===4&&![...current.guests.values()].some(guest=>guest.required))launch(current);
    },i*40);
    return true;
  }
  function startRound(){
    if(host)return startRoundFor(seat);
    if(view?.phase!=="lobby"||!clientControlsLobby()||(!view.campaign&&!viable(view.members))||!activeView().length||!activeView().every(p=>p.connected&&p.ready))return false;
    return wire(0,"launch",{revision:view.revision});
  }
  function beginRound(id, song, roster, deadline, roundMode="ffa", step=1, rivalRound=null, opponents=null, allies=null){
    round={id,song,roster,deadline,mode:roundMode,rivalRound,opponents,allies,results:new Map(),lastProgress:new Map(),positions:new Map(),lastScores:new Map(),departures:new Map(),disconnected:new Set()};
    lastSent=-Infinity;
    if(host){
      const seconds=Number(localTrack(song)?.duration);
      const timeout=Math.min(3_600_000,Math.max(30_000,Number.isFinite(seconds)?seconds*1000+25_000:900_000));
      finishTimer=timers.setTimeout(()=>endRound(),Math.max(0,deadline-clock())+timeout);
    }
    onStart({id,track:song,roster,deadline,seat,mode:roundMode,countdownStep:step,rivalRound,spectating:!roster.some(p=>p.seat===seat)});
  }
  function acceptStart(m){
    const playing=activeView(), watching=!playing.some(p=>p.seat===seat);
    if(host||round||!view||!Number.isSafeInteger(m.id)||m.id<=guestRound||m.revision!==view.revision||m.track!==view.track||!rosterOk(m.roster,true) ||
      m.roster.length!==playing.length || !m.roster.every(p=>playing.some(v=>rosterMatches(v,p)&&v.place===p.place)))return;
    const deadline=m.deadline==null&&watching&&finite(m.remaining)?clock()+m.remaining:m.deadline;
    const choice=localTrack(m.track), left=deadline-clock();
    if(!choice || !m.roster.every(p=>choice.levels.includes(p.difficulty))||!finite(left)||left<600||left>8000){
      onError("Missed the synced start. Return to the group lobby and try again.");
      return;
    }
    const plan=m.rivalRound;
    if(view.campaign&&(!plan||plan.stage?.track!==m.track||view.campaign.collection!==plan.collection||
      view.campaign.difficulty!==plan.difficulty||view.campaign.modifier!==plan.modifier||view.campaign.index!==plan.index||
      JSON.stringify(view.campaign.stage)!==JSON.stringify(plan.stage)||
      !m.roster.every(row=>{
        const chosen=playing.find(member=>member.seat===row.seat)?.difficulty;
        const expected=campaignChart(chosen,plan.stage);
        return !row.bot&&DIFFICULTIES.includes(chosen)&&row.baseDifficulty===chosen&&row.difficulty===expected.difficulty&&row.modifier===expected.modifier;
      })))return;
    if(!view.campaign&&plan)return;
    guestRound=m.id;
    beginRound(m.id,m.track,m.roster,deadline,m.mode===view.mode&&m.mode==="coop"?"coop":"ffa",validCountdownStep(m.countdownStep),plan);
  }
  function relayProgress(from, value, id) {
    if (!host||id!==round?.id||!round.roster.some(p=>p.seat===from)||round.results.has(from)||round.disconnected.has(from)||!progressOk(value))return false;
    const now=clock();
    if (now<(round.lastProgress.get(from)??-Infinity)+32 || value.time<(round.positions.get(from)??-Infinity))return false;
    round.lastProgress.set(from,now);
    round.positions.set(from,value.time);
    const progress=sanitizedProgress(value);
    if(progress.time>=0)round.lastScores.set(from,snap(progress));
    for(const to of channels)if(to!==from)wire(to,"progress",{id,seat:from,progress});
    if(from!==0)onProgress(from,progress);
    return true;
  }
  function reportProgress(value){
    if (!round||!round.roster.some(p=>p.seat===seat)||!progressOk(value)||clock()<lastSent+40)return false;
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
      ...(!round.results.has(p.seat)&&round.lastScores.has(p.seat)&&{partial:round.lastScores.get(p.seat)}),
      ...(round.disconnected.has(p.seat)&&{departureReason:round.departures.get(p.seat)??"connection"}),
      state:round.results.has(p.seat)?"finished":round.disconnected.has(p.seat)?"disconnected":"unfinished"})).sort((a,b)=>
      (b.result?.score??-1)-(a.result?.score??-1)||(b.result?.accuracy??-1)-(a.result?.accuracy??-1)||a.seat-b.seat);
    const advance=round.rivalRound&&coopCampaignAdvance(campaignCourse,campaignRun,{id:round.id,track:round.song,
      difficulty:round.rivalRound.difficulty,rivals:round.opponents,allies:round.allies,
      players:rows.map(r=>({id:r.id,finished:r.state==="finished",score:r.result?.score,accuracy:r.result?.accuracy}))});
    const campaignResult=advance?{...advance.result,done:advance.done,nextTrack:advance.nextTrack,
      rivals:round.opponents,...(round.allies&&{allies:round.allies}),collection:campaignCourse.collection,difficulty:stageDifficulty(),baseDifficulty:campaignCourse.baseDifficulty,modifier:stageModifier(),
      index:campaignRun.index,length:campaignCourse.stages.length}:null;
    for(const to of channels)wire(to,"results",{id:round.id,rows,...(campaignResult&&{campaignResult})});
    round=null;
    for(const [key,p] of players)players.set(key,{...p,ready:false});
    onResults(rows,campaignResult);
    if(advance){
      campaignRun=advance.run;
      if(advance.done)completedCollections.add(campaignCourse.collection);
      selectCampaignTrack();return;
    }
    previewTrack=null;
    if(!coop()&&queue.length>1)queue.shift();
    queue=queue.filter(p=>!p.import||p.owner===0||channels.has(p.owner));
    applyQueue();
  }
  function reportResult(value){
    if(!round||!round.roster.some(p=>p.seat===seat)||!resultOk(value))return false;
    return host?receiveResult(seat,value,round.id):wire(0,"result",{id:round.id,result:finishSnap(value)});
  }
  const departed=new Set();
  function announceDeparture(member, reason){
    if(!member||member.seat===seat||departed.has(member.id))return false;
    departed.add(member.id);
    if(round?.roster.some(row=>row.id===member.id))round.departures.set(member.seat,reason);
    onDeparture(member,reason);
    if(host)for(const to of channels)if(to!==member.seat)wire(to,"departure",{seat:member.seat,reason});
    return true;
  }
  function leaveRoom(){
    if(!host)return wire(0,"leave");
    let sent=false;
    for(const to of channels)sent=wire(to,"departure",{seat,reason:"left"})||sent;
    return sent;
  }
  function roster(next){
    if(closed||!rosterOk(next)||!next.some(p=>p.seat===seat))return false;
    const list=next.filter(p=>!removed.has(p.id)).map(p=>({seat:p.seat,id:p.id,name:p.name,...(members.find(old=>old.id===p.id)?.dogId&&{dogId:members.find(old=>old.id===p.id).dogId})})).sort((a,b)=>a.seat-b.seat);
    for(const old of members)if(!list.some(p=>p.seat===old.seat&&p.id===old.id)){
      if(host&&channels.has(old.seat))announceDeparture(old,"connection");
      channels.delete(old.seat);cancelSwaps(old.id);
      players.delete(old.seat);builds.delete(old.seat);
      songEditors.delete(old.seat);coHosts.delete(old.seat);stageAccess.delete(old.seat);
      if(hostSeat===old.seat){hostSeat=0;coHosts.clear();}
      if(host && round?.roster.some(p=>p.seat===old.seat&&p.id===old.id)) round.disconnected.add(old.seat);
    }
    const changed=JSON.stringify(list)!==JSON.stringify(members);
    members=list;
    if(host){
      while(members.length+bots.size>ROOM_CAPACITY){
        const bot=[...bots.values()].at(-1);
        bots.delete(bot.seat);places.delete(bot.id);
      }
      places=reconcileRoomPlaces(participants(),places);
    }
    if(host&&changed){
      if(intro&&!campaignTeamUnchanged())cancelBossIntro("The team changed. Ready up again.");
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
      if(host){const member=members.find(p=>p.seat===remote);if(member)departed.delete(member.id);}
      if(!host)wire(0,"hello",{build:builds.get(seat)});
    }
    else if(state==="closed"||state==="failed"){
      if(!channels.delete(remote))return;
      if(host)announceDeparture(members.find(p=>p.seat===remote),"connection");
      players.delete(remote);builds.delete(remote);
      songEditors.delete(remote);coHosts.delete(remote);stageAccess.delete(remote);
      if(hostSeat===remote){hostSeat=0;coHosts.clear();}
      if(host&&intro?.playing.some(p=>p.seat===remote))cancelBossIntro("A player lost connection. Ready up again.");
      if(host&&pending?.guests.get(remote)?.required)stopSync("A player lost connection. Ready up again.");
      if(host){const member=members.find(p=>p.seat===remote);if(member)cancelSwaps(member.id);}
      dropImports(remote);
      if(host&&round?.roster.some(p=>p.seat===remote)){
        round.disconnected.add(remote);
        checkFinish();
      }
      if(!host&&(round||view?.bossIntro)){round=null;onBossIntro(null);onError("The host disconnected.");}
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
      else if(m.op==="campaign-team-access")installCampaignAccess(from,m.ids,m.dogId);
      else if(m.op==="campaign-course")installCampaignCourse(from,m.collection,m.difficulty);
      else if(m.op==="preview-track")applyPreview(from,m.id);
      else if(m.op==="queue")applyTrack(from,m.action,m.track,m.meta);
      else if(m.op==="manage")applyManage(from,m.action,m.target,m.id);
      else if(m.op==="launch"&&m.revision===revision)startRoundFor(from);
      else if(m.op==="boss-intro-action")introAction(from,m.id,m.action);
      else if(m.op==="ready")installReady(from,m.difficulty,m.ready,m.revision,m.look);
      else if(m.op==="choose-place")choosePlaceFor(from,m.place);
      else if(m.op==="answer-swap")answerSwapFor(from,m.id,m.accept);
      else if(m.op==="pong"&&pending&&m.id===pending.id){
        const guest=pending.guests.get(from), sent=guest?.sent.get(m.i), now=clock();
        if (sent===undefined||guest.samples.has(m.i)||!finite(m.stamp)||now<sent||now-sent>2500)return;
        guest.samples.set(m.i,{offset:m.stamp-(sent+now)/2,rtt:now-sent});
        if([...pending.guests.values()].some(g=>g.required)&&[...pending.guests.values()].every(g=>!g.required||g.samples.size>=5))launch(pending);
      }else if(m.op==="progress")relayProgress(from,m.progress,m.id);
      else if(m.op==="result")receiveResult(from,m.result,m.id);
      else if(m.op==="leave")announceDeparture(members.find(p=>p.seat===from),"left");
      return;
    }
    if(from!==0)return;
    if(m.op==="removed"){onRemoved();return;}
    if(m.op==="departure"&&seatOk(m.seat)&&["left","connection"].includes(m.reason)){
      announceDeparture(view?.members.find(p=>p.seat===m.seat&&!p.bot),m.reason);return;
    }
    if(m.op==="lobby"&&Number.isSafeInteger(m.view?.version)&&m.view.version>(view?.version??0)&&rosterOk(m.view.members,false,true)&&m.view.members.some(p=>p.seat===seat)){
      view=m.view;
      publish();
    }
    else if(m.op==="ping"&&Number.isSafeInteger(m.id)&&m.id>guestRound&&Number.isInteger(m.i)&&m.i>=0&&m.i<5)wire(0,"pong",{id:m.id,i:m.i,stamp:clock()});
    else if(m.op==="start")acceptStart(m);
    else if(m.op==="progress"&&round&&m.id===round.id&&m.seat!==seat&&round.roster.some(p=>p.seat===m.seat)&&progressOk(m.progress))onProgress(m.seat,sanitizedProgress(m.progress));
    else if(m.op==="results"&&round&&m.id===round.id&&Array.isArray(m.rows)&&m.rows.length===round.roster.length&&rosterOk(m.rows,true)&&m.rows.every(p=>round.roster.some(r=>rosterMatches(r,p))&&(p.result===null||resultOk(p.result))&&(p.partial===undefined||p.result===null&&resultOk(p.partial)))){
      const summary=m.campaignResult;
      if(round.rivalRound&&(!summary||summary.collection!==round.rivalRound.collection||
          summary.difficulty!==round.rivalRound.difficulty||summary.index!==round.rivalRound.index||
          typeof summary.won!=="boolean"||typeof summary.complete!=="boolean"||
          !Array.isArray(summary.rivals)||summary.rivals.length!==round.rivalRound.stage.rivals.length||
          !summary.rivals.every((r,i)=>r?.id===round.rivalRound.stage.rivals[i]&&resultOk(r))||
          (round.rivalRound.stage.allies?.length&&(!Array.isArray(summary.allies)||
            summary.allies.length!==round.rivalRound.stage.allies.length||
            !summary.allies.every((r,i)=>r?.id===round.rivalRound.stage.allies[i]&&resultOk(r))))))return;
      round=null;onResults(m.rows,summary??null);
    }
  }
  function close(){
    if(closed)return;
    stopSync();
    intro=null;onBossIntro(null);
    timers.clearTimeout(finishTimer);
    cancelSwaps();closed=true;round=null;channels.clear();players.clear();bots.clear();
  }
  const reportBotProgress = (virtual,value) => host&&botSeatOk(virtual)&&round?.roster.some(p=>p.bot&&p.seat===virtual)&&relayProgress(virtual,value,round.id);
  const finishBot = (virtual,value) => host&&botSeatOk(virtual)&&round?.roster.some(p=>p.bot&&p.seat===virtual)&&receiveResult(virtual,value,round.id);
  return {addBot,removeBot,setBotStrength,reportBotProgress,finishBot,leaveRoom,choosePlace, answerSwap, chooseTrack, choosePreview, editQueue, changeMode, setCampaignAccess, setCampaignCourse, manage, startRound, setReady, setBossIntroAction, roster, peerState, receive, reportProgress, reportResult, close, getState:()=>view};
}
