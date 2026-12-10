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

export function sharedKeyboard(saved){
  if(validKeyboard(saved.keys,5))return saved.keys;
  if(validKeyboard(saved['keys:5'],5))return saved['keys:5'];
  const old=saved['keys:4'];
  if(!validKeyboard(old,4))return keyboardDefaults(5);
  const choices=['G','H','J','L',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const orangeCode=choices.map(key=>'Key'+key).find(code=>!old.some(x=>x.code===code));
  const orange={code:orangeCode,label:keyLabel(orangeCode)};
  return [...old.slice(0,4),orange,...old.slice(4)];
}
export function sharedPad(saved,id,equal){
  if(validPad(saved['pad:'+id],5))return saved['pad:'+id];
  const old5=saved['pad:5:'+id],old4=saved['pad:4:'+id];
  const a=validPad(old5,5)?old5.slice():Array(8).fill(null);
  if(!validPad(old4,4))return a;
  const b=[...old4.slice(0,4),null,...old4.slice(4)];
  for(let i=0;i<a.length;i++){
    if(!a[i]&&b[i]&&!a.some(x=>x&&equal(x,b[i])))a[i]=b[i];
  }
  return a;
}
