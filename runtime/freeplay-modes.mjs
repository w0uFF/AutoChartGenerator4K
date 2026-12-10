export const FREE_PLAY_MODES = Object.freeze([
  Object.freeze({id:"pulsefour",name:"WuffMania",tag:"KEY RHYTHM",description:"Tap and hold notes as they reach the hit line."}),
  Object.freeze({id:"wuffhero",name:"WuffHero",tag:"EXPERIMENTAL · GUITAR",description:"Hold frets and strum with your guitar or keyboard."}),
  Object.freeze({id:"kibble-run",name:"WuffbeatVR",tag:"EXPERIMENTAL · VR",description:"Use both paws to catch kibble to the beat."})
]);
const key="wuffbeat-freeplay-mode-v1";
export const freePlayMode=value=>FREE_PLAY_MODES.find(mode=>mode.id===value)?.id??FREE_PLAY_MODES[0].id;
export function readRememberedGameMode(store) {
  try {
    const saved=store.getItem(key);
    return FREE_PLAY_MODES.some(mode=>mode.id===saved)?saved:null;
  }catch{return null;}
}
export const readFreePlayMode=store=>readRememberedGameMode(store)??FREE_PLAY_MODES[0].id;
export const entryAcceptsMode=(entry,mode)=>Boolean(mode)&&(entry==="campaign" ? ["pulsefour","wuffhero"].includes(mode) : FREE_PLAY_MODES.some(row=>row.id===mode));
export function saveFreePlayMode(store,value) {
  const valid=freePlayMode(value);
  try{store.setItem(key,valid);}catch{}
  return valid;
}
