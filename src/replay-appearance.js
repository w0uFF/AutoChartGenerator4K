import {normalizeHighwaySkin} from './highway-skin.js';
import {normalizePlayfieldPosition,normalizeScrollDirection} from './playfield-preferences.js';
import {normalizeHudLayout,normalizeHudVisibility} from './hud-layout.js';
import {DEFAULT_BACKGROUND,normalizeBackgroundSkin,validBackgroundId} from './gameplay-background.js';

const skinId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9_-]{0,95}$/i.test(id)?id:null;

export function normalizeReplayAppearance(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const notes=skinId(value.notes),hud=skinId(value.hud),backgroundSkin=normalizeBackgroundSkin(value.backgroundSkin);
 if(!notes||!hud)return null;
 return {notes,hud,hallway:['full','dim','off'].includes(value.hallway)?value.hallway:'full',
  ...(Object.hasOwn(value,'highwaySkin')?{highwaySkin:normalizeHighwaySkin(value.highwaySkin)}:{}),
  layout:normalizeHudLayout(value.layout),visibility:normalizeHudVisibility(value.visibility),
  ...(backgroundSkin!==DEFAULT_BACKGROUND?{backgroundSkin}:{}),
  ...(validBackgroundId(value.backgroundId)?{backgroundId:value.backgroundId}:{}),
  ...(Object.hasOwn(value,'direction')?{direction:normalizeScrollDirection(value.direction)}:{}),
  ...(Object.hasOwn(value,'playfieldPosition')?{playfieldPosition:normalizePlayfieldPosition(value.playfieldPosition)}:{})};
}
