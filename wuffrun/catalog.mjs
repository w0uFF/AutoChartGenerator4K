const root=new URL("../assets/",import.meta.url);
export const collections=[
  ["Starter Playlist","tracks-starter-673.json","starter-playlist.webp"],
  ["Dog Campaign","tracks-dog-campaign.json","dog-campaign.webp"],
  ["L’Empire du Gaming","tracks-empire-gaming.json","empire-gaming.webp"],
  ["Maman est en haut","tracks-maman-est-en-haut.json",null]
];

function asset(value,folder,ext){
  if(typeof value!=="string"||!new RegExp(`^assets/${folder}/[a-z0-9_-]+(?:/[a-z0-9_-]+)*\\.(?:${ext})$`,"i").test(value))return null;
  return new URL(value.slice(7),root).href;
}

export async function loadRunLibrary(fetcher=fetch){
  const groups=await Promise.all(collections.map(async ([group,file,cover])=>{
    const response=await fetcher(new URL(file,root));
    if(!response.ok)throw Error(`Could not load ${group}.`);
    const rows=await response.json();
    if(!Array.isArray(rows))throw Error(`Invalid ${group} track list.`);
    return rows.filter(t=>!t.hidden&&/^[a-z0-9-]{1,80}$/.test(t.id??"")&&typeof t.title==="string")
      .flatMap(t=>{
        const audio=asset(t.audio,"audio","wav|mp3|ogg|m4a|flac");
        if(!audio)return [];
        return [{id:t.id,title:t.displayTitle?.trim()||t.title,group,audio,
          cover:asset(t.cover,"albums","webp|png|jpg|jpeg")||(cover?new URL("albums/"+cover,root).href:null)}];
      });
  }));
  return [...new Map(groups.flat().map(t=>[t.id,t])).values()];
}
