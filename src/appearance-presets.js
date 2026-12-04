const preset=(id,label,highway,background=id)=>Object.freeze({id,label,notes:id,hud:id,highway,background});
export const APPEARANCE_PRESETS=Object.freeze([
 preset('arrow-neon','Arrow Neon','graphite-copper','default'),
 preset('glass-circuit','Glass Circuit','signal-grid'),
 preset('ember-glyph','Ember Glyph','velvet-deco'),
 preset('quartz-pulse','Quartz Pulse','midnight-slate'),
 preset('ethereal-prism','Ethereal Prism','graphite-foundry')
]);
export const appearancePreset=id=>APPEARANCE_PRESETS.find(p=>p.id===id)??null;
export const matchAppearancePreset=({notes,hud,highway,background})=>APPEARANCE_PRESETS.find(p=>p.notes===notes&&p.hud===hud&&p.highway===highway&&p.background===background)?.id??'';

export const DEFAULT_APPEARANCE_PRESET=appearancePreset('ethereal-prism');
const LEGACY_APPEARANCE_PRESET=appearancePreset('arrow-neon');
export function initialSkinSettings(saved,existing=false){
 const base=existing?LEGACY_APPEARANCE_PRESET:DEFAULT_APPEARANCE_PRESET;
 return {skinId:saved?.skinId??base.notes,hudId:saved?.hudId??saved?.skinId??base.hud,
  highwaySkin:saved?.highwaySkin??base.highway,gameplayBackgroundSkin:saved?.gameplayBackgroundSkin??base.background};
}
