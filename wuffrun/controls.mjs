export const DEFAULT_BINDINGS=Object.freeze({jump:"Space",slide:"ArrowDown",paw:"KeyF"});
export const BINDING_NAMES=Object.freeze({jump:"Jump",slide:"Slide",paw:"Paw"});
const LABELS=Object.freeze({
  Space:"Space",ArrowUp:"↑",ArrowDown:"↓",ArrowLeft:"←",ArrowRight:"→",Enter:"Enter",
  ShiftLeft:"L Shift",ShiftRight:"R Shift",Backspace:"Bksp",Comma:",",Period:".",
  Mouse0:"Left Click",Mouse1:"Middle Click",Mouse2:"Right Click",Mouse3:"Mouse 4",Mouse4:"Mouse 5",
  Slash:"/",Semicolon:";",Quote:"'",BracketLeft:"[",BracketRight:"]",Minus:"-",Equal:"=",Backslash:"\\"
});
export function mouseInput(button){
  return Number.isInteger(button)&&button>=0&&button<=4?"Mouse"+button:null;
}
export function bindable(code){
  return typeof code==="string"&&(Object.hasOwn(LABELS,code)||/^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(code));
}
export function keyLabel(code){
  return LABELS[code]??code.replace(/^Key|^Digit/,"").replace(/^Numpad/,"Num ");
}
export function readBindings(saved){
  const values=Object.keys(DEFAULT_BINDINGS).map(action=>saved?.[action]??DEFAULT_BINDINGS[action]);
  if(!values.every(bindable)||new Set(values).size!==values.length)return {...DEFAULT_BINDINGS};
  return Object.fromEntries(Object.keys(DEFAULT_BINDINGS).map((action,i)=>[action,values[i]]));
}
export function changeBinding(bindings,action,code){
  if(!Object.hasOwn(DEFAULT_BINDINGS,action)||!bindable(code))return {error:"reserved"};
  const conflict=Object.keys(bindings).find(key=>key!==action&&bindings[key]===code);
  return conflict?{error:"in-use",conflict}:{bindings:{...bindings,[action]:code}};
}

const MOUSE_CUES=Object.freeze({
  Mouse0:{button:"left",label:"Left"},
  Mouse1:{button:"wheel",label:"Wheel"},
  Mouse2:{button:"right",label:"Right"},
  Mouse3:{button:"back",label:"M4"},
  Mouse4:{button:"forward",label:"M5"}
});
export function bindingCue(code){
  return Object.hasOwn(MOUSE_CUES,code)?MOUSE_CUES[code]:{button:null,label:keyLabel(code)};
}
