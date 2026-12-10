const root=new URL('../',import.meta.url);
const groups=[
  ['Starter Playlist','tracks-starter-673.json'],
  ['Dog Campaign','tracks-dog-campaign.json'],
  ['L’Empire du Gaming','tracks-empire-gaming.json']
];
const chartPath=/^assets\/charts\/[\w/-]+\.json$/i;
const audioPath=/^assets\/audio\/[\w/-]+\.(?:mp3|wav|ogg|m4a|flac)$/i;
export const stageDogs=Object.freeze({
  'Brahtan':'stance/beauceron', 'Torro':'stance/corgi', 'Bloom':'stance/collie',
  'Gamine':'gamine/idle', 'Biscuit':'stance/beagle', 'Bleiz':'stance/swiss',
  'Siouda':'stance/aussie', 'Spike':'stance/malinois', 'Billie':'stance/staffie'
});
export async function loadCatalog(){
  const manifests=await Promise.allSettled(groups.map(async ([label,path])=>{
    const response=await fetch(new URL('assets/'+path,root));
    if(!response.ok)throw Error('Missing track manifest');
    return [label,await response.json()];
  }));
  const seen=new Set(), catalog=[];
  for(const entry of manifests){
    if(entry.status!=='fulfilled')continue;
    const [label,items]=entry.value;
    if(!Array.isArray(items))continue;
    const tracks=[];
    for(const row of items){
      if(!row||!row.id||!row.title||row.hidden||row.collectionOnly||seen.has(row.id))continue;
      if(!chartPath.test(row.chart)||!audioPath.test(row.audio))continue;
      seen.add(row.id);
      tracks.push({id:row.id,title:row.title,chart:new URL(row.chart,root),audio:new URL(row.audio,root)});
    }
    if(tracks.length)catalog.push({label,tracks});
  }
  if(!catalog.length)throw Error('Track library unavailable');
  return catalog;
}
