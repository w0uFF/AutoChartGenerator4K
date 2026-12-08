export const MENU_MUSIC_SESSION_MS=30*60*1000;

export function readMenuMusicSession(storage,key,now=Date.now()){
  try{
    const row=JSON.parse(storage?.getItem(key)??"null");
    if(typeof row?.id!=="string"||!row.id||row.id.length>384||!Number.isSafeInteger(row.at)||
      row.at>now||now-row.at>=MENU_MUSIC_SESSION_MS)return null;
    return row.id;
  }catch{return null;}
}

export function saveMenuMusicSession(storage,key,id,at=Date.now()){
  try{
    if(typeof id==="string"&&id.length>0&&id.length<=384)storage?.setItem(key,JSON.stringify({id,at}));
  }catch{}
}

export function menuMusicSessionTrack(catalog,id){
  return id?catalog.find(track=>track.id===id&&!track.previewUnavailable)??null:null;
}
