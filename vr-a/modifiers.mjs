const tempos={slow:.85,standard:1,fast:1.2};
const modes=new Set(['visible','fade','free']);

export function vrModifiers(tempo,arrows){
  return {
    rate:Object.hasOwn(tempos,tempo)?tempos[tempo]:1,
    arrows:modes.has(arrows)?arrows:'visible'
  };
}

export function previewNotes(notes,{rate,arrows}){
  return notes.map(note=>({...note,t:note.t/rate,anyDirection:arrows==='free'}));
}

export function normalizeNoteSpeed(value){
  const n=Number(value);
  return value==null||value===''||!Number.isFinite(n)?100:Math.max(75,Math.min(175,Math.round(n/5)*5));
}
