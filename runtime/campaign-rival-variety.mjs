const uniqueIds = ids => [...new Set((ids ?? []).filter(id=>typeof id==="string"&&id.length))];

function seededRank(seed,id){
  let hash=2166136261;
  for(const char of String(seed)+":"+id)hash=Math.imul(hash^char.codePointAt(0),16777619);
  hash=Math.imul(hash^(hash>>>16),0x7feb352d);
  hash=Math.imul(hash^(hash>>>15),0x846ca68b);
  return (hash^(hash>>>16))>>>0;
}

function rivalPool({roster,avoidDogs=[],history=[]}){
  const excluded=new Set(avoidDogs);
  const candidates=uniqueIds(roster).filter(id=>!excluded.has(id));
  const stats=new Map(candidates.map(id=>[id,{uses:0,last:-1}]));
  history.forEach((stage,index)=>{
    for(const id of uniqueIds(stage)){
      const stat=stats.get(id);
      if(stat){stat.uses++;stat.last=index;}
    }
  });
  const sortByAge=(a,b)=>stats.get(a).last-stats.get(b).last;
  const fresh=candidates.filter(id=>!stats.get(id).uses);
  const seen=candidates.filter(id=>stats.get(id).uses).sort((a,b)=>
    Number(stats.get(a).last===history.length-1)-Number(stats.get(b).last===history.length-1)
    ||stats.get(a).uses-stats.get(b).uses||sortByAge(a,b));
  return {fresh,seen,stats};
}

// Use the fresh subset for the rival ballot even if that means fewer distinct dogs.
// When only one fresh dog remains, different tracks can still be offered with that dog.
export function campaignRivalCandidates({history=[],...config}){
  const {fresh,seen,stats}=rivalPool({...config,history});
  if(fresh.length)return fresh;
  const rested=seen.filter(id=>stats.get(id).last!==history.length-1);
  return rested.length?rested:seen;
}

export function campaignRivalTeam({roster,avoidDogs,history=[],count=1,seed="",lead}){
  const {fresh,seen,stats}=rivalPool({roster,avoidDogs,history});
  if(!Number.isInteger(count)||count<=0)return [];
  const seeded=(a,b)=>seededRank(seed,a)-seededRank(seed,b)||a.localeCompare(b,"en");
  const priority=(a,b)=>
    Number(stats.get(a).last===history.length-1)-Number(stats.get(b).last===history.length-1)
    ||stats.get(a).uses-stats.get(b).uses||stats.get(a).last-stats.get(b).last||seeded(a,b);
  const ranked=[...fresh.sort(seeded),...seen.sort(priority)];
  const chosen=ranked.includes(lead)?[lead]:[];
  for(const id of ranked){
    if(chosen.length>=count)break;
    if(id!==lead)chosen.push(id);
  }
  return chosen;
}

export function soloCampaignLineup({tracks,bossTrack,bossRival,expedition,roster,own,seed,played=0}){
  const history=[];
  for(const [index,track] of tracks.entries()){
    if(track===bossTrack){history.push([bossRival]);continue;}
    const size=tracks[index+1]===bossTrack?2:1, saved=expedition?.lineup?.[index];
    const decision=expedition?.stages?.find(stage=>stage.index===index);
    const lead=saved?.find(dog=>dog!==own)??(index===0?expedition?.opener?.[0]:undefined)??decision?.rivals.find(offer=>offer.id===decision.rival)?.dog;
    const keep=saved?.length===size&&saved.every(dog=>roster.includes(dog))&&(index<played||!saved.includes(own));
    history.push(keep?[...saved]:campaignRivalTeam({
      roster,avoidDogs:[own,bossRival],history,count:size,seed:seed+":"+index+":"+track,lead
    }));
  }
  return history;
}
