import {lobbyGameModeChange} from "./lobby-game-mode.mjs";
import {campaignRivalTeam} from "../../../runtime/campaign-rival-variety.mjs?v=910";
import {SCROLL_MIN_LEAD,SCROLL_MAX_LEAD} from "../../../runtime/scroll-speed.mjs?v=905";
import {cleanCoopCheckpoint,coopProfileKeyOK,coopPair,newerCoopCheckpoint} from "./coop-checkpoint.mjs?v=hero-multi-preview";
import {perkOffers,validPerkDraft,replaceRetiredRisk,roguePerk,roguePlayerModifier} from "../../../runtime/rogue-intermission.mjs?v=billie-shields";
import {selectCampaignRoute} from "../../../runtime/campaign-procedural-872.mjs?v=billie-shields";
import {BOSS_CHAPTER,BOSS_RIVAL,bossChallenge} from "../../../runtime/campaign-route-871.mjs";
import {coopCampaignCourse, coopCampaignAdvance} from "../../../runtime/coop-campaign.mjs?v=hero-multi-preview";
import {pickPracticeBotDog} from "./practice-bot.mjs?v=billie-shields";
import { PLAYER_PLACES, ROOM_CAPACITY, isRoomPlace, isPlayerPlace, reconcileRoomPlaces, moveRoomMember, swapRoomMembers } from "./room-places.mjs?v=839";
import {countdownStep,validCountdownStep} from "../../../runtime/countdown-815.mjs?v=5";
import {cleanBuild,lobbyBuildStatus} from "./lobby-build.mjs?v=795";
export const DIFFICULTIES = Object.freeze(["easy","normal","hard","expert"]);
export const PRACTICE_BOT_STRENGTHS = Object.freeze(["easy","normal","hard","expert"]);
const LIMIT = 1_000_000;
const GUITAR_MAX_SCORE = 100_000_000;
const guitarFretsOk = value => value === 4 || value === 5;
const guitarRoomOptions = (game, frets) => game === "wuffmania" && frets === null || game === "wuffhero" && guitarFretsOk(frets);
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
export function roundScoreboard(rows, {guitar=false}={}) {
  const ranked=rows.filter(row=>row.state==="finished"&&resultOk(row.result,guitar)).sort((a,b)=>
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
const resultOk = (v,guitar=false) => v && Number.isSafeInteger(v.score) && v.score >= 0 && v.score <= (guitar?GUITAR_MAX_SCORE:LIMIT) &&
  finite(v.accuracy) && v.accuracy >= 0 && v.accuracy <= 100 && Number.isSafeInteger(v.maxCombo) && v.maxCombo >= 0 && v.maxCombo <= LIMIT &&
  (v.counts===undefined||countsOk(v.counts));
const progressOk = (v,guitar=false) => v && resultOk(v,guitar) && finite(v.time) && v.time >= -10 && v.time < 36_000;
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
  return {direction:value.direction,speed:within(value.speed,SCROLL_MIN_LEAD,SCROLL_MAX_LEAD,1.55),offset:within(value.offset,-250,250,0),
    visualOffset:within(value.visualOffset,-250,250,0),
    ...(mapIdOk(value.dogId)&&{dogId:value.dogId}),camera:{tilt:within(value.camera?.tilt,-100,200,80),depth:within(value.camera?.depth,-100,200,80),width:within(value.camera?.width,75,145,120)}};
}
function sanitizedProgress(value) {
  const stage = stageSnapshot(value.stage);
  return {...snap(value),time:value.time,...(stage&&{stage})};
}

function pickVotedCard(options,votes,random){
  const tally=new Map();
  for(const vote of votes)if(options.includes(vote))tally.set(vote,(tally.get(vote)??0)+1);
  if(!tally.size)return null;
  const max=Math.max(...tally.values()), tied=options.filter(id=>tally.get(id)===max);
  return tied.length===1?tied[0]:tied[Math.min(tied.length-1,Math.max(0,Math.floor(random()*tied.length)))];
}

export function createGroupMatch({seat, send, getTrack, build, dogRoster = [], campaignCatalog = null, rivalScores = null, campaignSeed = () => Date.now().toString(36), clock = () => performance.now(), timers = globalThis, onState = () => {},
  guitarMultiplayer = false, strategicCoop = false, campaignAutoFlow = false, readCheckpoint = () => null, saveCheckpoint = () => false,
  chargeLoadout = () => null, quoteLoadout = null, consumeOwnedLoadout = null,
  loadoutRandom = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]/4294967296, perkRandom = loadoutRandom,
  runIdentity = () => globalThis.crypto.randomUUID(),
  onCampaignAccess = () => {}, onStart = () => {}, onBossIntro = () => {}, onKick = () => {}, onRemoved = () => {}, onProgress = () => {}, onResults = () => {}, onError = () => {}, onDeparture = () => {}}) {
  if (!seatOk(seat) || typeof send !== "function" || typeof getTrack !== "function") throw Error("Invalid group match setup.");
  const host = seat === 0;
  let members = [], channels = new Set(), track = null, revision = 0, roundSerial = 0, guestRound = 0, lobbyVersion = 0;
  let watchRequest = null;
  let players = new Map(), pending = null, intro = null, round = null, closed = false, finishTimer = null, lastSent = -Infinity;
  const shopping=new Set();
  let view = null, hostSeat = 0, gameMode = "wuffmania", frets = null;
  const guitarPeers=new Set();
  const guitarPeersReady=()=>[...channels].every(peer=>guitarPeers.has(peer));
  const vrPresent = new Set();
  let lastFlatMode="wuffmania";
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
    if(gameMode==="kibble-run"||!host||hostSeat!==seat||!canAct(seat)||coop()||!isPlayerPlace(place)||!PRACTICE_BOT_STRENGTHS.includes(strength)||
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
    if(gameMode==="kibble-run"||!host||hostSeat!==seat||!canAct(seat)||coop()||!isPlayerPlace(place)||!PRACTICE_BOT_STRENGTHS.includes(strength))return false;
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
    for(const id of ids){const row=members.find(p=>p.id===id);if(row){players.delete(row.seat);shopping.delete(row.seat);}}
    cancelSwaps(...ids);
    publish();
  };
  function choosePlaceFor(from, place){
    if(gameMode==="kibble-run"||!canAct(from)||!isRoomPlace(place))return false;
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
  let campaignCourse=null, campaignRun=null, checkpoint=null, voteKey="", lineupKey="";
  const coopProfiles=new Map(), savedCampaigns=new Map(), queriedPairs=new Set(), answeredPairs=new Set(), votes=new Map();
  const completedCollections=new Set(), previousRoutes=new Map();
  const loadoutKinds=["none","second-chance","high-stakes"];
  const loadoutVotes=new Map();
  let loadoutBallot=null, loadoutBallotSerial=0;
  let localOffer=null, localAuthorization=null, approvedFunding=null, preflightFunding=null, sponsoredRun=null;
  const personalLoadout=()=>typeof consumeOwnedLoadout==="function";
  const loadoutOffers=new Map();
  const CHOICE_WINDOW_MS=10_000;
  let loadoutDeadline=null, perkDeadline=null, campaignKickoff=null;
  function resetDeadline(which){
    const window=which==="loadout"?loadoutDeadline:perkDeadline;
    if(window)timers.clearTimeout(window.timer);
    if(which==="loadout")loadoutDeadline=null;
    else perkDeadline=null;
  }
  function armDeadline(which,key){
    const current=which==="loadout"?loadoutDeadline:perkDeadline;
    if(current?.key===key)return;
    resetDeadline(which);
    const window={key,at:clock()+CHOICE_WINDOW_MS,timer:null};
    if(which==="loadout")loadoutDeadline=window;
    else perkDeadline=window;
    window.timer=timers.setTimeout(()=>{
      if(closed||(which==="loadout"?loadoutDeadline:perkDeadline)!==window)return;
      publish();
    },CHOICE_WINDOW_MS);
  }
  const timeLeft=window=>window?Math.max(0,Math.ceil(window.at-clock())):null;
  function requestCampaignKickoff(){
    const matchRevision=revision;
    if(campaignKickoff!==null)timers.clearTimeout(campaignKickoff);
    campaignKickoff=timers.setTimeout(()=>{
      campaignKickoff=null;
      if(!closed&&revision===matchRevision&&newCampaign())startRoundFor(hostSeat);
    },0);
  }
  function resetLoadoutBallot(){resetDeadline("loadout");loadoutBallot=null;loadoutVotes.clear();loadoutOffers.clear();}
  const stageAccess=new Map(), builds=new Map([[seat,cleanBuild(build)]]);
  const coop=()=>mode==="coop";
  const newCampaign=()=>coop()&&typeof campaignCatalog==="function"&&typeof rivalScores==="function";
  const activeConnected=()=>active().filter(p=>!p.bot&&(p.seat===0||channels.has(p.seat)));
  const strategic=()=>newCampaign()&&strategicCoop;
  const profileKey=player=>coopProfiles.get(player?.seat)??null;
  const foundersPresent=()=>Boolean(checkpoint&&checkpoint.founders.every(row=>activeConnected().some(player=>profileKey(player)===row.key)));
  const currentStage=()=>checkpoint&&checkpoint.status!=="active"?null:campaignCourse?.stages[campaignRun?.index]??null;
  function checkpointKey(snapshot){return coopPair(snapshot?.founders?.map(row=>row.key));}
  function checkpointSupported(value){
    const snapshot=cleanCoopCheckpoint(value);
    const activeGame=host?gameMode:view?.gameMode??"wuffmania";
    const collection=snapshot&&(snapshot.gameMode??"wuffmania")===activeGame&&campaignCatalog().find(c=>c.id===snapshot.collection);
    if(!collection||!snapshot.order.every(id=>collection.tracks.includes(id)&&localTrack(id)))return null;
    const final=collection.tracks.at(-1);
    if(collection.procedural && (snapshot.order.at(-1)!==final||snapshot.order.length!==(collection.id==="route-all"?collection.tracks.length:Number(collection.id.slice(6))+1)))return null;
    if(!collection.procedural&&snapshot.order.join("|")!==collection.tracks.join("|"))return null;
    if(snapshot.choice?.kind==="rival"&&(!collection.procedural&&snapshot.choice.options.some(row=>row.track!==snapshot.order[snapshot.index])||
        snapshot.choice.options.some(row=>!collection.tracks.includes(row.track)||snapshot.order.slice(0,snapshot.index).includes(row.track)||
          row.track===final&&collection.procedural||!dogs.some(d=>d.id===row.dog))))return null;
    if(snapshot.choice?.kind==="perk"&&snapshot.choice.options.some(row=>!roguePerk(row.id)))return null;
    if(snapshot.perk&&!roguePerk(snapshot.perk)||snapshot.lead&&!dogs.some(d=>d.id===snapshot.lead))return null;
    return snapshot;
  }
  function rememberCheckpoint(snapshot){
    const pair=checkpointKey(snapshot);
    if(!pair)return false;
    const prior=savedCampaigns.get(pair);
    const newest=newerCoopCheckpoint(snapshot,prior);
    if(newest===prior)return false;
    savedCampaigns.set(pair,newest);
    return true;
  }
  function checkpointCandidates(){
    if(!strategic()||checkpoint)return [];
    return [...savedCampaigns.values()].filter(saved=>saved.status==="active"&&
      saved.founders.every(founder=>activeConnected().some(player=>profileKey(player)===founder.key&&
        (player.seat===seat||answeredPairs.has(checkpointKey(saved)+":"+player.id)))))
      .sort((a,b)=>b.created-a.created||b.version-a.version);
  }
  function requestCheckpoints(sendRemote){
    if(!strategic()||checkpoint)return;
    const ready=activeConnected().filter(profileKey);
    for(let i=0;i<ready.length;i++)for(let j=i+1;j<ready.length;j++){
      const rows=[ready[i],ready[j]], keys=rows.map(profileKey), pair=coopPair(keys);
      if(!pair)continue;
      if(rows.some(row=>row.seat===seat)&&!queriedPairs.has(pair+":0")){
        queriedPairs.add(pair+":0");
        const saved=checkpointSupported(readCheckpoint(keys,host?gameMode:view?.gameMode));
        if(saved&&checkpointKey(saved)===pair)rememberCheckpoint(saved);
      }
      for(const row of sendRemote?rows.filter(row=>row.seat!==seat):[]){
        const key=pair+":"+row.id;
        if(!queriedPairs.has(key)&&wire(row.seat,"coop-checkpoint-query",{keys}))queriedPairs.add(key);
      }
    }
  }
  function storeCheckpoint(bump=true){
    if(!checkpoint)return;
    if(bump)checkpoint.version++;
    const snapshot=cleanCoopCheckpoint(checkpoint);
    if(!snapshot)return;
    rememberCheckpoint(snapshot);
    const own=profileKey(members.find(row=>row.seat===seat));
    if(own&&snapshot.founders.some(row=>row.key===own))saveCheckpoint(snapshot,own);
    for(const to of channels){
      if(snapshot.founders.some(row=>row.key===profileKey(members.find(p=>p.seat===to))))wire(to,"coop-checkpoint-save",{snapshot});
    }
  }
  function availableRivals(playing){
    const teammates=new Set(playing.map(row=>row.dogId));
    return dogs.map(dog=>dog.id).filter(id=>id!==BOSS_RIVAL&&!teammates.has(id));
  }
  function rankCoopRivals(available,preferred=[]){
    const lastSeen=new Map();
    for(const [index,lineup] of (checkpoint.rivalHistory??[]).entries())
      for(const dog of lineup??[])lastSeen.set(dog,index);
    const order=[...new Set([...preferred,...available])].filter(dog=>available.includes(dog));
    const ranked=order.sort((a,b)=>(lastSeen.get(a)??-1)-(lastSeen.get(b)??-1));
    return ranked;
  }
  function refreshStrategicCourse(){
    if(!checkpoint||pending||intro||round)return;
    campaignRun={index:checkpoint.index,attempts:checkpoint.attempts,lastRound:checkpoint.lastRound,wins:checkpoint.wins};
    const playing=activeConnected().filter(profileKey);
    if(!playing.length)return;
    const lineup=playing.map(p=>[p.id,profileKey(p),p.dogId]).map(parts=>parts.join(":")).join("|");
    if(lineupKey!==lineup){
      lineupKey=lineup;
      revision++;unreadyCampaignPlayers();
    }
    const rebuilt=coopCampaignCourse({collection:checkpoint.collection,difficulty:checkpoint.difficulty,tracks:checkpoint.order,
      dogs:dogs.map(d=>d.id),players:playing.map(p=>({id:p.id,dog:p.dogId??"unknown"})),seed:checkpoint.seed});
    if(!rebuilt)return;
    const activeStage=rebuilt.stages[checkpoint.index];
    if(activeStage){
      const available=availableRivals(playing);
      if(!activeStage.rivals.includes(BOSS_RIVAL)){
        const count=activeStage.rivals.length;
        const lead=available.includes(checkpoint.lead)?checkpoint.lead:null;
        if(lead){
          const ranked=rankCoopRivals(available,activeStage.rivals);
          activeStage.rivals=[lead,...ranked.filter(id=>id!==lead)].slice(0,count);
        }else{
          activeStage.rivals=campaignRivalTeam({roster:available,count,history:checkpoint.rivalHistory??[],
            seed:checkpoint.seed+":"+checkpoint.index+":"+activeStage.track});
        }
      }
      if(checkpoint.perk)activeStage.perk=checkpoint.perk;
      if(checkpoint.loadout.kind==="high-stakes"&&checkpoint.index>=Math.floor((checkpoint.order.length-1)/2))activeStage.stake="high-stakes";
    }
    campaignCourse={...rebuilt,baseDifficulty:checkpoint.difficulty};
    const roster=playing.map(p=>profileKey(p)).sort().join(":");
    if(voteKey!==roster){
      voteKey=roster;
      for(const key of votes.keys())if(!playing.some(row=>profileKey(row)===key))votes.delete(key);
    }
  }
  function showStrategicTrack(){
    refreshStrategicCourse();
    if(checkpoint?.choice||checkpoint?.status!=="active"||!foundersPresent()){
      queue=[];
      applyQueue();return;
    }
    selectCampaignTrack();
  }
  function installCoopResume(from,id){
    if(!strategic()||!canAct(from)||!controlsLobby(from)||checkpoint)return false;
    const saved=checkpointCandidates().find(row=>row.id===id);
    if(!saved)return false;
    checkpoint=structuredClone(saved);
    if(gameMode==="wuffhero")frets=checkpoint.frets;
    sponsoredRun=null;resetLoadoutBallot();votes.clear();resetDeadline("perk");voteKey="";lineupKey="";
    roundSerial=Math.max(roundSerial,checkpoint.lastRound);
    if(checkpoint.choice?.kind==="rival"){
      checkpoint.choice=buildCoopPerkDraft(checkpoint.order[checkpoint.index]==="cat-boss-finale");
    }else if(checkpoint.choice?.kind==="perk"){
      const boss=checkpoint.order[checkpoint.index]==="cat-boss-finale";
      if(!validPerkDraft(checkpoint.choice.options,{boss}))checkpoint.choice=buildCoopPerkDraft(boss);
      else checkpoint.choice.options=replaceRetiredRisk(checkpoint.choice.options,checkpoint.seed,checkpoint.index);
    }
    revision++;unreadyCampaignPlayers();storeCheckpoint(false);showStrategicTrack();return true;
  }
  function resumeCoop(id){
    if(host)return installCoopResume(seat,id);
    return view?.phase==="lobby"&&clientControlsLobby()&&wire(0,"coop-resume",{id});
  }
  function buildCoopPerkDraft(boss){
    const index=checkpoint.index;
    const options=perkOffers({seed:checkpoint.seed,index,boss,previousHadNeutral:checkpoint.lastDraftHadNeutral});
    checkpoint.lastDraftHadNeutral=options.some(card=>card.kind==="neutral");
    return {kind:"perk",index,options};
  }
  function openStrategicChoice(){
    const c=campaignCatalog().find(row=>row.id===checkpoint?.collection);
    if(!c||checkpoint.index===checkpoint.order.length)return;
    checkpoint.lead=null;checkpoint.perk=null;votes.clear();resetDeadline("perk");
    checkpoint.choice=buildCoopPerkDraft(checkpoint.order[checkpoint.index]==="cat-boss-finale");
  }
  function installCoopVote(from,index,kind,id,runId){
    if(!strategic()||!canAct(from)||!foundersPresent()||checkpoint?.status!=="active"||
       campaignAutoFlow&&(checkpoint.id!==runId||loadoutBallot)||checkpoint.choice?.index!==index||
       kind!=="perk"||checkpoint.choice.kind!==kind||!checkpoint.choice.options.some(option=>option.id===id))return false;
    const voters=activeConnected(), player=voters.find(row=>row.seat===from);
    if(!player||!profileKey(player)||!voters.every(profileKey))return false;
    votes.set(profileKey(player),id);
    if(campaignAutoFlow)armDeadline("perk",checkpoint.id+":"+index);
    publish();
    return true;
  }
  function settleCoopVotes(){
    if(!checkpoint?.choice||!foundersPresent())return false;
    const voters=activeConnected();
    if(!voters.length||!voters.every(profileKey))return false;
    const expired=campaignAutoFlow&&timeLeft(perkDeadline)===0;
    if(!expired&&!voters.every(row=>votes.has(profileKey(row))))return false;
    const {options}=checkpoint.choice;
    const winner=pickVotedCard(options.map(option=>option.id),voters.map(row=>votes.get(profileKey(row))),perkRandom);
    if(!winner){if(expired)resetDeadline("perk");return false;}
    checkpoint.perk=winner;checkpoint.choice=null;
    resetDeadline("perk");votes.clear();revision++;unreadyCampaignPlayers();storeCheckpoint();
    return true;
  }
  function voteCoop(index,kind,id){
    if(host)return installCoopVote(seat,index,kind,id,checkpoint?.id);
    return view?.phase==="lobby"&&wire(0,"coop-choice-vote",{index,kind,id,...(campaignAutoFlow&&{runId:view.campaign?.runId})});
  }
  const stageDifficulty=()=>currentStage()?.difficulty??campaignCourse?.difficulty;
  const stageModifier=()=>currentStage()?.modifier??campaignCourse?.modifier;
  const selectedCampaignLevel=participant=>players.get(participant.seat)?.difficulty??campaignCourse?.baseDifficulty??campaignCourse?.difficulty??"normal";
  const highestCampaignLevel=levels=>DIFFICULTIES.reduce((hardest,level)=>levels.includes(level)?level:hardest,DIFFICULTIES[0]);
  function campaignChart(level,stage){
    const base=stage?.rivals.includes(BOSS_RIVAL)?bossChallenge(level):{difficulty:level,modifier:"standard"};
    return {...base,modifier:roguePlayerModifier(base.modifier,stage?.perk)};
  }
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
  function ballotOffers(playing){
    return playing.flatMap(row=>{
      const offer=loadoutOffers.get(profileKey(row));
      return offer?[{...offer,seat:row.seat,name:row.name,owner:profileKey(row)}]:[];
    });
  }
  function ballotQuotes(ballot,playing){
    if(personalLoadout()){
      const offers=ballotOffers(playing);
      return Object.fromEntries(loadoutKinds.map(kind=>[kind,{allowed:kind==="none"||offers.some(row=>row.kind===kind),fromStock:kind!=="none"&&offers.some(row=>row.kind===kind),cost:0}]));
    }
    const payer=playing.find(row=>row.seat===seat&&profileKey(row));
    const founders=foundersPresent()?playing.filter(row=>checkpoint.founders.some(founder=>founder.key===profileKey(row))):playing.slice(0,2);
    const canPay=payer&&founders.includes(payer);
    return Object.fromEntries(loadoutKinds.map(kind=>{
      if(kind==="none")return [kind,{allowed:true,fromStock:false,cost:0}];
      const quote=canPay?quoteLoadout(kind,ballot.difficulty,ballot.length):null;
      const fromStock=quote?.allowed===true&&quote.fromStock===true;
      const cost=Number.isSafeInteger(quote?.cost)&&quote.cost>=0&&quote.cost<=10000?quote.cost:0;
      return [kind,{allowed:quote?.allowed===true,fromStock,cost}];
    }));
  }
  const allowedLoadouts=quotes=>loadoutKinds.filter(kind=>quotes[kind].allowed);
  function loadoutBallotView(){
    if(!loadoutBallot)return null;
    const playing=activeConnected(), quotes=ballotQuotes(loadoutBallot,playing), allowed=allowedLoadouts(quotes);
    return {...loadoutBallot,quotes,allowed,...(campaignAutoFlow&&{remainingMs:timeLeft(loadoutDeadline)}),...(personalLoadout()&&{personal:true,offers:ballotOffers(playing).map(({seat,kind})=>({seat,kind}))}),
      eligible:playing.filter(profileKey).map(row=>row.seat),
      votes:playing.flatMap(row=>{
        const kind=loadoutVotes.get(profileKey(row));
        return allowed.includes(kind)?[{seat:row.seat,kind}]:[];
      })};
  }
  function installLoadoutBallot(from,collection,difficulty){
    if(typeof quoteLoadout!=="function"||!strategic()||!canAct(from)||!controlsLobby(from)||!DIFFICULTIES.includes(difficulty))return false;
    const course=campaignCatalog().find(c=>c.id===collection&&c.procedural&&campaignUnlocked(c));
    if(!course)return false;
    if(loadoutBallot?.collection===collection&&loadoutBallot.difficulty===difficulty){publish();return true;}
    const length=collection==="route-all"?course.tracks.length:Number(collection.slice(6))+1;
    if(!Number.isInteger(length)||length<4)return false;
    resetLoadoutBallot();
    loadoutBallot={id:++loadoutBallotSerial,collection,difficulty,length};
    revision++;unreadyCampaignPlayers();publish();return true;
  }
  function setLoadoutBallot(collection,difficulty){
    if(host)return installLoadoutBallot(seat,collection,difficulty);
    return Boolean(view?.campaign?.strategic&&view.phase==="lobby"&&clientControlsLobby()&&wire(0,"coop-loadout-ballot",{collection,difficulty}));
  }
  function installLoadoutCancellation(from,id){
    if(!loadoutBallot||loadoutBallot.id!==id||!canAct(from)||!controlsLobby(from))return false;
    resetLoadoutBallot();revision++;unreadyCampaignPlayers();publish();return true;
  }
  function cancelLoadoutBallot(){
    if(host)return installLoadoutCancellation(seat,loadoutBallot?.id);
    const ballot=view?.campaign?.loadoutBallot;
    return Boolean(ballot&&view.phase==="lobby"&&clientControlsLobby()&&wire(0,"coop-loadout-cancel",{id:ballot.id}));
  }
  function refreshLoadoutBallot(){
    if(!host||!loadoutBallot||!strategic())return false;
    publish();return true;
  }
  function installLoadoutVote(from,id,kind){
    if(!strategic()||!loadoutBallot||!canAct(from)||id!==loadoutBallot.id)return false;
    const playing=activeConnected(), key=profileKey(playing.find(row=>row.seat===from));
    if(!key||kind!==null&&!allowedLoadouts(ballotQuotes(loadoutBallot,playing)).includes(kind))return false;
    if(kind===null)loadoutVotes.delete(key);
    else{
      loadoutVotes.set(key,kind);
      if(campaignAutoFlow)armDeadline("loadout",id);
    }
    publish();return true;
  }
  function voteLoadout(kind){
    const ballot=host?loadoutBallot:view?.campaign?.loadoutBallot;
    if(!ballot||kind!==null&&!loadoutKinds.includes(kind))return false;
    if(host)return installLoadoutVote(seat,ballot.id,kind);
    return Boolean(view.phase==="lobby"&&ballot.eligible.includes(seat)&&wire(0,"coop-loadout-vote",{id:ballot.id,kind}));
  }
  function installLoadoutOffer(from,ballotId,kind,offerId){
    if(!personalLoadout()||!strategic()||!loadoutBallot||!canAct(from)||loadoutBallot.id!==ballotId)return false;
    const player=activeConnected().find(row=>row.seat===from), key=profileKey(player);
    if(!key||kind!==null&&(!loadoutKinds.includes(kind)||kind==="none"||!coopProfileKeyOK(offerId)))return false;
    const previous=loadoutOffers.get(key);
    if(kind===null)loadoutOffers.delete(key);
    else loadoutOffers.set(key,{kind,offerId});
    if(previous&&previous.kind!==kind&&!ballotOffers(activeConnected()).some(row=>row.kind===previous.kind)){
      for(const [voter,vote] of loadoutVotes)if(vote===previous.kind)loadoutVotes.delete(voter);
    }
    publish();return true;
  }
  function offerLoadout(kind){
    if(!personalLoadout()||kind!==null&&(!loadoutKinds.includes(kind)||kind==="none"))return false;
    const ballot=host?loadoutBallot:view?.campaign?.loadoutBallot;
    const owner=host?profileKey(activeConnected().find(row=>row.seat===seat)):view?.members.find(row=>row.seat===seat)?.coopProfile;
    if(!ballot||!owner||(!host&&(view.phase!=="lobby"||!ballot.eligible.includes(seat))))return false;
    const quote=kind===null?null:quoteLoadout(kind,ballot.difficulty,ballot.length);
    if(kind!==null&&(quote?.allowed!==true||quote.fromStock!==true))return false;
    const offerId=kind===null?null:globalThis.crypto.randomUUID();
    const previous=localOffer;
    localOffer=kind===null?null:{id:offerId,kind,owner};
    const sent=host?installLoadoutOffer(seat,ballot.id,kind,offerId):wire(0,"coop-loadout-offer",{id:ballot.id,kind,offerId});
    if(!sent)localOffer=previous;
    return sent;
  }
  function resolveLoadoutBallot(collection,difficulty,playing){
    if(loadoutBallot?.collection!==collection||loadoutBallot.difficulty!==difficulty)return null;
    const allowed=allowedLoadouts(ballotQuotes(loadoutBallot,playing));
    const votes=playing.map(row=>loadoutVotes.get(profileKey(row)));
    const expired=campaignAutoFlow&&timeLeft(loadoutDeadline)===0;
    if(!expired&&!votes.every(kind=>allowed.includes(kind)))return null;
    return pickVotedCard(allowed,votes,loadoutRandom);
  }
  function maybeStartVotedLoadout(){
    if(!campaignAutoFlow||!loadoutBallot||!loadoutDeadline||!canAct(hostSeat))return false;
    const playing=activeConnected(), {collection,difficulty}=loadoutBallot;
    if(playing.length<2||!playing.every(profileKey))return false;
    // Do not sample a tied result until committing the ballot.
    const allowed=allowedLoadouts(ballotQuotes(loadoutBallot,playing));
    const picks=playing.map(row=>loadoutVotes.get(profileKey(row))).filter(kind=>allowed.includes(kind));
    const expired=timeLeft(loadoutDeadline)===0;
    if(!picks.length){if(expired)resetDeadline("loadout");return false;}
    if(!expired&&picks.length<playing.length)return false;
    // This is the machine running the authority, even when lobby leadership was transferred.
    if(!installCampaignCourse(seat,collection,difficulty,"none",true)){
      resetDeadline("loadout");
      onError("Could not start this campaign. Check the profiles and vote again.");
      return false;
    }
    requestCampaignKickoff();
    return true;
  }
  function loadoutSponsor(){
    return checkpoint?.loadout.personal?activeConnected().find(row=>profileKey(row)===checkpoint.loadout.owner):null;
  }
  function loadoutNeedsOriginalHost(){
    return checkpoint?.loadout.funded===false&&!checkpoint.loadout.personal&&
      !activeConnected().some(row=>row.seat===seat&&profileKey(row)===checkpoint.loadout.owner);
  }
  function currentFundingDescriptor(){
    const c=view?.campaign, l=c?.loadout, stage=view?.bossIntro;
    if(!l?.personal||l.funded!==false||l.owner!==view.members.find(row=>row.seat===seat)?.coopProfile||
      !coopProfileKeyOK(l.offerId)||!coopProfileKeyOK(c.runId)||!DIFFICULTIES.includes(c.baseDifficulty)||
      !Number.isInteger(c.length)||c.length<4||c.length>80||!loadoutKinds.includes(l.kind)||l.kind==="none")return null;
    return {runId:c.runId,offerId:l.offerId,kind:l.kind,level:c.baseDifficulty,length:c.length,owner:l.owner,
      ...(stage&&{roundId:stage.id})};
  }
  function authorizeLoadout(){
    const funding=currentFundingDescriptor();
    if(!personalLoadout()||!funding||!["lobby","syncing"].includes(view.phase))return false;
    const quote=quoteLoadout(funding.kind,funding.level,funding.length,funding.runId);
    if(quote?.allowed!==true||quote.fromStock!==true)return false;
    localAuthorization={runId:funding.runId,offerId:funding.offerId,owner:funding.owner};
    if(host)return installSponsorAuthorization(seat,funding.runId,funding.offerId);
    return wire(0,"coop-loadout-authorize",{runId:funding.runId,offerId:funding.offerId});
  }
  function installSponsorAuthorization(from,runId,offerId){
    if(!canAct(from)||checkpoint?.id!==runId||checkpoint.loadout.offerId!==offerId||
      checkpoint.loadout.funded!==false||loadoutSponsor()?.seat!==from)return false;
    sponsoredRun={runId,seat:from};
    publish();return true;
  }
  const loadoutAuthorized=()=>Boolean(checkpoint?.loadout.funded!==false||
    checkpoint.loadout.personal===true&&sponsoredRun?.runId===checkpoint.id&&sponsoredRun.seat===loadoutSponsor()?.seat);
  function approveFundingForReady(){
    const funding=currentFundingDescriptor();
    if(!funding)return true;
    const offered=localOffer?.id===funding.offerId&&localOffer.kind===funding.kind&&localOffer.owner===funding.owner;
    const authorized=localAuthorization?.runId===funding.runId&&localAuthorization.offerId===funding.offerId&&localAuthorization.owner===funding.owner;
    if(!offered&&!authorized){onError("Confirm that you want to supply your owned gear before starting.");return false;}
    const quote=quoteLoadout(funding.kind,funding.level,funding.length,funding.runId);
    if(quote?.allowed!==true||quote.fromStock!==true){onError("Your offered gear is no longer in stock.");return false;}
    approvedFunding=funding;return true;
  }
  const sameFunding=(a,b)=>a&&b&&["runId","offerId","kind","level","length","owner","roundId"].every(key=>a[key]===b[key]);
  function checkPersonalPayment(funding){
    if(!personalLoadout()||!sameFunding(funding,approvedFunding)||!sameFunding(funding,currentFundingDescriptor())||
      view?.bossIntro?.returnVote||!view?.bossIntro?.ready.includes(seat))return false;
    const quote=quoteLoadout(funding.kind,funding.level,funding.length,funding.runId);
    return quote?.allowed===true&&quote.fromStock===true;
  }
  function markPersonalPaid(funding,cost){
    if(checkpoint?.id!==funding.runId||checkpoint.loadout.offerId!==funding.offerId||checkpoint.loadout.funded!==false||
      !Number.isSafeInteger(cost)||cost<0||cost>10000)return false;
    checkpoint.loadout.stake=cost;
    delete checkpoint.loadout.funded;
    storeCheckpoint();
    return true;
  }
  function checkPersonalSync(sync){
    if(checkpoint?.loadout.funded!==false||!checkpoint.loadout.personal)return true;
    const sponsor=loadoutSponsor();
    if(!sponsor){stopSync("The player who offered the winning gear left.");return false;}
    if(sync.funding?.validated)return true;
    if(sync.funding)return false;
    const l=checkpoint.loadout;
    const funding={runId:checkpoint.id,offerId:l.offerId,kind:l.kind,level:checkpoint.difficulty,length:checkpoint.order.length,owner:l.owner,roundId:sync.id};
    sync.funding={sponsor:sponsor.seat,value:funding,validated:false,started:false};
    if(sponsor.seat===seat){
      if(!checkPersonalPayment(funding)){stopSync("The offered run gear could not be confirmed.");return false;}
      sync.funding.validated=true;
      return true;
    }
    if(!wire(sponsor.seat,"coop-loadout-preflight",{funding}))stopSync("Could not reach the player who offered the winning gear.");
    return false;
  }
  function finishPersonalPreflight(from,funding,ok){
    const sync=pending, request=sync?.funding;
    if(!request||request.validated||from!==request.sponsor||!sameFunding(funding,request.value))return;
    if(ok!==true){stopSync("The offered gear is no longer available. Ask the sponsor or choose another run.");return;}
    request.validated=true;
    launch(sync);
  }
  function finishPersonalCharge(from,funding,ok,cost){
    const request=round?.funding??pending?.funding;
    if(!request?.started||from!==request.sponsor||!sameFunding(funding,request.value))return;
    if(ok!==true||!markPersonalPaid(request.value,cost)){
      if(ok!==true)onError("The sponsor couldn't use their gear. The run is not advanced.");
      return;
    }
    if(round)round.funding=null;
    publish();
  }
  function fundHostLoadout(){
    if(checkpoint?.loadout.funded!==false||checkpoint.loadout.personal)return true;
    if(loadoutNeedsOriginalHost())return false;
    const paid=chargeLoadout(checkpoint.id,checkpoint.loadout.kind,checkpoint.difficulty,checkpoint.order.length);
    if(!paid?.ok)return false;
    checkpoint.loadout.stake=paid.cost;
    delete checkpoint.loadout.funded;
    storeCheckpoint();
    return true;
  }
  const coopView=()=>newCampaign()?{
    strategic:strategic(),
    ...(campaignAutoFlow&&{automaticStart:true}),
    ...(strategic()&&typeof quoteLoadout==="function"&&{loadoutBallot:loadoutBallotView()}),
    collections:campaignCatalog().filter(c=>campaignUnlocked(c)).map(c=>({id:c.id,title:c.title,locked:false,procedural:Boolean(c.procedural),...(c.procedural&&{length:c.id==="route-all"?c.tracks.length:Number(c.id.slice(6))+1})})),
    ...(strategic()&&{resumable:checkpointCandidates().slice(0,4).map(row=>({id:row.id,collection:row.collection,index:row.index,
      length:row.order.length,founders:row.founders.map(founder=>({...founder}))}))}),
    ...(campaignCourse&&campaignRun&&{collection:campaignCourse.collection,difficulty:stageDifficulty(),baseDifficulty:campaignCourse.baseDifficulty,modifier:stageModifier(),
      index:campaignRun.index,length:campaignCourse.stages.length,attempts:campaignRun.attempts,
      teamChanged:checkpoint?!foundersPresent():!campaignTeamUnchanged(),
      ...(checkpoint?{runId:checkpoint.id,runStatus:checkpoint.status,lineupChanged:checkpoint.teamChanged,loadout:{...checkpoint.loadout},loadoutNeedsOriginalHost:loadoutNeedsOriginalHost(),loadoutNeedsSponsor:checkpoint.loadout.funded===false&&checkpoint.loadout.personal===true&&!loadoutSponsor(),
        loadoutAuthorized:loadoutAuthorized(),founderKeys:checkpoint.founders.map(row=>row.key),
        decision:checkpoint.choice&&{kind:checkpoint.choice.kind,index:checkpoint.choice.index,
          options:checkpoint.choice.options.map(row=>({id:row.id})),
          ...(campaignAutoFlow&&{remainingMs:timeLeft(perkDeadline)}),
          votes:activeConnected().flatMap(player=>votes.has(profileKey(player))?[{seat:player.seat,id:votes.get(profileKey(player))}]:[])}}:
        {trackIds:campaignCourse.stages.map(stage=>stage.track)}),
      ...(checkpoint?.choice&&foundersPresent()&&currentStage()&&{rivalPreview:currentStage().rivals}),
      stage:checkpoint?.choice||checkpoint&&!foundersPresent()?null:campaignStagePlan()})
  }:null;
  const campaignUnlocked=c=>{
    const routes=c.routes??(c.requires?.length?[c.requires]:[]);
    return !routes.length||routes.some(route=>route.every(id=>completedCollections.has(gameMode+":"+id)||
      activeConnected().length>=1&&activeConnected().every(p=>stageAccess.get(p.seat)?.includes("collection:"+id))));
  };
  const canPlay=(p)=>!coop()||Boolean(track&&(newCampaign()
    ? campaignTeamUnchanged()&&currentStage()?.track===track.id&&campaignCourse.team.includes(members.find(m=>m.seat===p)?.id)&&stageAccess.has(p)
    : stageAccess.get(p)?.includes(track.id)));
  function campaignTeamUnchanged(){
    if(checkpoint)return foundersPresent()&&activeConnected().length>=2&&activeConnected().every(profileKey);
    const ids=activeConnected().map(p=>p.id);
    return campaignCourse&&ids.length===campaignCourse.team.length&&ids.every(id=>campaignCourse.team.includes(id));
  }
  function selectCampaignTrack(){
    const stage=currentStage(), found=stage&&localTrack(stage.track);
    queue=found?[{id:stage.track,title:String(found.title??stage.track).slice(0,120),owner:hostSeat}]:[];
    applyQueue();
  }
  function installCampaignCourse(from,collection,difficulty,loadout="none",automatic=false){
    if(!newCampaign()||!canAct(from)||(!automatic&&!controlsLobby(from))||!DIFFICULTIES.includes(difficulty))return false;
    const c=campaignCatalog().find(c=>c.id===collection), playing=activeConnected();
    if(!c||!campaignUnlocked(c)||playing.length<1||!playing.every(p=>stageAccess.has(p.seat)))return false;
    const seed=campaignSeed(), key=collection+"/"+difficulty;
    const tracks=c.procedural?selectCampaignRoute({length:collection.slice(6),tracks:c.tracks,
      trackInfo:c.trackInfo,difficulty,seed,previous:previousRoutes.get(key)??[]}):c.tracks;
    if(!tracks.length)return false;
    const next=coopCampaignCourse({collection,difficulty,tracks,dogs:dogs.map(d=>d.id),
      players:playing.map(p=>({id:p.id,dog:p.dogId??"unknown"})),seed});
    if(!next||!next.stages.every(stage=>localTrack(stage.track)?.levels.includes(stage.difficulty??difficulty)))return false;
    if(strategic()&&c.procedural){
      if(playing.length<2||!playing.every(profileKey))return false;
      const usedBallot=typeof quoteLoadout==="function";
      if(usedBallot){if(from!==seat)return false;loadout=resolveLoadoutBallot(collection,difficulty,playing);}
      if(!loadoutKinds.includes(loadout))return false;
      const root=foundersPresent()?playing.filter(row=>checkpoint.founders.some(founder=>founder.key===profileKey(row))):playing.slice(0,2);
      const founders=root.map(row=>({key:profileKey(row),name:row.name}));
      if(!coopPair(founders.map(row=>row.key)))return false;
      const personal=usedBallot&&personalLoadout()&&loadout!=="none";
      const sponsor=personal?ballotOffers(playing).filter(row=>row.kind===loadout).sort((a,b)=>a.seat-b.seat)[0]:null;
      const id=runIdentity(), owner=sponsor?.owner??founders.find(row=>row.key===profileKey(playing.find(row=>row.seat===(usedBallot?seat:from))))?.key;
      if(personal&&!sponsor)return false;
      if(loadout!=="none"&&(!owner||!usedBallot&&from!==seat))return false;
      let stake=0;
      if(loadout!=="none"&&!usedBallot){
        const paid=chargeLoadout(id,loadout,difficulty,tracks.length);
        if(!paid?.ok){onError("Could not buy this loadout. Check your medal points.");return false;}
        stake=paid.cost;
      }
      checkpoint={v:1,id,created:Date.now(),version:0,founders,collection,difficulty,seed,status:"active",order:[...tracks],index:0,attempts:0,lastRound:0,wins:[],
        ...(gameMode==="wuffhero"&&{gameMode,frets}),
        eligible:playing.map(profileKey),minLevels:{},teamChanged:false,lead:null,perk:null,choice:null,loadout:{kind:loadout,owner:owner??founders[0].key,stake,used:false,...(usedBallot&&loadout!=="none"&&{funded:false}),...(sponsor&&{personal:true,offerId:sponsor.offerId})}};
      sponsoredRun=sponsor?{runId:id,seat:sponsor.seat}:null;
      previousRoutes.set(key,tracks);
      resetLoadoutBallot();votes.clear();resetDeadline("perk");voteKey="";lineupKey="";revision++;unreadyCampaignPlayers();storeCheckpoint(false);showStrategicTrack();return true;
    }
    checkpoint=null;sponsoredRun=null;resetLoadoutBallot();votes.clear();resetDeadline("perk");
    if(c.procedural)previousRoutes.set(key,tracks);
    campaignCourse={...next,...((c.procedural||collection===BOSS_CHAPTER)&&{baseDifficulty:difficulty})};
    campaignRun={index:0,attempts:0,lastRound:0,wins:[]};
    revision++;unreadyCampaignPlayers();selectCampaignTrack();
    return true;
  }
  function setCampaignCourse(collection,difficulty="normal",loadout="none"){
    if(host)return installCampaignCourse(seat,collection,difficulty,loadout);
    if(!view?.campaign||view.phase!=="lobby"||!clientControlsLobby())return false;
    return loadout==="none"&&wire(0,"campaign-course",{collection,difficulty});
  }
  const wire = (to, op, data = {}) => !closed && send(to, { protocol:"wuffbeat-group-1",op,...data });
  const publish = () => {
    if (host) {
      if(strategic()){
        if(maybeStartVotedLoadout())return;
        if(!checkpoint)requestCheckpoints(false);
        if(checkpoint&&!pending&&!intro&&!round){
          refreshStrategicCourse();
          const chosen=!loadoutBallot&&settleCoopVotes();
          if(chosen)refreshStrategicCourse();
          const stage=!checkpoint.choice&&foundersPresent()?currentStage():null;
          const previous=track?.id??null, found=stage&&localTrack(stage.track);
          if(previous!==(found?.id??null)){
            queue=found?[{id:found.id,title:String(found.title??found.id).slice(0,120),owner:hostSeat}]:[];
            track=found;revision++;unreadyCampaignPlayers();
          }
          if(chosen&&campaignAutoFlow)requestCampaignKickoff();
        }
      }
      const botRows = botDogAssignments();
      for(const row of botRows.values())bots.get(row.seat).dogId=row.dogId;
      view = { version:++lobbyVersion, revision, hostSeat, mode, gameMode, frets, vrPresent:[...vrPresent], guitarReady:guitarPeersReady(), teamScoring:true, campaign:coopView(), track:track?.id ?? null, previewTrack, queue:queue.map(p=>({...p})),
        swaps:[...swaps.values()].map(({timer,...request})=>request),
        members:members.map(p=>({ ...p, place:places.get(p.id), build:builds.get(p.seat)??null, ...(coop()&&{unlockedStages:stageAccess.get(p.seat)??null,...(strategic()&&{coopProfile:profileKey(p)})}), canPickSong:mayChooseSongs(p.seat), coHost:isCoHost(p.seat), connected:p.seat===0||channels.has(p.seat),
          difficulty:players.get(p.seat)?.difficulty ?? null, ready:players.get(p.seat)?.ready===true, inShop:shopping.has(p.seat) })).concat(
          [...botRows.values()].map(bot=>({...bot,place:places.get(bot.id),connected:true,difficulty:chartForBot()??null,ready:Boolean(chartForBot())}))),
        ...(round?.gameMode==="wuffmania"&&{watchRound:{id:round.id,track:round.song}}),
        phase:(pending||intro)?"syncing":round?"playing":"lobby", bossIntro:introView() };
      for(let to of channels) wire(to, "lobby", { view });
      if(strategic()&&!checkpoint)requestCheckpoints(true);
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
    if(gameMode==="kibble-run"||!canAct(from)||!controlsLobby(from)||!["ffa","coop"].includes(value)||value===mode)return false;
    if(value==="coop"){for(const bot of bots.values())places.delete(bot.id);bots.clear();}
    [queue,savedQueue]=[savedQueue,queue];
    mode=value;for(const player of members)delete player.dogId;previewTrack=null;stageAccess.clear();campaignCourse=null;campaignRun=null;checkpoint=null;coopProfiles.clear();savedCampaigns.clear();queriedPairs.clear();answeredPairs.clear();sponsoredRun=null;resetLoadoutBallot();votes.clear();resetDeadline("perk");
    if(newCampaign())queue=[];
    if(!coop())queue=queue.filter(row=>!row.import||row.owner===0||channels.has(row.owner));
    revision++;players.clear();track=null;
    applyQueue();
    return true;
  }
  function applyVRPresence(from,active){
    if(gameMode!=="kibble-run"||typeof active!=="boolean"||
       !view.members.some(row=>row.seat===from&&row.connected)||vrPresent.has(from)===active)return false;
    if(active)vrPresent.add(from);else vrPresent.delete(from);
    publish();
    return true;
  }
  function setVRPresence(active){
    return host?applyVRPresence(seat,active):wire(0,"group-vr-presence",{active});
  }
  function changeMode(value){
    if(host)return applyMode(seat,value);
    if(view?.phase!=="lobby"||!clientControlsLobby())return false;
    return wire(0,"mode",{value});
  }
  function applyGameMode(from,game,count){
    if(game!==gameMode&&game!=="kibble-run"&&game!==lastFlatMode&&queue.some(row=>row.import))return false;
    if(game==="kibble-run"||gameMode==="kibble-run"){
      if(game===gameMode||!lobbyGameModeChange(view,from,game).ok||
         (game!=="kibble-run"&&(!guitarRoomOptions(game,count)||(game==="wuffhero"&&!guitarMultiplayer))))return false;
      gameMode=game;frets=count;if(game!=="kibble-run")lastFlatMode=game;vrPresent.clear();players.clear();cancelSwaps();revision++;
      publish();
      return true;
    }
    if(!guitarMultiplayer||!canAct(from)||from!==hostSeat||!guitarRoomOptions(game,count)||
       game===gameMode&&count===frets||coop()&&game!==gameMode&&(campaignCourse||loadoutBallot))return false;
    const changed=gameMode!==game;
    gameMode=game;frets=count;lastFlatMode=game;
    if(changed){savedCampaigns.clear();queriedPairs.clear();answeredPairs.clear();}
    if(checkpoint&&game==="wuffhero"){checkpoint.frets=count;storeCheckpoint();}
    if(coop())unreadyCampaignPlayers();else players.clear();
    revision++;publish();
    return true;
  }
  function changeGameMode(game,count=null){
    if(game==="kibble-run"||view?.gameMode==="kibble-run"){
      if(!lobbyGameModeChange(view,seat,game).ok)return false;
    }else if(!guitarMultiplayer||!guitarRoomOptions(game,count))return false;
    if(host)return applyGameMode(seat,game,count);
    if(view?.phase!=="lobby"||view.hostSeat!==seat)return false;
    return wire(0,"game-mode",{game,frets:count});
  }
  const availableHumanDog=(from,id)=>!members.some(row=>row.seat!==from&&row.dogId===id);
  function installCampaignAccess(from,ids,dogId,coopProfile,request){
    const reply=(status)=>{
      if(Number.isSafeInteger(request)&&request>0){
        if(from===seat)onCampaignAccess(request,status);
        else wire(from,"campaign-team-access-result",{request,status});
      }
      return status==="accepted";
    };
    if(!coop()||!canAct(from)||!Array.isArray(ids)||ids.length>48||!ids.every(id=>mapIdOk(id)&&(newCampaign()?campaignCatalog().some(c=>"collection:"+c.id===id):!id.startsWith("import:")&&localTrack(id))))return reply("unavailable");
    if(strategic()&&coopProfileKeyOK(coopProfile)&&[...coopProfiles].some(([other,key])=>other!==from&&key===coopProfile))return reply("unavailable");
    if(newCampaign()&&dogs.length&&(dogId!=null||Number.isSafeInteger(request))){
      if(!dogs.some(d=>d.id===dogId))return reply("unavailable");
      if(!availableHumanDog(from,dogId))return reply("dog-taken");
      members.find(p=>p.seat===from).dogId=dogId;
    }
    if(!ids.length&&dogId===null&&coopProfile===null&&request==null)members.find(p=>p.seat===from).dogId=null;
    if(strategic()&&coopProfileKeyOK(coopProfile))coopProfiles.set(from,coopProfile);
    else coopProfiles.delete(from);
    stageAccess.set(from,[...new Set(ids)]);
    if(newCampaign()&&players.has(from))players.set(from,{difficulty:players.get(from).difficulty,ready:false,look:null});
    else players.delete(from);
    publish();
    return reply("accepted");
  }
  function setCampaignAccess(ids,dogId,coopProfile,request){
    if(host)return installCampaignAccess(seat,ids,dogId,coopProfile,request);
    if(view?.mode!=="coop"||view.phase!=="lobby")return false;
    return view.teamScoring===true&&wire(0,"campaign-team-access",{ids,dogId,coopProfile,request});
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
      if(vrPresent.size)return false;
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
  function installShopOpen(from,open){
    if(!host||closed||typeof open!=="boolean"||!members.some(row=>row.seat===from)||
      (from!==seat&&!channels.has(from))||open&&!canAct(from))return false;
    if(shopping.has(from)===open)return true;
    if(open){
      shopping.add(from);
      const old=players.get(from);
      if(old)players.set(from,{...old,ready:false,look:null});
    }else shopping.delete(from);
    publish();return true;
  }
  function setShopOpen(open){
    if(closed||typeof open!=="boolean")return false;
    if(host)return installShopOpen(seat,open);
    return Boolean(view?.members.some(row=>row.seat===seat&&row.connected&&!row.bot)&&(!open||view.phase==="lobby")&&
      wire(0,"shop-open",{open}));
  }
  function installReady(from, difficulty, ready, against, look){
    if (!host || pending || intro || round || ready&&(loadoutBallot||shopping.has(from)) || revision!==against || !DIFFICULTIES.includes(difficulty) ||
      !active().some(p=>p.seat===from) || from!==0&&!channels.has(from) || typeof ready!=="boolean")return false;
    const campaign=newCampaign();
    const actual=campaign?campaignChart(difficulty,currentStage()).difficulty:difficulty;
    if((!campaign||ready)&&!track?.levels.includes(actual)||ready&&!canPlay(from))return false;
    const member=members.find(p=>p.seat===from);
    let chosen=watchView(look);
    const priorDog=member.dogId;
    if(!newCampaign()&&dogs.length&&(ready||priorDog)){
      const preferred=chosen?.dogId??priorDog;
      const assignedDogs=new Set([...botDogAssignments().values()].map(row=>row.dogId));
      const available=d=>availableHumanDog(from,d.id)&&!assignedDogs.has(d.id);
      const dog=dogs.find(d=>d.id===preferred&&available(d))??dogs.find(d=>d.id===priorDog&&available(d))??dogs.find(available);
      if(!dog)return false;
      member.dogId=dog.id;
      if(chosen)chosen={...chosen,dogId:dog.id};
    }else if(chosen?.dogId&&!newCampaign()&&availableHumanDog(from,chosen.dogId))member.dogId=chosen.dogId;
    if(campaign&&chosen&&member.dogId)chosen={...chosen,dogId:member.dogId};
    if(botDogAssignments().size!==bots.size){member.dogId=priorDog;return false;}
    players.set(from,{difficulty,ready,look:ready?chosen:null});
    publish();
    return true;
  }
  function setReady(difficulty, ready, look) {
    if(closed || typeof ready!=="boolean" || ready&&(view?.campaign?.loadoutBallot||view?.members.find(row=>row.seat===seat)?.inShop))return false;
    if(host)return installReady(seat,difficulty,ready,revision,look);
    if(!DIFFICULTIES.includes(difficulty)||!channels.has(0)||view?.phase!=="lobby"||!activeView().some(p=>p.seat===seat))return false;
    const campaign=view.campaign;
    const actual=campaign?campaignChart(difficulty,campaign.stage).difficulty:difficulty;
    if((!campaign||ready)&&!localTrack(view.track)?.levels.includes(actual))return false;
    return wire(0,"ready",{revision:view.revision,difficulty,ready,look:watchView(look)});
  }
  function launch(sync){
    if(pending!==sync)return;
    if(!checkPersonalSync(sync))return;
    if(gameMode==="wuffhero"&&!guitarPeersReady()){stopSync("Everyone needs a build that supports WuffHero multiplayer.");return;}
    const timing=localTrack(track.id)?.charts?.[newCampaign()?stageDifficulty():track.levels[0]]?.bpm;
    const step=countdownStep(timing);
    const deadline=clock()+Math.max(3500,step*3000+850);
    const assigned=botDogAssignments();
    const campaign=newCampaign();
    const roster=sync.roster.map(p=>{
      if(p.bot)return {...assigned.get(p.seat),place:places.get(p.id),difficulty:chartForBot(),look:null};
      const {difficulty:baseDifficulty,look}=players.get(p.seat);
      return {...p,place:places.get(p.id),look,...(checkpoint&&{coopProfile:profileKey(p)}),...(campaign?{baseDifficulty,...campaignChart(baseDifficulty,currentStage())}:{difficulty:baseDifficulty})};
    });
    const rivalRound=campaign?{
      collection:campaignCourse.collection,difficulty:stageDifficulty(),baseDifficulty:campaignCourse.baseDifficulty,modifier:stageModifier(),index:campaignRun.index,stage:campaignStagePlan()
    }:null;
    let opponents=null, allies=null;
    if(rivalRound){
      try{
        const {stage}=rivalRound;
        const scoreTeam=(ids,difficulties,modifiers,augment=undefined)=>{
          const groups=new Map();
          ids.forEach((id,index)=>{
            const difficulty=difficulties[index],modifier=modifiers[index],key=difficulty+"/"+modifier;
            if(!groups.has(key))groups.set(key,{difficulty,modifier,ids:[]});
            groups.get(key).ids.push(id);
          });
          const scores=new Map();
          for(const {difficulty,modifier,ids:groupIds} of groups.values()){
            const found=rivalScores(track.id,difficulty,groupIds,sync.id,modifier,{...augment,gameMode,frets});
            if(!Array.isArray(found)||found.length!==groupIds.length||!found.every((r,i)=>r?.id===groupIds[i]))return null;
            for(const result of found)scores.set(result.id,result);
          }
          return ids.map(id=>scores.get(id));
        };
        opponents=scoreTeam(stage.rivals,stage.rivalDifficulties,stage.rivalModifiers,{perk:stage.perk??null,stake:stage.stake??null,
          ...(stage.rivals.includes(BOSS_RIVAL)&&{bossBaseLevel:rivalRound.baseDifficulty??stage.rivalLevel??campaignCourse.difficulty}),
          ...(roguePerk(stage.perk)?.bossOnly&&{baseDifficulty:rivalRound.baseDifficulty})});
        if(stage.allies?.length)allies=scoreTeam(stage.allies,stage.allyDifficulties,stage.allyModifiers);
      }
      catch{stopSync("The rivals could not load.");return;}
      if(!Array.isArray(opponents)||opponents.length!==rivalRound.stage.rivals.length||!opponents.every((r,i)=>
          r?.id===rivalRound.stage.rivals[i]&&r.finished===true&&resultOk(r,gameMode==="wuffhero"))||
          (rivalRound.stage.allies?.length&&(!Array.isArray(allies)||allies.length!==rivalRound.stage.allies.length||
          !allies.every((r,i)=>r?.id===rivalRound.stage.allies[i]&&r.finished===true&&resultOk(r,gameMode==="wuffhero"))))){
        stopSync("The rivals could not load.");return;
      }
    }
    if(!fundHostLoadout()){stopSync("The host couldn’t supply the winning run gear. Check the stock or start with Standard.");return;}
    const paid=sync.funding;
    if(paid?.sponsor===seat){
      const f=paid.value;
      const purchase=consumeOwnedLoadout(f.runId,f.kind,f.level,f.length);
      if(!purchase?.ok||!markPersonalPaid(f,purchase.cost)){stopSync("Your offered gear was not available at launch.");return;}
      sync.funding=null;
    }
    if(sync.funding)sync.funding.started=true;
    for(const [remote,guest] of sync.guests){
      const best=[...guest.samples.values()].sort((a,b)=>a.rtt-b.rtt).slice(0,3).sort((a,b)=>a.offset-b.offset);
      const offset=best[Math.floor(best.length/2)]?.offset;
      wire(remote,"start",{id:sync.id,revision,track:track.id,mode,roster,gameMode,frets,deadline:offset==null?null:deadline+offset,remaining:deadline-clock(),countdownStep:step,...(rivalRound&&{rivalRound}),...(remote===sync.funding?.sponsor&&{funding:sync.funding.value})});
    }
    timers.clearTimeout(sync.timer);
    pending=null;
    beginRound(sync.id,track.id,roster,deadline,mode,step,rivalRound,opponents,allies,checkpoint?.loadout.funded===false?sync.funding:null,gameMode,frets);
    publish();
  }
  function startRoundFor(from){
    const playing=active(), automatic=campaignAutoFlow&&newCampaign();
    if(gameMode==="wuffhero"&&!guitarPeersReady()){onError("Everyone needs a build that supports WuffHero multiplayer. Ask the other players to refresh.");return false;}
    if(gameMode==="kibble-run"||!canAct(from) || !controlsLobby(from) || loadoutBallot || !track || newCampaign()&&!campaignTeamUnchanged() || !playing.length || (!newCampaign()&&!viable(view?.members??[])) ||
       lobbyBuildStatus(view?.members.filter(p=>!p.bot)??[]).older.length || !playing.every(p=>p.bot ? Boolean(chartForBot()) :
         (p.seat===0||channels.has(p.seat)) && !shopping.has(p.seat) && canPlay(p.seat) &&
         (automatic?track.levels.includes(campaignChart(selectedCampaignLevel(p),currentStage()).difficulty):players.get(p.seat)?.ready)))return false;
    if(automatic)for(const player of playing)if(!player.bot)players.set(player.seat,{difficulty:selectedCampaignLevel(player),ready:false,look:null});
    if(checkpoint?.loadout.funded===false&&checkpoint.loadout.personal&&!loadoutSponsor()){onError("The player who offered the winning gear must be present, or select a different run.");return false;}
    if(checkpoint?.loadout.funded===false&&checkpoint.loadout.personal&&!loadoutAuthorized()){onError("The sponsor needs to confirm their owned item for this saved run.");return false;}
    if(loadoutNeedsOriginalHost()){onError("Resume with the original host to supply the voted run gear, or choose another run.");return false;}
    cancelSwaps();
    const id=++roundSerial;
    const boss=newCampaign()&&currentStage()?.rivals.includes(BOSS_RIVAL);
    if(boss||checkpoint||automatic){
      const mode=boss?"boss":"comic";
      const cast={
        players:playing.map(p=>({seat:p.seat,id:p.dogId??"beauceron",name:p.name,difficulty:campaignChart(players.get(p.seat)?.difficulty,currentStage()).difficulty})),
        rivals:currentStage().rivals.map(id=>({id,name:dogs.find(d=>d.id===id)?.name??(id===BOSS_RIVAL?"Purrgath":id)})),
        stageIndex:checkpoint?.index??campaignRun.index,stageCount:checkpoint?checkpoint.order.length-1:undefined,runId:checkpoint?.id,
        ...(currentStage()?.perk&&{perk:currentStage().perk}),
        ...(checkpoint?.index===0&&{loadout:checkpoint.loadout.kind}),
        ...(loadoutSponsor()&&{gearSponsor:{seat:loadoutSponsor().seat,name:loadoutSponsor().name}})
      };
      const phase=boss||checkpoint?"intro":"ready";
      intro={id,mode,cast,phase,playing,skipped:new Set(),watched:new Set(),ready:new Set()};
      intro.timer=phase==="intro"?timers.setTimeout(()=>finishIntro(id),boss?100_000:25_000):
        timers.setTimeout(()=>cancelBossIntro("The players could not load this track. Try starting again."),45_000);
      publish();
      return true;
    }
    return syncStart(playing,id);
  }
  function introView(){
    if(!intro)return pending?.introState??null;
    const {id,mode,cast,phase,playing,skipped,watched,ready,returnVote}=intro;
    return {id,mode,cast,phase,required:playing.map(p=>p.seat),skipNeeded:Math.floor(playing.length/2)+1,skipped:[...skipped],watched:[...watched],ready:[...ready],
      returnVote:returnVote?{proposer:returnVote.proposer,yes:[...returnVote.yes]}:null};
  }
  function introAction(from,id,action,look=null){
    if(!intro||intro.id!==id||!intro.playing.some(p=>p.seat===from)||from!==0&&!channels.has(from))return false;
    const {playing,phase,skipped,watched,ready}=intro;
    if(phase==="intro"){
      if(action==="skip")skipped.add(from);
      else if(action==="ended")watched.add(from);
      else return false;
      if(skipped.size>=Math.floor(playing.length/2)+1||playing.every(p=>watched.has(p.seat)))return finishIntro(id);
    }else{
      if(action==="return"){
        if(!newCampaign()||intro.returnVote)return false;
        intro.returnVote={proposer:from,yes:new Set([from])};
        publish();return true;
      }
      if(action==="return-yes"||action==="return-no"){
        if(!intro.returnVote)return false;
        if(action==="return-no")intro.returnVote=null;
        else{
          intro.returnVote.yes.add(from);
          if(playing.every(p=>intro.returnVote.yes.has(p.seat))){
            cancelBossIntro();
            return true;
          }
        }
        publish();return true;
      }
      if(campaignAutoFlow&&action==="prepare-failed"){
        cancelBossIntro("A player could not load this track. Try starting again.");
        return true;
      }
      if(action!=="ready"||intro.returnVote)return false;
      if(campaignAutoFlow){
        const previous=players.get(from), chosen=watchView(look), dogId=playing.find(p=>p.seat===from)?.dogId;
        if(!previous)return false;
        players.set(from,{...previous,look:chosen&&dogId?{...chosen,dogId}:chosen});
      }
      ready.add(from);
      if(playing.every(p=>ready.has(p.seat))){
        const introState=introView();
        timers.clearTimeout(intro.timer);
        intro=null;
        return syncStart(playing,id,introState);
      }
    }
    publish();
    return true;
  }
  function setBossIntroAction(action,look=null){
    if(closed||!["skip","ended","ready","return","return-yes","return-no",...(campaignAutoFlow?["prepare-failed"]:[])].includes(action))return false;
    if(action==="ready"&&view?.bossIntro?.phase==="ready"&&!view.bossIntro.returnVote&&!approveFundingForReady())return false;
    if(host)return introAction(seat,intro?.id,action,look);
    const state=view?.bossIntro;
    if(!state?.required.includes(seat))return false;
    if(action==="return"&&(state.phase!=="ready"||state.returnVote)||action==="ready"&&state.returnVote||
      (action==="return-yes"||action==="return-no")&&!state.returnVote)return false;
    return wire(0,"boss-intro-action",{id:state.id,action,...(campaignAutoFlow&&action==="ready"&&{look:watchView(look)})});
  }
  const requestReturnToLobby=()=>setBossIntroAction("return");
  const voteReturnToLobby=confirm=>typeof confirm==="boolean"&&setBossIntroAction(confirm?"return-yes":"return-no");
  function finishIntro(id){
    if(intro?.id!==id||intro.phase!=="intro")return false;
    if(!introLineupUnchanged()){cancelBossIntro("The team changed. Start the campaign again.");return false;}
    timers.clearTimeout(intro.timer);
    intro.phase="ready";
    if(campaignAutoFlow)intro.timer=timers.setTimeout(()=>cancelBossIntro("The players could not load this track. Try starting again."),45_000);
    publish();
    return true;
  }
  function introLineupUnchanged(){
    const playing=activeConnected();
    return campaignTeamUnchanged()&&intro?.playing.length===playing.length&&playing.every(row=>intro.playing.some(p=>p.id===row.id));
  }
  function cancelBossIntro(message){
    if(!intro)return;
    if(intro.timer!==undefined)timers.clearTimeout(intro.timer);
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
    const automatic=campaignAutoFlow&&Boolean(view?.campaign?.automaticStart);
    if(view?.phase!=="lobby"||view.campaign?.loadoutBallot||!clientControlsLobby()||(!view.campaign&&!viable(view.members))||
      !activeView().length||!activeView().every(p=>p.connected&&(automatic?!p.inShop:p.ready))||automatic&&(!view.campaign.stage||view.campaign.teamChanged))return false;
    return wire(0,"launch",{revision:view.revision});
  }
  function beginRound(id, song, roster, deadline, roundMode="ffa", step=1, rivalRound=null, opponents=null, allies=null,funding=null,roundGame="wuffmania",roundFrets=null,watching=null){
    round={id,song,roster,deadline,mode:roundMode,gameMode:roundGame,frets:roundFrets,rivalRound,opponents,allies,funding,results:new Map(),lastProgress:new Map(),positions:new Map(),lastScores:new Map(),departures:new Map(),disconnected:new Set(),watchFrames:new Map()};
    lastSent=-Infinity;
    if(host){
      const seconds=Number(localTrack(song)?.duration);
      const timeout=Math.min(3_600_000,Math.max(30_000,Number.isFinite(seconds)?seconds*1000+25_000:900_000));
      finishTimer=timers.setTimeout(()=>endRound(),Math.max(0,deadline-clock())+timeout);
    }
    onStart({id,track:song,roster,deadline,seat,mode:roundMode,countdownStep:step,rivalRound,gameMode:roundGame,frets:roundFrets,spectating:!roster.some(p=>p.seat===seat),...(watching&&{lateSpectating:true,watchSeat:watching.seat})});
  }
  const roomWatchRoster = () => round?.roster.filter(p=>!p.bot&&!round.disconnected.has(p.seat)&&!round.results.has(p.seat))??[];
  function requestLateWatch(){
    const offer=view?.watchRound, own=view?.members.find(p=>p.seat===seat);
    if(host||round||!offer||view.phase!=="playing"||!own?.connected||isPlayerPlace(own.place)||
       offer.id<=guestRound||watchRequest?.id===offer.id||!localTrack(offer.track))return false;
    const stamp=clock();
    watchRequest={id:offer.id,stamp};
    if(wire(0,"late-watch-request",{id:offer.id,stamp})===false){watchRequest=null;return false;}
    return true;
  }
  function sendLateWatch(from,m){
    const member=members.find(p=>p.seat===from);
    if(!round||round.gameMode!=="wuffmania"||m.id!==round.id||!finite(m.stamp)||!member||
       !isRoomPlace(places.get(member.id))||isPlayerPlace(places.get(member.id))||
       round.roster.some(p=>p.id===member.id||p.seat===from))return;
    const available=roomWatchRoster();
    const target=available.find(p=>p.seat===hostSeat)??available.find(p=>p.seat===0)??available[0];
    if(!target)return;
    const {id,song,mode,roster,rivalRound,deadline}=round;
    wire(from,"late-watch-start",{id,track:song,mode,roster,rivalRound,echo:m.stamp,remaining:deadline-clock(),
      target:target.seat,unavailable:roster.filter(p=>p.bot||!available.includes(p)).map(p=>p.seat)});
    for(const [player,progress] of round.watchFrames)if(available.some(p=>p.seat===player))wire(from,"progress",{id,seat:player,progress});
  }
  function acceptLateWatch(m){
    if(host||round||view?.phase!=="playing"||view.watchRound?.id!==m.id||view.watchRound?.track!==m.track||
       !watchRequest||watchRequest.id!==m.id||watchRequest.stamp!==m.echo||!finite(m.remaining)||m.remaining>8000||
       m.remaining< -3_600_000||m.id<=guestRound||!rosterOk(m.roster,true)||m.roster.some(row=>row.seat===seat)||
       !m.roster.every(row=>isPlayerPlace(row.place))||new Set(m.roster.map(row=>row.place)).size!==m.roster.length||
       !Array.isArray(m.unavailable)||m.unavailable.length>m.roster.length||
       !m.roster.some(row=>!row.bot&&row.seat===m.target&&!m.unavailable.includes(row.seat)))return;
    const choice=localTrack(m.track), now=clock(), delay=now-m.echo;
    if(!choice||!m.roster.every(row=>choice.levels.includes(row.difficulty))||!finite(delay)||delay<0||delay>5000)return;
    const plan=m.rivalRound;
    if(m.mode!==view.mode||Boolean(plan)!==Boolean(view.campaign)||
       plan&&(plan.index!==view.campaign.index||plan.collection!==view.campaign.collection||
       JSON.stringify(plan.stage)!==JSON.stringify(view.campaign.stage)))return;
    guestRound=m.id;
    watchRequest=null;
    beginRound(m.id,m.track,m.roster,now+m.remaining-delay/2,m.mode,1,plan,null,null,null,"wuffmania",null,{seat:m.target});
    for(const player of m.roster)if(m.unavailable.includes(player.seat)&&!player.bot)onDeparture(player,"connection");
  }
  function canAdmitInProgress(){
    return !round||round.gameMode==="wuffmania"&&[...Array(ROOM_CAPACITY).keys()].some(place=>!isPlayerPlace(place)&&![...places.values()].includes(place));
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
    const requestedGame=m.gameMode??"wuffmania", requestedFrets=m.frets??null;
    if(!guitarRoomOptions(requestedGame,requestedFrets)||requestedGame!==(view.gameMode??"wuffmania")||
      requestedFrets!==(view.frets??null)||requestedGame==="wuffhero"&&!guitarMultiplayer)return;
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
    const sponsor=currentFundingDescriptor();
    if(sponsor||m.funding){
      if(!sponsor||!sameFunding(sponsor,m.funding)||m.id!==sponsor.roundId||
        !sameFunding(preflightFunding,sponsor)||!sameFunding(approvedFunding,sponsor))return;
      const purchase=consumeOwnedLoadout(sponsor.runId,sponsor.kind,sponsor.level,sponsor.length);
      preflightFunding=approvedFunding=null;
      wire(0,"coop-loadout-consumed",{funding:sponsor,ok:purchase?.ok===true,cost:purchase?.cost});
      if(!purchase?.ok){onError("Your offered item could not be used. No gear was charged.");return;}
    }
    guestRound=m.id;
    beginRound(m.id,m.track,m.roster,deadline,m.mode===view.mode&&m.mode==="coop"?"coop":"ffa",validCountdownStep(m.countdownStep),plan,null,null,null,requestedGame,requestedFrets);
  }
  function relayProgress(from, value, id) {
    if (!host||id!==round?.id||!round.roster.some(p=>p.seat===from)||round.results.has(from)||round.disconnected.has(from)||!progressOk(value,round.gameMode==="wuffhero"))return false;
    const now=clock();
    if (now<(round.lastProgress.get(from)??-Infinity)+32 || value.time<(round.positions.get(from)??-Infinity))return false;
    round.lastProgress.set(from,now);
    round.positions.set(from,value.time);
    const progress=sanitizedProgress(value);
    if(progress.time>=0)round.lastScores.set(from,snap(progress));
    if(round.gameMode==="wuffmania")round.watchFrames.set(from,progress);
    for(const to of channels)if(to!==from)wire(to,"progress",{id,seat:from,progress});
    if(from!==0)onProgress(from,progress);
    return true;
  }
  function reportProgress(value){
    if (!round||!round.roster.some(p=>p.seat===seat)||!progressOk(value,round.gameMode==="wuffhero")||clock()<lastSent+40)return false;
    lastSent=clock();
    return host?relayProgress(seat,value,round.id):wire(0,"progress",{id:round.id,progress:sanitizedProgress(value)});
  }
  function receiveResult(from, value, id) {
    if(!host||id!==round?.id||!round.roster.some(p=>p.seat===from)||round.results.has(from)||round.disconnected.has(from)||round.funding?.sponsor===from||
       clock()<round.deadline-200||!resultOk(value,round.gameMode==="wuffhero"))return false;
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
      difficulty:round.rivalRound.difficulty,rivals:round.opponents,allies:round.allies,gameMode:round.gameMode,
      players:rows.map(r=>({id:r.id,finished:r.state==="finished",score:r.result?.score,accuracy:r.result?.accuracy}))});
    let strategicResult=null;
    if(checkpoint&&advance){
      const interrupted=!advance.result.complete, won=advance.result.won;
      const retried=!interrupted&&!won&&checkpoint.loadout.kind==="second-chance"&&!checkpoint.loadout.used;
      const failed=!interrupted&&!won&&!retried;
      const seats=Object.fromEntries(round.roster.map(player=>[player.seat,player.coopProfile]));
      const present=round.roster.map(row=>row.coopProfile).filter(coopProfileKeyOK);
      if(won){
        if(checkpoint.index===0)checkpoint.eligible=[...present];
        else if(present.length!==checkpoint.eligible.length||present.some(key=>!checkpoint.eligible.includes(key)))checkpoint.teamChanged=true;
        checkpoint.eligible=checkpoint.eligible.filter(key=>present.includes(key));
        for(const row of round.roster){
          const key=row.coopProfile;
          if(!checkpoint.eligible.includes(key))continue;
          const previous=checkpoint.minLevels[key], current=row.baseDifficulty;
          checkpoint.minLevels[key]=previous&&DIFFICULTIES.indexOf(previous)<DIFFICULTIES.indexOf(current)?previous:current;
        }
      }
      strategicResult={strategic:true,runId:checkpoint.id,failed,retried,interrupted,teamChanged:checkpoint.teamChanged,
        perk:checkpoint.perk,loadout:checkpoint.loadout.kind,stake:checkpoint.loadout.stake,
        ...(checkpoint.loadout.personal&&{gearSponsorSeat:round.roster.find(row=>row.coopProfile===checkpoint.loadout.owner)?.seat??null}),
        fullRunSeats:won&&advance.done?round.roster.filter(row=>checkpoint.eligible.includes(seats[row.seat])).map(row=>row.seat):[],
        careerLevels:Object.fromEntries(round.roster.flatMap(row=>checkpoint.minLevels[seats[row.seat]]?[[row.seat,checkpoint.minLevels[seats[row.seat]]]]:[]))};
      if(won){
        checkpoint.rivalHistory??=Array(checkpoint.index).fill(null);
        checkpoint.rivalHistory.push([...round.rivalRound.stage.rivals]);
      }
      if(!(interrupted&&checkpoint.loadout.funded===false))Object.assign(checkpoint,advance.run);
      if(retried)checkpoint.loadout.used=true;
      if(failed)checkpoint.status="failed";
      if(advance.done)checkpoint.status="complete";
      if(won&&!advance.done)openStrategicChoice();
      if(failed||retried||won)storeCheckpoint();
    }
    const campaignResult=advance?{...advance.result,done:advance.done,nextTrack:checkpoint?null:advance.nextTrack,
      rivals:round.opponents,...(round.allies&&{allies:round.allies}),collection:campaignCourse.collection,difficulty:round.rivalRound.difficulty,baseDifficulty:campaignCourse.baseDifficulty,modifier:round.rivalRound.modifier,
      index:campaignRun.index,length:campaignCourse.stages.length,...strategicResult}:null;
    for(const to of channels)wire(to,"results",{id:round.id,rows,...(campaignResult&&{campaignResult})});
    round=null;
    for(const [key,p] of players)players.set(key,{...p,ready:false});
    onResults(rows,campaignResult);
    if(advance){
      campaignRun=advance.run;
      if(advance.done)completedCollections.add(gameMode+":"+campaignCourse.collection);
      if(checkpoint)showStrategicTrack();else selectCampaignTrack();
      return;
    }
    previewTrack=null;
    if(!coop()&&queue.length>1)queue.shift();
    queue=queue.filter(p=>!p.import||p.owner===0||channels.has(p.owner));
    applyQueue();
  }
  function reportResult(value){
    if(!round||!round.roster.some(p=>p.seat===seat)||!resultOk(value,round.gameMode==="wuffhero"))return false;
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
    const list=next.filter(p=>!removed.has(p.id)).map(p=>({seat:p.seat,id:p.id,name:p.name,lobbyVR:p.lobbyVR===true,...(members.find(old=>old.id===p.id)?.dogId&&{dogId:members.find(old=>old.id===p.id).dogId})})).sort((a,b)=>a.seat-b.seat);
    for(const old of members)if(!list.some(p=>p.seat===old.seat&&p.id===old.id)){
      if(host&&channels.has(old.seat))announceDeparture(old,"connection");
      channels.delete(old.seat);guitarPeers.delete(old.seat);vrPresent.delete(old.seat);cancelSwaps(old.id);
      players.delete(old.seat);shopping.delete(old.seat);builds.delete(old.seat);
      songEditors.delete(old.seat);coHosts.delete(old.seat);stageAccess.delete(old.seat);coopProfiles.delete(old.seat);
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
      if(round){
        const assigned=new Map([...places].filter(([id])=>participants().some(p=>p.id===id)));
        for(const member of list)if(!assigned.has(member.id)){
          const free=[...Array(ROOM_CAPACITY).keys()].find(place=>!isPlayerPlace(place)&&![...assigned.values()].includes(place));
          if(free!==undefined)assigned.set(member.id,free);
        }
        places=reconcileRoomPlaces(participants(),assigned);
      }else places=reconcileRoomPlaces(participants(),places);
    }
    if(host&&changed){
      if(intro&&!introLineupUnchanged())cancelBossIntro("The team changed. Start the campaign again.");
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
      if(host){
        const member=members.find(p=>p.seat===remote);if(member)departed.delete(member.id);
        if(intro&&!introLineupUnchanged())cancelBossIntro("The team changed. Start the campaign again.");
        if(pending&&!pending.guests.has(remote)&&member&&isPlayerPlace(places.get(member.id)))stopSync("The room changed. Ready up again.");
        if(guitarMultiplayer)wire(remote,"hello-please");
      }
      if(!host)wire(0,"hello",{build:builds.get(seat),...(guitarMultiplayer&&{guitarMultiplayer:true})});
    }
    else if(state==="closed"||state==="failed"){
      if(!channels.delete(remote))return;
      guitarPeers.delete(remote);
      vrPresent.delete(remote);
      if(host)announceDeparture(members.find(p=>p.seat===remote),"connection");
      players.delete(remote);shopping.delete(remote);builds.delete(remote);
      const player=members.find(p=>p.seat===remote);if(player)delete player.dogId;
      const key=coopProfiles.get(remote), removedOffer=loadoutOffers.get(key);
      loadoutOffers.delete(key);loadoutVotes.delete(key);
      if(removedOffer&&!ballotOffers(activeConnected()).some(row=>row.kind===removedOffer.kind)){
        for(const [voter,vote] of loadoutVotes)if(vote===removedOffer.kind)loadoutVotes.delete(voter);
      }
      songEditors.delete(remote);coHosts.delete(remote);stageAccess.delete(remote);coopProfiles.delete(remote);
      if(hostSeat===remote){hostSeat=0;coHosts.clear();}
      if(host&&intro?.playing.some(p=>p.seat===remote))cancelBossIntro("A player lost connection. Start the campaign again.");
      if(host&&sponsoredRun?.seat===remote)sponsoredRun=null;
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
        if(members.some(p=>p.seat===from)){
          builds.set(from,cleanBuild(m.build));
          if(m.guitarMultiplayer===true)guitarPeers.add(from);
        }
        publish();
      }
      else if(m.op==="late-watch-request")sendLateWatch(from,m);
      else if(m.op==="choose"&&m.revision===revision)applyTrack(from,"add",m.track,null);
      else if(m.op==="mode")applyMode(from,m.value);
      else if(m.op==="game-mode")applyGameMode(from,m.game,m.frets);
      else if(m.op==="group-vr-presence")applyVRPresence(from,m.active);
      else if(m.op==="campaign-team-access")installCampaignAccess(from,m.ids,m.dogId,m.coopProfile,m.request);
      else if(m.op==="coop-resume")installCoopResume(from,m.id);
      else if(m.op==="coop-choice-vote")installCoopVote(from,m.index,m.kind,m.id,m.runId);
      else if(m.op==="coop-checkpoint-found"&&strategic()&&!checkpoint){
        const {keys}=m, pair=coopPair(keys), member=members.find(p=>p.seat===from);
        if(pair&&member&&keys.includes(profileKey(member))&&keys.every(key=>activeConnected().some(p=>profileKey(p)===key))){
          answeredPairs.add(pair+":"+member.id);
          const saved=checkpointSupported(m.snapshot);
          if(saved&&checkpointKey(saved)===pair)rememberCheckpoint(saved);
          publish();
        }
      }
      else if(m.op==="campaign-course")installCampaignCourse(from,m.collection,m.difficulty);
      else if(m.op==="coop-loadout-ballot")installLoadoutBallot(from,m.collection,m.difficulty);
      else if(m.op==="coop-loadout-cancel")installLoadoutCancellation(from,m.id);
      else if(m.op==="coop-loadout-vote")installLoadoutVote(from,m.id,m.kind);
      else if(m.op==="coop-loadout-offer")installLoadoutOffer(from,m.id,m.kind,m.offerId);
      else if(m.op==="coop-loadout-authorize")installSponsorAuthorization(from,m.runId,m.offerId);
      else if(m.op==="coop-loadout-preflight-result")finishPersonalPreflight(from,m.funding,m.ok);
      else if(m.op==="coop-loadout-consumed")finishPersonalCharge(from,m.funding,m.ok,m.cost);
      else if(m.op==="preview-track")applyPreview(from,m.id);
      else if(m.op==="queue")applyTrack(from,m.action,m.track,m.meta);
      else if(m.op==="manage")applyManage(from,m.action,m.target,m.id);
      else if(m.op==="launch"&&m.revision===revision)startRoundFor(from);
      else if(m.op==="boss-intro-action")introAction(from,m.id,m.action,m.look);
      else if(m.op==="ready")installReady(from,m.difficulty,m.ready,m.revision,m.look);
      else if(m.op==="shop-open")installShopOpen(from,m.open);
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
    if(m.op==="hello-please"){
      wire(0,"hello",{build:builds.get(seat),...(guitarMultiplayer&&{guitarMultiplayer:true})});
      return;
    }
    if(m.op==="coop-loadout-preflight"){
      if(!personalLoadout()||!m.funding)return;
      const funding=currentFundingDescriptor();
      if(!sameFunding(funding,m.funding))return;
      const ok=checkPersonalPayment(funding);
      preflightFunding=ok?funding:null;
      wire(0,"coop-loadout-preflight-result",{funding,ok});
      return;
    }
    if(m.op==="campaign-team-access-result"&&view?.mode==="coop"&&Number.isSafeInteger(m.request)&&["accepted","dog-taken","unavailable"].includes(m.status)){
      onCampaignAccess(m.request,m.status);return;
    }
    if(strategicCoop&&view?.mode==="coop"&&m.op==="coop-checkpoint-query"){
      const own=view.members.find(row=>row.seat===seat)?.coopProfile;
      const keys=m.keys;
      if(own&&coopPair(keys)&&keys.includes(own)&&keys.every(key=>view.members.some(row=>row.coopProfile===key))){
        const snapshot=checkpointSupported(readCheckpoint(keys,host?gameMode:view?.gameMode));
        wire(0,"coop-checkpoint-found",{keys,snapshot:snapshot&&checkpointKey(snapshot)===coopPair(keys)?snapshot:null});
      }
      return;
    }
    if(strategicCoop&&view?.mode==="coop"&&m.op==="coop-checkpoint-save"){
      const own=view.members.find(row=>row.seat===seat)?.coopProfile;
      const snapshot=checkpointSupported(m.snapshot);
      if(own&&snapshot?.founders.some(row=>row.key===own))saveCheckpoint(snapshot,own);
      return;
    }
    if(m.op==="removed"){onRemoved();return;}
    if(m.op==="departure"&&seatOk(m.seat)&&["left","connection"].includes(m.reason)){
      announceDeparture(view?.members.find(p=>p.seat===m.seat&&!p.bot),m.reason);return;
    }
    if(m.op==="lobby"&&Number.isSafeInteger(m.view?.version)&&m.view.version>(view?.version??0)&&rosterOk(m.view.members,false,true)&&m.view.members.some(p=>p.seat===seat)){
      view=m.view;
      publish();
      requestLateWatch();
    }
    else if(m.op==="ping"&&Number.isSafeInteger(m.id)&&m.id>guestRound&&Number.isInteger(m.i)&&m.i>=0&&m.i<5)wire(0,"pong",{id:m.id,i:m.i,stamp:clock()});
    else if(m.op==="start")acceptStart(m);
    else if(m.op==="late-watch-start")acceptLateWatch(m);
    else if(m.op==="progress"&&round&&m.id===round.id&&m.seat!==seat&&round.roster.some(p=>p.seat===m.seat)&&progressOk(m.progress,round.gameMode==="wuffhero"))onProgress(m.seat,sanitizedProgress(m.progress));
    else if(m.op==="results"&&round&&m.id===round.id&&Array.isArray(m.rows)&&m.rows.length===round.roster.length&&rosterOk(m.rows,true)&&m.rows.every(p=>round.roster.some(r=>rosterMatches(r,p))&&(p.result===null||resultOk(p.result,round.gameMode==="wuffhero"))&&(p.partial===undefined||p.result===null&&resultOk(p.partial,round.gameMode==="wuffhero")))){
      const summary=m.campaignResult;
      if(round.rivalRound&&(!summary||summary.collection!==round.rivalRound.collection||
          summary.difficulty!==round.rivalRound.difficulty||summary.index!==round.rivalRound.index||
          typeof summary.won!=="boolean"||typeof summary.complete!=="boolean"||
          !Array.isArray(summary.rivals)||summary.rivals.length!==round.rivalRound.stage.rivals.length||
          !summary.rivals.every((r,i)=>r?.id===round.rivalRound.stage.rivals[i]&&resultOk(r,round.gameMode==="wuffhero"))||
          (round.rivalRound.stage.allies?.length&&(!Array.isArray(summary.allies)||
            summary.allies.length!==round.rivalRound.stage.allies.length||
            !summary.allies.every((r,i)=>r?.id===round.rivalRound.stage.allies[i]&&resultOk(r,round.gameMode==="wuffhero"))))))return;
      round=null;onResults(m.rows,summary??null);
    }
  }
  function close(){
    if(closed)return;
    resetDeadline("loadout");resetDeadline("perk");
    timers.clearTimeout(campaignKickoff);campaignKickoff=null;
    stopSync();
    if(intro?.timer!==undefined)timers.clearTimeout(intro.timer);
    intro=null;onBossIntro(null);
    timers.clearTimeout(finishTimer);
    cancelSwaps();closed=true;round=null;channels.clear();players.clear();shopping.clear();bots.clear();
  }
  const reportBotProgress = (virtual,value) => host&&botSeatOk(virtual)&&round?.roster.some(p=>p.bot&&p.seat===virtual)&&relayProgress(virtual,value,round.id);
  const finishBot = (virtual,value) => host&&botSeatOk(virtual)&&round?.roster.some(p=>p.bot&&p.seat===virtual)&&receiveResult(virtual,value,round.id);
  return {canAdmitInProgress,requestLateWatch,addBot,removeBot,setBotStrength,reportBotProgress,finishBot,leaveRoom,choosePlace, answerSwap, chooseTrack, choosePreview, editQueue, changeMode, changeGameMode, setVRPresence, setCampaignAccess, setCampaignCourse, setLoadoutBallot, cancelLoadoutBallot, refreshLoadoutBallot, voteLoadout, offerLoadout, authorizeLoadout, resumeCoop, voteCoop, manage, startRound, setReady, setShopOpen, setBossIntroAction, requestReturnToLobby, voteReturnToLobby, roster, peerState, receive, reportProgress, reportResult, close, getState:()=>view};
}
