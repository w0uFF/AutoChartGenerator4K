export const fretNames=['Green fret','Red fret','Yellow fret','Blue fret','Orange fret'];
export const actions=count=>[...fretNames.slice(0,count),'Strum up','Strum down','Pause / Resume'];
const defaults=['KeyA','KeyS','KeyD','KeyF','KeyG'];
export const keyboardDefaults=count=>[...defaults.slice(0,count),'ArrowUp','ArrowDown','Escape'].map(code=>({code,label:keyLabel(code)}));
export function keyLabel(code,key){
  const special={ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',Space:'Space',Escape:'Esc'};
  return special[code]??(key?.length===1?key.toUpperCase():code.replace(/^(Key|Digit)/,''));
}
export function assignBinding(bindings,index,value,equal){
  const next=bindings.slice(), old=next[index];
  const duplicate=next.findIndex((other,i)=>i!==index&&other&&equal(value,other));
  next[index]=value;
  if(duplicate>=0)next[duplicate]=old??null;
  return {next,duplicate};
}
const key='wuffhero-controls-v1';
export function readControls(){
  try{
    const value=JSON.parse(localStorage.getItem(key)??'{}');
    return value&&typeof value==='object'&&!Array.isArray(value)?value:{};
  }catch{return {};}
}
export function writeControls(value){
  try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}
export function validKeyboard(saved,count){
  return Array.isArray(saved)&&saved.length===count+3&&saved.every(x=>typeof x?.code==='string'&&typeof x.label==='string')&&
    new Set(saved.map(x=>x.code)).size===saved.length;
}
export function validPad(saved,count){
  return Array.isArray(saved)&&saved.length===count+3&&saved.every(x=>x===null||
    Number.isInteger(x?.index)&&x.index>=0&&(x.kind==='button'||x.kind==='axis'&&Number.isFinite(x.value)));
}
