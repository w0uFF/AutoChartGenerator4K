const preset=(id,label,highway)=>Object.freeze({id,label,notes:id,hud:id,highway});
export const APPEARANCE_PRESETS=Object.freeze([
 preset('arrow-neon','Arrow Neon','graphite-copper'),
 preset('glass-circuit','Glass Circuit','signal-grid'),
 preset('ember-glyph','Ember Glyph','velvet-deco'),
 preset('quartz-pulse','Quartz Pulse','midnight-slate'),
 preset('ethereal-prism','Ethereal Prism','graphite-foundry')
]);
export const appearancePreset=id=>APPEARANCE_PRESETS.find(p=>p.id===id)??null;
export const matchAppearancePreset=({notes,hud,highway})=>APPEARANCE_PRESETS.find(p=>p.notes===notes&&p.hud===hud&&p.highway===highway)?.id??'';
