export const WUFFRUN_MODE = "wuffrun";
export const FREE_PLAY_MODES = Object.freeze([
  Object.freeze({id:"pulsefour",name:"WuffMania",tag:"KEY RHYTHM",description:"Tap and hold notes as they reach the hit line."}),
  Object.freeze({id:"wuffhero",name:"WuffHero",tag:"EXPERIMENTAL · GUITAR",description:"Hold frets and strum with your guitar or keyboard."}),
  Object.freeze({id:"kibble-run",name:"WuffbeatVR",tag:"EXPERIMENTAL · VR",description:"Use both paws to catch kibble to the beat."}),
  Object.freeze({id:WUFFRUN_MODE,name:"WuffRun",tag:"EXPERIMENTAL · 2D Rhythm Platformer",description:"Jump, slide and paw your way through the beat."})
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
const entryModes=Object.freeze({
  free: FREE_PLAY_MODES.map(mode=>mode.id),
  campaign: ["pulsefour","wuffhero","kibble-run"],
  "campaign-collections": ["pulsefour","wuffhero","kibble-run"],
  "campaign-rivals": ["pulsefour","wuffhero"]
});
export const entryAcceptsMode=(entry,mode)=>Object.hasOwn(entryModes,entry)&&entryModes[entry].includes(mode);
export function saveFreePlayMode(store,value) {
  const valid=freePlayMode(value);
  try{store.setItem(key,valid);}catch{}
  return valid;
}
