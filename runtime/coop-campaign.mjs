import {bossChallenge,BOSS_CHAPTER,BOSS_RIVAL} from "./campaign-route-871.mjs";
import {ROGUE_LEVELS, rogueLineup} from "./campaign-roguelike-860.mjs";

const validId = id => typeof id === "string" && /^[a-z0-9][a-z0-9_-]{0,95}$/u.test(id);
const validScore = (score,gameMode) => Number.isSafeInteger(score) && score >= 0 && score <= (gameMode==="wuffhero"?100_000_000:1_000_000);
const validAccuracy = accuracy => Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100;

export function coopCampaignCourse({collection, tracks, difficulty, players, dogs, seed}) {
  if (!validId(collection) || !validId(seed) || !ROGUE_LEVELS.includes(difficulty) ||
      !Array.isArray(tracks) || tracks.length < 1 || tracks.length > 256 ||
      !tracks.every(validId) || new Set(tracks).size !== tracks.length ||
      !Array.isArray(players) || players.length < 1 || players.length > 4 ||
      !players.every(p => p && typeof p.id === "string" && p.id.length > 0 && p.id.length <= 96 && validId(p.dog)) ||
      new Set(players.map(p => p.id)).size !== players.length ||
      !Array.isArray(dogs) || !dogs.every(validId)) return null;
  const companions = new Set(players.map(p => p.dog));
  const rivals = [...new Set(dogs)].filter(dog => !companions.has(dog));
  const hasBoss = collection===BOSS_CHAPTER || tracks.at(-1)==="cat-boss-finale";
  if (rivals.length < players.length + Number(!hasBoss) && (!hasBoss || tracks.length > 1)) return null;
  const core = rogueLineup(tracks, null, rivals, collection, seed);
  const lineup = tracks.map((track,i) => {
    const count = players.length + Number(!hasBoss&&i === tracks.length-1);
    const candidates = rogueLineup([track], null, rivals.filter(dog=>!core[i].includes(dog)), collection, seed)[0];
    const remaining = rivals.filter(dog=>!core[i].includes(dog)&&!candidates.includes(dog));
    const hash = dog => [...seed+":"+track+":"+dog].reduce((n,c)=>Math.imul(n^c.charCodeAt(0),16777619)>>>0,2166136261);
    return [...core[i],...candidates,...remaining.sort((a,b)=>hash(a)-hash(b)||a.localeCompare(b))].slice(0,count);
  });
  return {
    collection, difficulty, seed,
    team: players.map(p => p.id),
    stages: tracks.map((track, i) => hasBoss&&i===tracks.length-1
      ? {track,rivals:[BOSS_RIVAL],allies:rivals,...bossChallenge(difficulty)}
      : {track, rivals: lineup[i]})
  };
}

export function coopCampaignStageResult(stage, team, scores, rivals, allies=[], gameMode) {
  if (!stage || !Array.isArray(stage.rivals) || !stage.rivals.length ||
      !Array.isArray(team) || !team.length || !Array.isArray(scores) || !Array.isArray(rivals)) return null;
  function collect(expected, rows) {
    if (new Set(expected).size !== expected.length || rows.length !== expected.length) return null;
    const complete = new Map(rows.filter(r => r?.finished === true &&
      validScore(r.score,gameMode) && validAccuracy(r.accuracy)).map(r => [r.id, r]));
    return expected.every(id => complete.has(id)) ? expected.map(id => complete.get(id)) : null;
  }
  const humans = collect(team, scores), pack = collect(stage.allies??[],allies??[]);
  const players = humans&&pack?[...humans,...pack]:null, opponents = collect(stage.rivals, rivals);
  if (!players || !opponents) return {complete:false, won:false, score:null, accuracy:null, target:null};
  const total = players.reduce((sum, p) => sum + p.score, 0);
  const rivalTotal = opponents.reduce((sum,p)=>sum+p.score,0);
  return {
    complete: true, won: total * opponents.length > rivalTotal * players.length,
    score: Math.round(total / players.length),
    accuracy: players.reduce((sum, p) => sum + p.accuracy, 0) / players.length,
    target: Math.round(rivalTotal / opponents.length)
  };
}

export function coopCampaignAdvance(course, run, round) {
  if (!course?.stages?.length || !run || !Number.isSafeInteger(run.index) ||
      !Number.isSafeInteger(run.attempts) || run.attempts < 0 ||
      !Number.isSafeInteger(run.lastRound) || run.lastRound < 0 ||
      !Array.isArray(run.wins) || run.index !== run.wins.length ||
      !round || !Number.isSafeInteger(round.id) || round.id <= run.lastRound ||
      round.track !== course.stages[run.index]?.track || round.difficulty !== (course.stages[run.index]?.difficulty??course.difficulty)) return null;
  const stage = course.stages[run.index];
  if (!stage || run.wins.some((w,i) => w?.track !== course.stages[i].track || !validScore(w.score,round.gameMode))) return null;
  const result = coopCampaignStageResult(stage, course.team, round.players, round.rivals, round.allies, round.gameMode);
  if (!result) return null;
  const wins = result.won ? [...run.wins, {track:stage.track, score:result.score, accuracy:result.accuracy}] : run.wins;
  const done = wins.length === course.stages.length;
  return {
    result, done,
    nextTrack: done ? null : course.stages[wins.length].track,
    run:{index:wins.length, attempts:run.attempts+1, lastRound:round.id, wins}
  };
}
