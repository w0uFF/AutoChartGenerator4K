export const fretNames=['Green fret','Red fret','Yellow fret','Blue fret','Orange fret'];
export const actions=count=>[...fretNames.slice(0,count),'Strum up','Strum down','Pause / Resume','Boost / Tilt','Whammy bar'];
const defaults=['KeyA','KeyS','KeyD','KeyF','KeyG'];
export const keyboardDefaults=count=>[...defaults.slice(0,count),'ArrowUp','ArrowDown','Escape','Space','KeyW'].map(code=>({code,label:keyLabel(code)}));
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
  return Array.isArray(saved)&&[count+3,count+5].includes(saved.length)&&saved.every(x=>typeof x?.code==='string'&&typeof x.label==='string')&&
    new Set(saved.map(x=>x.code)).size===saved.length;
}
export function validPad(saved,count){
  return Array.isArray(saved)&&[count+3,count+5].includes(saved.length)&&saved.every(x=>x===null||
    Number.isInteger(x?.index)&&x.index>=0&&(x.kind==='button'||x.kind==='axis'&&Number.isFinite(x.value)));
}

const keyEntry=code=>({code,label:keyLabel(code)});
function addExtras(list){
  if(list.length===10)return list;
  const result=list.slice(), fallbacks=[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(key=>'Key'+key);
  for(const preferred of ['Space','KeyW']){
    const code=[preferred,...fallbacks].find(c=>!result.some(other=>other.code===c));
    result.push(keyEntry(code));
  }
  return result;
}
export function sharedKeyboard(saved){
  if(validKeyboard(saved.keys,5))return addExtras(saved.keys);
  if(validKeyboard(saved['keys:5'],5))return addExtras(saved['keys:5']);
  const old=saved['keys:4'];
  if(!validKeyboard(old,4))return keyboardDefaults(5);
  const choices=['G','H','J','L',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const orangeCode=choices.map(key=>'Key'+key).find(code=>!old.some(x=>x.code===code));
  return addExtras([...old.slice(0,4),keyEntry(orangeCode),...old.slice(4)]);
}
export function sharedPad(saved,id,equal){
  if(validPad(saved['pad:'+id],5))return [...saved['pad:'+id],null,null].slice(0,10);
  const old5=saved['pad:5:'+id],old4=saved['pad:4:'+id];
  const a=validPad(old5,5)?[...old5,null,null].slice(0,10):Array(10).fill(null);
  if(!validPad(old4,4))return a;
  const b=[...old4.slice(0,4),null,...old4.slice(4)];
  for(let i=0;i<a.length;i++){
    if(!a[i]&&b[i]&&!a.some(x=>x&&equal(x,b[i])))a[i]=b[i];
  }
  return a;
}
