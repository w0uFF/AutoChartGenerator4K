import { HIGH_STAKES_BONUS_PERCENT } from "./campaign-economy.mjs?v=968";
import { roguePerk, roguePerkDescription, rogueTimingWindowScale } from "./rogue-intermission.mjs?v=944";

const types={upgrade:"Upgrade",neutral:"Neutral",risk:"Risk",rule:"Boss rule",permanent:"Permanent"};
const roundPercent=n=>Math.round((n-1)*1000)/10;

export function soloHighStakesActive(expedition,index,total) {
  return expedition?.modifier==="high-stakes" && index>=Math.ceil((total-1)/2);
}

export function campaignActiveEffects({
  perkId, level="normal", rivalLevels=level, loadout="none", retryUsed=false, stakeActive=false,
  stakePercent=HIGH_STAKES_BONUS_PERCENT, durableStake=false, coop=false, pending=false, stageAvailable=true,
  bossWindow=1, permanent=[]
}={}) {
  const effects=[], perk=stageAvailable?roguePerk(perkId):null;
  if(perk)effects.push({kind:perk.kind,scope:"This track",name:perk.label,detail:roguePerkDescription(perk.id,level,rivalLevels)});
  if(loadout==="second-chance"){
    effects.push({kind:"upgrade",scope:"Whole run",name:"Second Chance",
      detail:retryUsed?"Retry already used.":coop?"The team can retry one lost duel.":"Retry one lost duel.",inactive:retryUsed});
  }else if(loadout==="high-stakes"){
    const when=stakeActive?"Rivals are tougher on this track.":"Rivals get tougher from halfway through the run.";
    const payout=durableStake?(coop?"Beat the boss to earn bonus Medal Points for the sponsor. A win wears the item down; a lost run consumes it.":
      "Beat the boss for +"+stakePercent+"% bonus Medal Points. "+(stakePercent>10?"Keep the item at +"+(stakePercent-10)+"%. ":"The item breaks after this win. ")+"Lose the run and it’s gone."):
      stakePercent===null?"The original stake payout applies if you beat the boss.":
      coop?"The sponsor gets the stake back plus "+stakePercent+"% on wins and perk rewards if the team beats the boss.":
        "Beat the boss to get the stake back plus "+stakePercent+"% on wins and perk rewards.";
    effects.push({kind:"risk",scope:"Whole run",name:"High Stakes",detail:when+" "+payout});
  }
  const bossTiming=stageAvailable&&bossWindow!==1;
  if(bossTiming)effects.push({kind:"rule",scope:"This track",name:"Boss Timing",detail:`Hit windows are ${Math.abs(roundPercent(bossWindow))}% narrower before perks.`});
  for(const entry of permanent){
    if(entry?.name&&entry?.detail)effects.push({...entry,kind:entry.kind??"permanent",scope:"Permanent"});
  }
  const timing=stageAvailable?roundPercent(rogueTimingWindowScale(bossWindow,perk?.id)):0;
  const summary=[];
  if(timing)summary.push(`Hit windows ${Math.abs(timing)}% ${timing>0?"wider":"narrower"}`);
  if(perk?.id==="ghost-notes")summary.push("Ghost notes on");
  const empty=pending?"No card locked in for the next track yet.":"No bonus or risk active.";
  return {effects,summary,empty};
}

export function mountCampaignActiveEffects(root,{id}={}) {
  const doc=root.ownerDocument, header=doc.createElement("h3"), desc=doc.createElement("p"), list=doc.createElement("ul");
  root.classList.add("campaign-active-effects");
  header.textContent="Active effects";header.id=id;
  root.setAttribute("aria-labelledby",id);
  desc.className="campaign-effect-summary";
  desc.setAttribute("aria-live","polite");
  root.replaceChildren(header,desc,list);
  let previous="";
  return function update(options){
    root.hidden=!options;
    if(!options)return;
    const {effects,summary,empty}=campaignActiveEffects(options);
    const signature=JSON.stringify([effects,summary,empty,options.pending]);
    if(signature===previous)return;
    previous=signature;
    desc.textContent=summary.length?summary.join(" · "):effects.length
      ?options.pending?"Track card not locked in yet.":"":empty;
    desc.hidden=!desc.textContent;
    list.hidden=!effects.length;
    list.replaceChildren(...effects.map(effect=>{
      const row=doc.createElement("li"), body=doc.createElement("div"), name=doc.createElement("strong"),
        detail=doc.createElement("small"), badge=doc.createElement("span");
      row.dataset.effectKind=effect.kind;
      row.toggleAttribute("data-effect-used",Boolean(effect.inactive));
      name.textContent=effect.name;
      detail.textContent=effect.detail;
      badge.className="campaign-effect-kind";
      badge.textContent=(types[effect.kind]??"Modifier")+" · "+effect.scope;
      body.append(name,detail);row.append(badge,body);
      return row;
    }));
  };
}
