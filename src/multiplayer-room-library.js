const ids=['easy','normal','hard','expert'];
export function roomDifficulties(track){return ids.filter(level=>track?.charts?.[level]?.notes?.length);}
export function canPickRoomTrack(track){return Boolean((track?.audio||track?.sourceFile||track?.persisted)&&roomDifficulties(track).length);}
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
const encode=new TextEncoder();
export function chartRoomKey(chart){
 const notes=chart.notes.map(n=>[n.t,n.lane,n.end>n.t?n.end:null]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 return digest(encode.encode(JSON.stringify(notes)));
}
export async function roomChartSetKey(track){
 const slots=roomDifficulties(track);
 const hashes=await Promise.all(slots.map(level=>chartRoomKey(track.charts[level])));
 return digest(encode.encode(JSON.stringify(slots.map((slot,i)=>[slot,hashes[i]]))));
}
export const roomAudioKey=async audio=>digest(await audio.arrayBuffer());
export async function makeRoomChoice(track,level,audio,chart){
 const [audioKey,chartKey]=await Promise.all([roomAudioKey(audio),chartRoomKey(chart)]);
 return {title:String(track.title).slice(0,120),slot:level,trackId:track.official?String(track.id).slice(0,100):'',audioKey,chartKey};
}
