const LEVELS = ["easy", "normal", "hard", "expert"];
const GOALS = new Set(["precision", "combo", "holds", "clean"]);
const KEY = /^[a-z0-9][a-z0-9_-]{0,95}$/u;
const integer = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const goalKey = /^(?:[a-z0-9][a-z0-9_-]{0,95}):(precision|combo|holds|clean)$/u;
const MAX_RUNS = 1024;
const MAX_GOALS = 768;
const MAX_POINTS = 10_000_000;
const LEVEL_POINTS = [10, 11, 13, 15];
const RISK_COST = [18, 20, 23, 26];
const SECOND_CHANCE_COST = [20, 22, 24, 27];
const levelIndex = level => LEVELS.indexOf(level);
const kinds = ["none", "second-chance", "high-stakes"];
const validLength = length => integer(length, 256) && length>=4;
const normalizedLength = length => validLength(length) ? length : 6;
const stakeFactor = length => length>=9 ? 3 : length>=8 ? 2.35 : length>=6 ? 2 : 1.25;
const courseBonus = length => length>=9 ? 8 : length>=8 ? 4 : length>=6 ? 2 : 0;
function makeRunRoom(wallet) {
  if(Object.keys(wallet.runs).length<MAX_RUNS)return true;
  // Retain a large replay-protection history; old finalized runs cannot be resumed in the campaign.
  const ended=Object.keys(wallet.runs).filter(id=>wallet.runs[id].ended).slice(0,32);
  for(const id of ended)delete wallet.runs[id];
  return ended.length>0;
}

export const CAMPAIGN_COSMETICS = Object.freeze({
  "classic-bars": [20, "easy"], "copper-signal": [20, "normal"], "vinyl-gold": [50, "expert"],
  "starter-signal-highway": [20, "easy"], "starter-signal-notes": [25, "easy"],
  "starter-signal-background": [30, "normal"], "starter-signal-hud": [35, "hard"],
  "pack-paws-notes": [24, "easy"], "pack-paws-background": [28, "normal"],
  "pack-paws-hud": [38, "hard"], "pack-paws-highway": [50, "expert"],
  "arcade-keycaps-hud": [22, "easy"], "arcade-keycaps-highway": [30, "normal"],
  "arcade-keycaps-notes": [40, "hard"], "arcade-keycaps-background": [55, "expert"]
});

export const emptyCampaignEconomy = () => ({ earned: 0, spent: 0, tier: null, goals: [], runs: {} });

export function readCampaignEconomy(raw, { strict = false } = {}) {
  const fail = () => {
    if (strict) throw new TypeError("Invalid Campaign medal points.");
    return emptyCampaignEconomy();
  };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail();
  const { earned, spent, tier, goals, runs } = raw;
  if (!integer(earned, MAX_POINTS) || !integer(spent, earned) ||
      (tier !== null && levelIndex(tier) < 0) || !Array.isArray(goals) ||
      goals.length > MAX_GOALS || !goals.every(key => typeof key === "string" && goalKey.test(key)) ||
      !runs || typeof runs !== "object" || Array.isArray(runs) || Object.keys(runs).length > MAX_RUNS) return fail();
  const safeRuns = {};
  for (const [id, row] of Object.entries(runs)) {
    if (!KEY.test(id) || !row || !integer(row.claimed, 256) || typeof row.ended !== "boolean") return fail();
    const loadout = row.loadout;
    if (loadout && (!kinds.includes(loadout.kind) || levelIndex(loadout.level) < 0 || (loadout.length!=null&&!validLength(loadout.length)))) return fail();
    Object.defineProperty(safeRuns, id, {value:{
      claimed:row.claimed, ended:row.ended,
      ...(loadout && {loadout:{kind:loadout.kind,level:loadout.level,length:normalizedLength(loadout.length)}})
    }, enumerable:true, configurable:true, writable:true});
  }
  return {earned, spent, tier, goals:[...new Set(goals)], runs:safeRuns};
}

export function migrateCampaignEconomy(medals = {}, legacyBalance = 0) {
  const economy = emptyCampaignEconomy();
  economy.earned = integer(legacyBalance, MAX_POINTS) ? legacyBalance : 0;
  const keys = new Set();
  for (const [key, goals] of Object.entries(medals ?? {})) {
    const id = key.slice(0, key.lastIndexOf("/"));
    if (!KEY.test(id) || !Array.isArray(goals)) continue;
    for (const goal of goals) if (GOALS.has(goal)) keys.add(id + ":" + goal);
  }
  economy.goals = [...keys].slice(0, MAX_GOALS);
  return economy;
}

export function campaignObjectiveGoals(chart) {
  const notes = chart?.notes;
  if (!Array.isArray(notes) || !notes.length) return [];
  const count = notes.length;
  const holds = notes.filter(note => Number.isFinite(note.end) && note.end > note.t).length;
  return [
    {id:"precision", title:"Precision", target:85, detail:"Finish with 85% accuracy"},
    {id:"combo", title:"Flow", target:Math.max(1, Math.ceil(count * .46)), detail:""},
    ...(holds >= 4 ? [{id:"holds", title:"Long-note control", target:Math.ceil(holds * .77), detail:""}] : [{id:"clean", title:"Clean hits", target:Math.max(1,Math.ceil(count*.66)), detail:""}])
  ].map(goal => ({
    ...goal,
    detail:goal.detail || (goal.id === "combo" ? `Reach a ${goal.target} note combo` : goal.id === "holds" ? `Complete ${goal.target} holds` : `Land ${goal.target} Great-or-better hits`)
  }));
}
export function earnedCampaignObjectives(chart,result) {
  const clean = ["Marvelous","Perfect","Great"].reduce((total,grade) => total + (integer(result?.counts?.[grade], 1_000_000) ? result.counts[grade] : 0), 0);
  const values = {precision:result?.accuracy, combo:result?.maxCombo, holds:result?.completedHolds, clean};
  return campaignObjectiveGoals(chart).filter(goal => values[goal.id] >= goal.target).map(goal => goal.id);
}
export function campaignTierAllows(wallet, level) {
  const tier = levelIndex(wallet?.tier);
  const target = levelIndex(level);
  return target >= 0 && tier >= target;
}
export function quoteCampaignLoadout(wallet, kind, level, length) {
  const index = levelIndex(level);
  if (index < 0 || !kinds.includes(kind)) return null;
  const cost = kind === "second-chance" ? SECOND_CHANCE_COST[index] : kind === "high-stakes" ? RISK_COST[index] : 0;
  length=normalizedLength(length);
  const payout = kind === "high-stakes" ? Math.round(cost*stakeFactor(length)) : 0;
  const balance = Math.max(0, Number(wallet?.earned ?? 0) - Number(wallet?.spent ?? 0));
  return {kind, level, length, cost, payout, balance, allowed:balance >= cost};
}
export function buyCampaignLoadout(wallet, runId, kind, level, length) {
  const quote = quoteCampaignLoadout(wallet, kind, level, length);
  if (!quote || typeof runId !== "string" || !KEY.test(runId)) return {ok:false, reason:"invalid"};
  const previous = Object.hasOwn(wallet.runs, runId) ? wallet.runs[runId] : null;
  if (previous?.loadout?.kind === kind && previous.loadout.level === level && previous.loadout.length === quote.length && !previous.ended)
    return {...quote, ok:true, allowed:true, unchanged:true};
  if (previous?.ended || previous?.claimed || previous?.loadout) return {...quote, ok:false, reason:"started"};
  if (!quote.allowed) return {...quote, ok:false, reason:"balance"};
  if(kind==="none")return {...quote,ok:true,unchanged:true};
  if (!previous && !makeRunRoom(wallet)) return {...quote, ok:false, reason:"limit"};
  wallet.spent += quote.cost;
  wallet.runs[runId] = {claimed:0, ended:false, loadout:{kind,level,length:quote.length}};
  return {...quote, balance:quote.balance-quote.cost, ok:true};
}

export function awardCampaignEconomy(wallet, {runId,stageIndex,trackId,level,won,boss,fullRun,earned,perk,ended,length} = {}) {
  const index = levelIndex(level), newGoals = [];
  let points = 0, unlockedTier = null, stakePayout = 0, legPoints = 0;
  if (index >= 0 && typeof trackId === "string" && KEY.test(trackId)) {
    if (Array.isArray(earned)) for (const goal of new Set(earned)) {
      if (!GOALS.has(goal)) continue;
      const key = trackId + ":" + goal;
      if (wallet.goals.includes(key) || wallet.goals.length >= MAX_GOALS) continue;
      wallet.goals.push(key);
      newGoals.push(goal);
      points += index >= 2 ? 5 : 4;
    }
    if (typeof runId === "string" && KEY.test(runId) && integer(stageIndex, 255)) {
      const current = Object.hasOwn(wallet.runs, runId) ? wallet.runs[runId] : null;
      const leg = current ?? {claimed:0,ended:false};
      const eligible = !leg.ended && (current || (won&&makeRunRoom(wallet)));
      // A late join can first earn on any leg; a completed leg can never pay again.
      if (eligible && won && stageIndex >= leg.claimed) {
        leg.claimed = stageIndex+1;
        legPoints = LEVEL_POINTS[index] * (boss ? 2 : 1);
        points += legPoints + (integer(perk, 50) ? perk : 0);
        if (boss && fullRun) {
          points += LEVEL_POINTS[index] + courseBonus(normalizedLength(length));
          if (index > levelIndex(wallet.tier)) {
            wallet.tier = level;
            unlockedTier = level;
          }
        }
        if (boss && leg.loadout?.kind === "high-stakes")
          points += (stakePayout = quoteCampaignLoadout(wallet, "high-stakes", leg.loadout.level,leg.loadout.length)?.payout ?? 0);
      }
      if (eligible && ((won && boss) || ended)) leg.ended = true;
      if (eligible && (won || ended)) wallet.runs[runId] = leg;
    }
  }
  points = Math.min(points, MAX_POINTS - wallet.earned);
  wallet.earned += points;
  return {points, balance:wallet.earned-wallet.spent, legPoints, newGoals, unlockedTier, stakePayout};
}
