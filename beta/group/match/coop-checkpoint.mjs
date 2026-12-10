const slug = /^[a-z0-9][a-z0-9_-]{0,95}$/u;
const identity = /^[a-f0-9-]{36}$/u;
const levels = ["easy","normal","hard","expert"];
const statuses = ["active","failed","complete"];
const loadouts = ["none","second-chance","high-stakes"];
const prefix = "wuffbeat:coop-checkpoint:v1:";
const guitarPrefix = prefix+"hero:";
const runPrefix = gameMode => gameMode==="wuffhero"?guitarPrefix:prefix;
const number = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const cleanName = name => typeof name === "string" ? name.normalize("NFC").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0,32) : "";
export const coopProfileKeyOK = key => typeof key === "string" && identity.test(key);
export function coopPair(founders) {
  if (!Array.isArray(founders) || founders.length !== 2 ||
      !founders.every(coopProfileKeyOK) || founders[0] === founders[1]) return null;
  return [...founders].sort().join(":");
}
export function localCoopProfileKey(profile, storage, uuid = () => crypto.randomUUID()) {
  if (!profile || !slug.test(profile.id)) return null;
  try {
    const key = prefix + "profile:" + profile.id + ":" + String(profile.createdAt ?? "legacy");
    const prior = storage.getItem(key);
    if (coopProfileKeyOK(prior)) return prior;
    const value = uuid();
    if (!coopProfileKeyOK(value)) return null;
    storage.setItem(key, value);
    return value;
  } catch { return null; }
}
export function cleanCoopCheckpoint(raw) {
  if (!raw || raw.v !== 1 || !coopProfileKeyOK(raw.id) || !number(raw.created, 1, Number.MAX_SAFE_INTEGER) ||
      !number(raw.version, 0, 1000000) || !slug.test(raw.collection ?? "") || !levels.includes(raw.difficulty) ||
      (raw.gameMode!==undefined&&(raw.gameMode!=="wuffhero"||![4,5].includes(raw.frets))) ||
      !slug.test(raw.seed ?? "") || !statuses.includes(raw.status) ||
      !Array.isArray(raw.founders) || !coopPair(raw.founders.map(row=>row?.key)) ||
      !raw.founders.every(row=>cleanName(row.name)) ||
      !Array.isArray(raw.order) || !number(raw.order.length,1,80) ||
      !raw.order.every(id=>typeof id==="string"&&slug.test(id)) || new Set(raw.order).size!==raw.order.length ||
      !number(raw.index,0,raw.order.length) || !number(raw.attempts,0,1000000) ||
      !number(raw.lastRound,0,1000000) || !Array.isArray(raw.wins) || raw.wins.length!==raw.index ||
      !raw.wins.every((win,i)=>win?.track===raw.order[i]&&number(win.score,0,raw.gameMode==="wuffhero"?100_000_000:1_000_000)&&Number.isFinite(win.accuracy)&&win.accuracy>=0&&win.accuracy<=100) ||
      (raw.status==="complete")!==(raw.index===raw.order.length) ||
      typeof raw.teamChanged!=="boolean" ||
      !Array.isArray(raw.eligible) || !number(raw.eligible.length,0,4) || !raw.eligible.every(coopProfileKeyOK) ||
      new Set(raw.eligible).size!==raw.eligible.length ||
      !raw.loadout || !loadouts.includes(raw.loadout.kind) ||
      (raw.loadout.personal===true?(!coopProfileKeyOK(raw.loadout.owner)||!coopProfileKeyOK(raw.loadout.offerId)||raw.loadout.kind==="none"):
        !raw.founders.some(row=>row.key===raw.loadout.owner)) ||
      !number(raw.loadout.stake,0,10000) || typeof raw.loadout.used!=="boolean" ||
      (Object.hasOwn(raw.loadout,"funded")&&(raw.loadout.funded!==false||raw.loadout.kind==="none"||
        raw.loadout.stake!==0||raw.loadout.used||raw.index||raw.lastRound||raw.status!=="active"))) return null;
  if(raw.rivalHistory!==undefined&&(!Array.isArray(raw.rivalHistory)||raw.rivalHistory.length!==raw.index||
    raw.rivalHistory.some(lineup=>lineup!==null&&(!Array.isArray(lineup)||!number(lineup.length,1,5)||
      !lineup.every(id=>typeof id==="string"&&slug.test(id))||new Set(lineup).size!==lineup.length))))return null;
  const minLevels = {};
  for (const id of raw.eligible) {
    const level = raw.minLevels?.[id];
    if (level && levels.includes(level)) minLevels[id] = level;
  }
  const choice = raw.choice;
  if (choice && (raw.status!=="active" || choice.index!==raw.index || !["rival","perk"].includes(choice.kind) ||
      !Array.isArray(choice.options) || !number(choice.options.length,1,3) ||
      !choice.options.every(row=>typeof row?.id==="string"&&slug.test(row.id)&&
        (choice.kind!=="rival" || typeof row.track==="string"&&slug.test(row.track)&&
          typeof row.dog==="string"&&slug.test(row.dog)&&typeof row.pattern==="string"&&row.pattern.length<=65)) ||
      new Set(choice.options.map(row=>row.id)).size!==choice.options.length)) return null;
  const lead = typeof raw.lead==="string"&&slug.test(raw.lead) ? raw.lead : null;
  const perk = typeof raw.perk==="string"&&slug.test(raw.perk) ? raw.perk : null;
  return {v:1,id:raw.id,created:raw.created,version:raw.version,
    founders:raw.founders.map(row=>({key:row.key,name:cleanName(row.name)})),
    ...(raw.gameMode==="wuffhero"&&{gameMode:raw.gameMode,frets:raw.frets}),
    collection:raw.collection,difficulty:raw.difficulty,seed:raw.seed,status:raw.status,
    order:[...raw.order],index:raw.index,attempts:raw.attempts,lastRound:raw.lastRound,
    wins:raw.wins.map(row=>({track:row.track,score:row.score,accuracy:row.accuracy})),
    eligible:[...raw.eligible],minLevels,teamChanged:raw.teamChanged,lead,perk,
    ...(typeof raw.lastDraftHadNeutral==="boolean"?{lastDraftHadNeutral:raw.lastDraftHadNeutral}:{}),
    ...(raw.rivalHistory&&{rivalHistory:raw.rivalHistory.map(lineup=>lineup&&[...lineup])}),
    loadout:{kind:raw.loadout.kind,owner:raw.loadout.owner,stake:raw.loadout.stake,used:raw.loadout.used,...(raw.loadout.funded===false&&{funded:false}),...(raw.loadout.personal===true&&{personal:true,offerId:raw.loadout.offerId})},
    choice:choice?{index:choice.index,kind:choice.kind,options:choice.options.map(row=>choice.kind==="rival"?
      {id:row.id,track:row.track,dog:row.dog,pattern:row.pattern}:{id:row.id})}:null};
}
export function newerCoopCheckpoint(candidate, previous) {
  if (!candidate) return previous ?? null;
  if (!previous) return candidate;
  if(candidate.id===previous.id)return candidate.version>previous.version?candidate:previous;
  return candidate.created>previous.created||candidate.created===previous.created&&candidate.id>previous.id?candidate:previous;
}
export function readCoopCheckpoint(keys, storage, gameMode) {
  const pair=coopPair(keys);
  if (!pair) return null;
  try {
    const snapshot=cleanCoopCheckpoint(JSON.parse(storage.getItem(runPrefix(gameMode)+"pair:"+pair)));
    return snapshot&&coopPair(snapshot.founders.map(row=>row.key))===pair?snapshot:null;
  } catch { return null; }
}
export function saveCoopCheckpoint(checkpoint, ownKey, storage) {
  const snapshot=cleanCoopCheckpoint(checkpoint);
  if (!snapshot?.founders.some(row=>row.key===ownKey)) return false;
  const keys=snapshot.founders.map(row=>row.key), pair=coopPair(keys);
  try {
    const previous=readCoopCheckpoint(keys,storage,snapshot.gameMode);
    if (newerCoopCheckpoint(snapshot, previous)!==snapshot) return previous?.id===snapshot.id&&previous.version===snapshot.version;
    storage.setItem(runPrefix(snapshot.gameMode)+"pair:"+pair,JSON.stringify(snapshot));
    return true;
  } catch { return false; }
}

export function listCoopCheckpoints(ownKey, storage, gameMode) {
  if (!coopProfileKeyOK(ownKey)) return [];
  try {
    return Array.from({length:storage.length},(_,i)=>storage.key(i))
      .filter(key=>key?.startsWith(runPrefix(gameMode)+"pair:"))
      .flatMap(key=>{
        const row=cleanCoopCheckpoint(JSON.parse(storage.getItem(key)));
        return row?.status==="active"&&row.founders.some(founder=>founder.key===ownKey)?[row]:[];
      }).sort((a,b)=>b.created-a.created);
  } catch { return []; }
}
