import {COLLECTION_SHOP_PRICES} from "./medal-shop-collections.mjs?v=900";
const LEVELS = ["easy", "normal", "hard", "expert"];
const GOALS = new Set(["precision", "combo", "holds", "clean"]);
const KEY = /^[a-z0-9][a-z0-9_-]{0,95}$/u;
const integer = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const goalKey = /^(?:[a-z0-9][a-z0-9_-]{0,95}):(precision|combo|holds|clean)$/u;
const MAX_RUNS = 1024;
const MAX_GOALS = 768;
const MAX_SHOP_TRACKS = 8192;
const SHOP_REQUIRED = [3,5,7,10];
const MAX_POINTS = 10_000_000;
const LEVEL_POINTS = [10, 11, 13, 15];
const RISK_COST = [18, 20, 23, 26];
const SECOND_CHANCE_COST = [20, 22, 24, 27];
const levelIndex = level => LEVELS.indexOf(level);
const kinds = ["none", "second-chance", "high-stakes"];
const paidKinds = kinds.slice(1);
const MAX_GEAR_PER_TIER = 9999;
export const CAMPAIGN_GEAR_QUANTITIES = Object.freeze([1,5,10]);
const gearCost = (kind,index) => kind === "second-chance" ? SECOND_CHANCE_COST[index] : kind === "high-stakes" ? RISK_COST[index] : 0;
const gearQuantity = (wallet,kind,level) => wallet?.gear?.[kind]?.[level] ?? 0;
const secondChanceReserved = (wallet,level) => Object.values(wallet?.runs ?? {}).filter(row => !row.ended &&
  row.loadout?.retryStatus === "reserved" && row.loadout.inventoryTier === level).length;
const availableGearQuantity = (wallet,kind,level) => Math.max(0,gearQuantity(wallet,kind,level) -
  (kind === "second-chance" ? secondChanceReserved(wallet,level) : 0));
function removeGear(wallet,kind,level){
  const stock=wallet.gear?.[kind];
  if(!stock?.[level])return false;
  if(--stock[level]===0)delete stock[level];
  if(!Object.keys(stock).length)delete wallet.gear[kind];
  if(!Object.keys(wallet.gear).length)delete wallet.gear;
  return true;
}
const validLength = length => integer(length, 256) && length>=4;
const normalizedLength = length => validLength(length) ? length : 6;
export const HIGH_STAKES_BONUS_PERCENT=30;
export function highStakesWearLabel(rate=HIGH_STAKES_BONUS_PERCENT){
  const rates=[30,20,10].filter(baseRate=>baseRate<=rate);
  if(!rates.length)return "";
  return rates.length+(rates.length===1?" use":" uses")+" left · "+rates.map(value=>"+"+value+"%").join(" → ")+" → breaks";
}
const wornRates=[10,20];
const wornCount=(wallet,level,rate)=>wallet?.stakeWear?.[level]?.[rate]??0;
const nextStakeRate=(wallet,level)=>wornRates.find(rate=>wornCount(wallet,level,rate)>0)??HIGH_STAKES_BONUS_PERCENT;
const stakeReserveCount=(wallet,level)=>Object.values(wallet?.runs??{}).filter(row=>!row.ended&&row.loadout?.stake?.durable&&
  row.loadout.stake.bonusPercent>10&&(row.loadout.inventoryTier??row.loadout.level)===level).length;
const gearCapacityUsed=(wallet,kind,level)=>gearQuantity(wallet,kind,level)+(kind==="high-stakes"?stakeReserveCount(wallet,level):0);
function takeWornStake(wallet,level,rate){
  const worn=wallet.stakeWear?.[level];
  if(!worn?.[rate])return;
  if(--worn[rate]===0)delete worn[rate];
  if(!Object.keys(worn).length)delete wallet.stakeWear[level];
  if(!Object.keys(wallet.stakeWear).length)delete wallet.stakeWear;
}
function returnWornStake(wallet,level,rate){
  const stock=((wallet.gear??={})["high-stakes"]??={});
  const worn=(wallet.stakeWear??={})[level]??={};
  stock[level]=gearQuantity(wallet,"high-stakes",level)+1;
  worn[rate]=wornCount(wallet,level,rate)+1;
}
const legacyStakeFactor = length => length>=9 ? 3 : length>=8 ? 2.35 : length>=6 ? 2 : 1.25;
const courseBonus = length => length>=9 ? 8 : length>=8 ? 4 : length>=6 ? 2 : 0;
function makeRunRoom(wallet) {
  if(Object.keys(wallet.runs).length<MAX_RUNS)return true;
  // Retain a large replay-protection history; old finalized runs cannot be resumed in the campaign.
  const ended=Object.keys(wallet.runs).filter(id=>wallet.runs[id].ended).slice(0,32);
  for(const id of ended)delete wallet.runs[id];
  return ended.length>0;
}

export const CAMPAIGN_COSMETICS = Object.freeze({
  ...COLLECTION_SHOP_PRICES,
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
  const gear = {};
  if (Object.hasOwn(raw,"gear")) {
    if (!raw.gear || typeof raw.gear !== "object" || Array.isArray(raw.gear)) return fail();
    for (const [kind, stock] of Object.entries(raw.gear)) {
      if (!paidKinds.includes(kind) || !stock || typeof stock !== "object" || Array.isArray(stock)) return fail();
      for (const [level, count] of Object.entries(stock)) {
        if (levelIndex(level) < 0 || !integer(count, MAX_GEAR_PER_TIER)) return fail();
        if (count) (gear[kind] ??= {})[level] = count;
      }
    }
  }
  const stakeWear={};
  if(Object.hasOwn(raw,"stakeWear")){
    if(!raw.stakeWear||typeof raw.stakeWear!=="object"||Array.isArray(raw.stakeWear))return fail();
    for(const [level,rates] of Object.entries(raw.stakeWear)){
      if(levelIndex(level)<0||!rates||typeof rates!=="object"||Array.isArray(rates))return fail();
      let worn=0;
      for(const [rate,count] of Object.entries(rates)){
        if(!["10","20"].includes(rate)||!integer(count,MAX_GEAR_PER_TIER))return fail();
        worn+=count;
        if(count)(stakeWear[level]??={})[rate]=count;
      }
      if(worn>gearQuantity({gear},"high-stakes",level))return fail();
    }
  }
  const shopClears = {};
  if (Object.hasOwn(raw,"shopClears")) {
    const source=raw.shopClears;
    if (!source || typeof source!=="object" || Array.isArray(source) || Object.keys(source).length>MAX_SHOP_TRACKS) return fail();
    for(const [id,level] of Object.entries(source)){
      if(!KEY.test(id)||levelIndex(level)<0)return fail();
      shopClears[id]=level;
    }
  }
  const safeRuns = {};
  for (const [id, row] of Object.entries(runs)) {
    if (!KEY.test(id) || !row || !integer(row.claimed, 256) || typeof row.ended !== "boolean") return fail();
    const loadout = row.loadout;
    if (loadout && (!kinds.includes(loadout.kind) || levelIndex(loadout.level) < 0 || (loadout.length!=null&&!validLength(loadout.length)))) return fail();
    const inventoryTier = loadout?.inventoryTier;
    if (inventoryTier !== undefined && (!paidKinds.includes(loadout.kind) || levelIndex(inventoryTier) < levelIndex(loadout.level))) return fail();
    const retryStatus=loadout?.retryStatus;
    if(retryStatus!==undefined&&(loadout.kind!=="second-chance"||!inventoryTier||!["reserved","used"].includes(retryStatus)))return fail();
    const stake=loadout?.stake;
    if(stake!==undefined&&(!stake||loadout.kind!=="high-stakes"||
      (stake.durable===true
        ?stake.returnPoints!==0||![10,20,HIGH_STAKES_BONUS_PERCENT].includes(stake.bonusPercent)
        :Object.hasOwn(stake,"durable")||stake.returnPoints!==gearCost("high-stakes",levelIndex(inventoryTier??loadout.level))||
          stake.bonusPercent!==HIGH_STAKES_BONUS_PERCENT)||
      !integer(stake.eligiblePoints,row.claimed*80)))return fail();
    Object.defineProperty(safeRuns, id, {value:{
      claimed:row.claimed, ended:row.ended,
      ...(loadout && {loadout:{kind:loadout.kind,level:loadout.level,length:normalizedLength(loadout.length),...(inventoryTier!==undefined&&{inventoryTier}),...(retryStatus!==undefined&&{retryStatus}),
        ...(stake&&{stake:{returnPoints:stake.returnPoints,bonusPercent:stake.bonusPercent,eligiblePoints:stake.eligiblePoints,...(stake.durable&&{durable:true})}})}})
    }, enumerable:true, configurable:true, writable:true});
  }
  for(const level of LEVELS)if(secondChanceReserved({runs:safeRuns},level)>gearQuantity({gear},"second-chance",level))return fail();
  for(const level of LEVELS)if(gearCapacityUsed({gear,runs:safeRuns},"high-stakes",level)>MAX_GEAR_PER_TIER)return fail();
  return {earned, spent, tier, goals:[...new Set(goals)], runs:safeRuns, ...(Object.keys(gear).length&&{gear}), ...(Object.keys(stakeWear).length&&{stakeWear}), ...(Object.keys(shopClears).length&&{shopClears})};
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
export function recordCampaignShopClear(wallet,trackId,level){
  const rank=levelIndex(level);
  if(!wallet||typeof trackId!=="string"||!KEY.test(trackId)||rank<0)return false;
  const clears=wallet.shopClears??{};
  const existing=Object.hasOwn(clears,trackId);
  if(existing?levelIndex(clears[trackId])>=rank:Object.keys(clears).length>=MAX_SHOP_TRACKS)return false;
  clears[trackId]=level;
  wallet.shopClears=clears;
  return true;
}
export function campaignShopProgress(wallet,level){
  const rank=levelIndex(level);
  if(rank<0)return null;
  let completed=0;
  for(const clearLevel of Object.values(wallet?.shopClears??{}))if(levelIndex(clearLevel)>=rank)completed++;
  const required=SHOP_REQUIRED[rank],legacyUnlocked=campaignTierAllows(wallet,level);
  return {level,completed,required,legacyUnlocked,unlocked:legacyUnlocked||completed>=required};
}

export function quoteCampaignGear(wallet, kind, level) {
  const index = levelIndex(level);
  if (index < 0 || !kinds.includes(kind)) return null;
  const cost = gearCost(kind,index);
  const balance = Math.max(0, Number(wallet?.earned ?? 0) - Number(wallet?.spent ?? 0));
  const usableTiers=LEVELS.slice(index);
  const count=tier=>availableGearQuantity(wallet,kind,tier);
  const owned=usableTiers.reduce((sum,tier)=>sum+count(tier),0);
  const exactOwned=count(level);
  const inventoryTier=usableTiers.find(tier=>count(tier)>0)??null;
  const maxPurchasable=cost>0?Math.min(Math.floor(balance/cost),MAX_GEAR_PER_TIER-gearCapacityUsed(wallet,kind,level)):0;
  const allowedQuantities=CAMPAIGN_GEAR_QUANTITIES.filter(quantity=>quantity<=maxPurchasable);
  return {kind,level,cost,balance,allowed:allowedQuantities.length>0,owned,exactOwned,inventoryTier,maxPurchasable,allowedQuantities,
    chargeOnLaunch:inventoryTier?0:cost,...(kind==="high-stakes"&&{nextBonusPercent:inventoryTier?nextStakeRate(wallet,inventoryTier):HIGH_STAKES_BONUS_PERCENT})};
}

export function buyCampaignGear(wallet, kind, level, quantity=1) {
  const quote=quoteCampaignGear(wallet,kind,level);
  if (!quote || !quote.cost || !CAMPAIGN_GEAR_QUANTITIES.includes(quantity)) return {ok:false,reason:"invalid"};
  const totalCost=quote.cost*quantity;
  if (!quote.allowedQuantities.includes(quantity))
    return {...quote,quantity,totalCost,ok:false,reason:quote.balance<totalCost?"balance":"limit"};
  const stock=((wallet.gear ??= {})[kind] ??= {});
  stock[level]=gearQuantity(wallet,kind,level)+quantity;
  wallet.spent+=totalCost;
  return {...quoteCampaignGear(wallet,kind,level),quantity,totalCost,ok:true};
}

export function quoteCampaignLoadout(wallet, kind, level, length) {
  const quote=quoteCampaignGear(wallet,kind,level);
  if (!quote) return null;
  length=normalizedLength(length);
  const bonusPercent=kind==="high-stakes"?quote.nextBonusPercent:0;
  const space=kind!=="high-stakes"||quote.inventoryTier||gearCapacityUsed(wallet,kind,level)<MAX_GEAR_PER_TIER;
  return {...quote,length,bonusPercent,stakeReturn:0,allowed:Boolean(space&&quote.balance>=quote.chargeOnLaunch)};
}

export function buyCampaignLoadout(wallet, runId, kind, level, length, {requireStock=false}={}) {
  const quote = quoteCampaignLoadout(wallet, kind, level, length);
  if (!quote || typeof runId !== "string" || !KEY.test(runId)) return {ok:false, reason:"invalid"};
  const previous = Object.hasOwn(wallet.runs, runId) ? wallet.runs[runId] : null;
  const priorGear = previous?.loadout?.inventoryTier ?? null;
  if(requireStock&&kind!=="none"&&!priorGear&&!quote.inventoryTier)return {...quote,ok:false,reason:"stock"};
  if(requireStock&&kind!=="none"&&previous?.loadout&&!priorGear)return {...quote,ok:false,reason:"stock"};
  if (previous?.loadout?.kind === kind && previous.loadout.level === level && previous.loadout.length === quote.length && !previous.ended)
    return {...quote,inventoryTier:priorGear,chargeOnLaunch:0,ok:true,allowed:true,unchanged:true,
      ...(kind==="high-stakes"&&(previous.loadout.stake
        ?{bonusPercent:previous.loadout.stake.bonusPercent,stakeReturn:previous.loadout.stake.returnPoints}
        :{bonusPercent:0,stakeReturn:0,payout:Math.round(quote.cost*legacyStakeFactor(quote.length))}))};
  if (previous?.ended || previous?.claimed || previous?.loadout) return {...quote, ok:false, reason:"started"};
  if (!quote.allowed) return {...quote, ok:false, reason:"balance"};
  if(kind==="none")return {...quote,ok:true,unchanged:true};
  if (!previous && !makeRunRoom(wallet)) return {...quote, ok:false, reason:"limit"};
  const reserveRetry=kind==="second-chance";
  const inventoryTier=quote.inventoryTier??(reserveRetry?level:null);
  if(reserveRetry&&!quote.inventoryTier){
    const stock=((wallet.gear??={})[kind]??={});
    if(gearQuantity(wallet,kind,level)>=MAX_GEAR_PER_TIER)return {...quote,ok:false,reason:"limit"};
    stock[level]=gearQuantity(wallet,kind,level)+1;
  }else if(!reserveRetry&&quote.inventoryTier){
    removeGear(wallet,kind,quote.inventoryTier);
    if(kind==="high-stakes")takeWornStake(wallet,quote.inventoryTier,quote.bonusPercent);
  }
  wallet.spent += quote.chargeOnLaunch;
  wallet.runs[runId] = {claimed:0, ended:false, loadout:{kind,level,length:quote.length,...(inventoryTier&&{inventoryTier}),...(reserveRetry&&{retryStatus:"reserved"}),
    ...(quote.bonusPercent&&{stake:{returnPoints:0,bonusPercent:quote.bonusPercent,eligiblePoints:0,durable:true}})}};
  const remaining=quoteCampaignGear(wallet,kind,level);
  return {...quote,inventoryTier,owned:remaining.owned,exactOwned:remaining.exactOwned,balance:remaining.balance,ok:true};
}

export function awardCampaignEconomy(wallet, {runId,stageIndex,trackId,level,won,boss,fullRun,earned,perk,ended,length,retried} = {}) {
  const index = levelIndex(level), newGoals = [];
  let points = 0, unlockedTier = null, stakePayout = 0, stakeReturn = 0, stakeBonus = 0, legPoints = 0, secondChanceKept = false, stakeNextPercent = null, stakeBroke = false, stakeLost = false;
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
        legPoints = Math.min(LEVEL_POINTS[index]*(boss?2:1),Math.max(0,MAX_POINTS-wallet.earned-points));
        const perkPoints=integer(perk,50)?Math.min(perk,Math.max(0,MAX_POINTS-wallet.earned-points-legPoints)):0;
        const stake=leg.loadout?.stake;
        if(stake)stake.eligiblePoints+=legPoints+perkPoints;
        points+=legPoints+perkPoints;
        if (boss && fullRun) {
          points += LEVEL_POINTS[index] + courseBonus(normalizedLength(length));
          if (index > levelIndex(wallet.tier)) {
            wallet.tier = level;
            unlockedTier = level;
          }
        }
        if (boss && leg.loadout?.kind === "high-stakes") {
          const room=Math.max(0,MAX_POINTS-wallet.earned-points);
          if(stake){
            stakeReturn=Math.min(room,stake.returnPoints);
            stakeBonus=Math.min(room-stakeReturn,Math.round(stake.eligiblePoints*stake.bonusPercent/100));
            stakePayout=stakeReturn+stakeBonus;
            if(stake.durable){
              if(stake.bonusPercent>10){
                stakeNextPercent=stake.bonusPercent-10;
                returnWornStake(wallet,leg.loadout.inventoryTier??leg.loadout.level,stakeNextPercent);
              }else stakeBroke=true;
            }
          }else{
            stakePayout=Math.min(room,Math.round(gearCost("high-stakes",levelIndex(leg.loadout.level))*legacyStakeFactor(leg.loadout.length)));
          }
          points+=stakePayout;
        }
      }
      if (eligible && retried===true && !won && leg.loadout?.retryStatus==="reserved" &&
          removeGear(wallet,"second-chance",leg.loadout.inventoryTier)) leg.loadout.retryStatus="used";
      if (eligible && ((won && boss) || ended)) {
        leg.ended = true;
        secondChanceKept = leg.loadout?.retryStatus === "reserved";
        stakeLost=Boolean(!won&&leg.loadout?.stake?.durable);
      }
      if (eligible && (won || ended)) wallet.runs[runId] = leg;
    }
  }
  points = Math.min(points, MAX_POINTS - wallet.earned);
  wallet.earned += points;
  return {points, balance:wallet.earned-wallet.spent, legPoints, newGoals, unlockedTier, stakePayout, stakeReturn, stakeBonus, stakeNextPercent, stakeBroke, stakeLost, secondChanceKept};
}
