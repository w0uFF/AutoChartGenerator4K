export const CONTROL_PRESETS=Object.freeze({
  keyboard:Object.freeze({jump:"KeyW",slide:"KeyS",paw:"ArrowRight"}),
  "keyboard-mouse":Object.freeze({jump:"Space",slide:"KeyD",paw:"Mouse0"})
});
export const DEFAULT_BINDINGS=CONTROL_PRESETS.keyboard;
export function presetFor(bindings){
  return Object.entries(CONTROL_PRESETS).find(([,preset])=>Object.keys(preset).every(action=>bindings[action]===preset[action]))?.[0]??"custom";
}
const writingKey=/^(Key[A-Z]|Digit[0-9]|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash)$/;
export function visibleWritingKey(code,key){
  if(!writingKey.test(code)||typeof key!=="string"||[...key].length!==1||/\s|\p{C}/u.test(key))return null;
  return key.toUpperCase();
}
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
export function keyLabel(code,layout){
  return visibleWritingKey(code,layout?.get(code))??LABELS[code]??code.replace(/^Key|^Digit/,"").replace(/^Numpad/,"Num ");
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
export function bindingCue(code,layout){
  const shape=keyboardShape(code);
  return Object.hasOwn(MOUSE_CUES,code)?MOUSE_CUES[code]:shape?{shape,label:keyLabel(code,layout)}:{button:null,label:keyLabel(code,layout)};
}

export const INPUT_SHAPES=Object.freeze({
  up:"M 12 3 22 13 H 16 V 21 H 8 V 13 H 2 Z",
  down:"M 12 21 2 11 H 8 V 3 H 16 V 11 H 22 Z",
  left:"M 3 12 13 2 V 8 H 21 V 16 H 13 V 22 Z",
  right:"M 21 12 11 22 V 16 H 3 V 8 H 11 V 2 Z",
  cross:"M 5 5 L 19 19 M 19 5 L 5 19",
  circle:"M 12 4 A 8 8 0 1 1 12 20 A 8 8 0 1 1 12 4",
  square:"M 5 5 H 19 V 19 H 5 Z",
  triangle:"M 12 4 21 20 H 3 Z"
});
const ARROW_NAMES={ArrowUp:"up",ArrowDown:"down",ArrowLeft:"left",ArrowRight:"right"};
export function keyboardShape(code){return ARROW_NAMES[code]??null;}
export function shapeIsFilled(shape){return ["up","down","left","right"].includes(shape);}

export function readAlternates(saved,primary,valid=bindable){
  const used=new Set(Object.values(primary));
  return Object.fromEntries(Object.keys(DEFAULT_BINDINGS).map(action=>{
    const code=saved?.[action];
    if(!valid(code)||used.has(code))return [action,null];
    used.add(code);
    return [action,code];
  }));
}

export function assignInput(primary,alternate,action,slot,code,valid=bindable){
  if(!Object.hasOwn(primary,action)||!["main","alt"].includes(slot)||!(slot==="alt"&&code===null)&&!valid(code))return {error:"reserved"};
  const conflict=code!==null&&Object.keys(primary).find(key=>
    ((key!==action||slot!=="main")&&primary[key]===code)||((key!==action||slot!=="alt")&&alternate[key]===code));
  if(conflict)return {error:"in-use",conflict};
  return {primary:slot==="main"?{...primary,[action]:code}:primary,alternate:slot==="alt"?{...alternate,[action]:code}:alternate};
}

export const actionForInput=(primary,alternate,code)=>Object.keys(primary).find(action=>code!=null&&(primary[action]===code||alternate[action]===code));
