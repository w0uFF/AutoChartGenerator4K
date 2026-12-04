const RAW_MAX=1_000_000;
const make=(id,label,description,windowScale,scorePercent)=>Object.freeze({id,label,description,windowScale,scorePercent});

export const GAMEPLAY_MODIFIERS=Object.freeze({
 standard:make('standard','Standard','Normal timing windows and scoring.',1,0),
 'strict-timing':make('strict-timing','Strict timing','25% narrower timing windows. Earn a 3% score bonus.',.75,3),
 'lenient-timing':make('lenient-timing','Lenient timing','25% wider timing windows. Take a 3% score penalty.',1.25,-3)
});

export function gameplayModifier(id){
 return typeof id==='string'&&Object.hasOwn(GAMEPLAY_MODIFIERS,id)?id:'standard';
}

export function modifierAdjustedScore(raw,id){
 const base=Number.isFinite(raw)?Math.max(0,Math.min(RAW_MAX,Math.round(raw))):0;
 const {scorePercent}=GAMEPLAY_MODIFIERS[gameplayModifier(id)];
 return Math.round(base*(100+scorePercent)/100);
}
