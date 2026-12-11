import {assignInput,readAlternates} from "./controls.mjs?v=layout-presets";

const ACTIONS=["jump","slide","paw"];
const DEFAULTS=Object.freeze({jump:"b0",slide:"b1",paw:"b2"});
const EMPTY=Object.freeze({jump:null,slide:null,paw:null});

export function gamepadProfile(pad){
  const id=String(pad.id??"").toLowerCase();
  const family=/dualshock|dualsense|playstation|054c/.test(id)?"playstation":
    /nintendo|057e|joy-con|switch pro|pro controller/.test(id)?"switch":
    /xbox|xinput|x-box|045e/.test(id)?"xbox":"generic";
  const standard=pad.mapping==="standard";
  return {family,standard,key:standard?family:"raw:"+id.slice(0,200)};
}

const PRESET_FAMILIES=Object.freeze({
  "pad-playstation":"playstation","pad-xbox":"xbox","pad-generic":"generic"
});

export function gamepadPresetProfile(preset){
  if(!Object.hasOwn(PRESET_FAMILIES,preset))return null;
  const family=PRESET_FAMILIES[preset];
  return {family,standard:true,key:family};
}

export function padPresetFor(saved,profile){
  if(!profile?.standard)return "custom";
  const name=Object.keys(PRESET_FAMILIES).find(preset=>PRESET_FAMILIES[preset]===profile.key);
  const primary=padBindings(saved,profile);
  return name&&ACTIONS.every(action=>primary[action]===DEFAULTS[action])?name:"custom";
}

export function applyPadPreset(saved,preset){
  const profile=gamepadPresetProfile(preset);
  return profile&&{
    profile,
    saved:{...saved,[profile.key]:{...DEFAULTS,alternate:padAlternates(saved,profile,DEFAULTS)}}
  };
}

const validCode=code=>typeof code==="string"&&/^(b\d{1,2}|a\d{1,2}[+-])$/.test(code);

export function padBindings(saved,profile){
  const defaults=profile.standard?DEFAULTS:EMPTY;
  const settings=Object.hasOwn(saved,profile.key)?saved[profile.key]:null;
  const values=ACTIONS.map(action=>settings?.[action]??defaults[action]);
  const mapped=values.filter(value=>value!==null);
  if(!mapped.every(validCode)||new Set(mapped).size!==mapped.length)return {...defaults};
  return Object.fromEntries(ACTIONS.map((action,i)=>[action,values[i]]));
}

export function padAlternates(saved,profile,primary=padBindings(saved,profile)){
  const settings=Object.hasOwn(saved,profile.key)?saved[profile.key]:null;
  return readAlternates(settings?.alternate,primary,validCode);
}

export function assignPad(saved,profile,action,code,slot="main"){
  const primary=padBindings(saved,profile);
  const result=assignInput(primary,padAlternates(saved,profile,primary),action,slot,code,validCode);
  if(result.conflict)return {conflict:result.conflict};
  if(result.error)return {error:true};
  return {saved:{...saved,[profile.key]:{...result.primary,alternate:result.alternate}}};
}

const ARROWS=["up","down","left","right"];
const FACE={
  playstation:[["×","Cross","cross","#a5c7ff"],["○","Circle","circle","#ffa9b1"],["□","Square","square","#f0b5db"],["△","Triangle","triangle","#95dfcf"]],
  xbox:[["A","A",null,"#a8e895"],["B","B",null,"#ffada4"],["X","X",null,"#a7caff"],["Y","Y",null,"#ffda88"]],
  switch:[["B","B"],["A","A"],["Y","Y"],["X","X"]],
  generic:[["B1","Bottom face button"],["B2","Right face button"],["B3","Left face button"],["B4","Top face button"]]
};
const BACKS={
  playstation:["L1","R1","L2","R2","Share","Options","L3","R3"],
  xbox:["LB","RB","LT","RT","View","Menu","LS","RS"],
  switch:["L","R","ZL","ZR","−","+","LS","RS"],
  generic:["L1","R1","L2","R2","Select","Start","LS","RS"]
};

export function padCue(profile,code){
  if(!code)return {pad:true,label:"—",name:"Unassigned"};
  if(code[0]==="a"){
    const axis=Number(code.slice(1,-1)),negative=code.endsWith("-");
    const direction=axis%2?(negative?"up":"down"):(negative?"left":"right");
    if(profile.standard&&axis<4)return {pad:true,shape:direction,label:axis<2?"LS":"RS",name:(axis<2?"Left":"Right")+" stick "+direction};
    const label="A"+(axis+1)+(negative?"−":"+");
    return {pad:true,label,name:"Axis "+(axis+1)+(negative?" negative":" positive")};
  }
  const i=Number(code.slice(1));
  if(profile.standard&&i<4){
    const [label,name,shape,ink]=FACE[profile.family][i];
    return {pad:true,label,name,shape,ink};
  }
  if(profile.standard&&i>=12&&i<=15){
    const shape=ARROWS[i-12];
    return {pad:true,shape,name:"D-pad "+shape};
  }
  const label=profile.standard?BACKS[profile.family][i-4]:null;
  return {pad:true,label:label??("B"+(i+1)),name:label??("Button "+(i+1))};
}

export function pressedPadInputs(pad,previous=new Set()){
  const down=new Set();
  for(let i=0;i<Math.min(pad.buttons.length,100);i++){
    const button=pad.buttons[i],code="b"+i;
    if(button.pressed||button.value>=(previous.has(code) ? .42 : .6))down.add(code);
  }
  for(let i=0;i<Math.min(pad.axes.length,100);i++){
    const value=pad.axes[i],code="a"+i+(value<0?"-":"+");
    if(Math.abs(value)>=(previous.has(code) ? .47 : .72))down.add(code);
  }
  return down;
}
