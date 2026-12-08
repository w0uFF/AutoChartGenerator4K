export const CINEMATIC_LANGUAGES=Object.freeze({
  en:"English",fr:"French",es:"Spanish",de:"German",it:"Italian",pt:"Portuguese",
  zh:"Chinese (Simplified)",ja:"Japanese",ko:"Korean",ru:"Russian"
});

export const normalizeCinematicLanguage=value=>value==="off"||Object.hasOwn(CINEMATIC_LANGUAGES,value)?value:"auto";

export function resolveCinematicLanguage(setting,preferences){
  const choice=normalizeCinematicLanguage(setting);
  if(choice==="off")return null;
  if(choice!=="auto")return choice;
  const list=Array.isArray(preferences)?preferences:[preferences];
  for(const entry of list){
    if(typeof entry!=="string")continue;
    const base=entry.trim().toLowerCase().split(/[-_]/,1)[0];
    if(Object.hasOwn(CINEMATIC_LANGUAGES,base))return base==="en"?null:base;
  }
  return null;
}
