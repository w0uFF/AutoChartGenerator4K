import {dogs} from "./dogs.mjs?v=soft-paws";

const keys={dog:"wuffbeat.kibble-run.dog",gates:"wuffbeat.kibble-run.gates",haptics:"wuffbeat.kibble-run.haptics"};
const dogChoice=value=>value==="random"||Object.hasOwn(dogs,value)?value:"brahtan";

export function readVrAppearance(storage){
  try{
    storage??=globalThis.localStorage;
    return {dog:dogChoice(storage.getItem(keys.dog)),gates:storage.getItem(keys.gates)!=="off",haptics:storage.getItem(keys.haptics)!=="off"};
  }catch{return {dog:"brahtan",gates:true,haptics:true};}
}
export function writeVrAppearance(patch,storage){
  try{
    storage??=globalThis.localStorage;
    for(const key of Object.keys(keys))if(Object.hasOwn(patch,key))storage.setItem(keys[key],key==="dog"?dogChoice(patch[key]):patch[key]?"on":"off");
    return true;
  }catch{return false;}
}
export const isVrAppearanceKey=key=>key===null||Object.values(keys).includes(key);
