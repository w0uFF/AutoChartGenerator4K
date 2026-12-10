import {sameControl} from "./controller.mjs?v=990";

const xbox=["A","B","X","Y","LB","RB","LT","RT","View","Menu","LS","RS","D-pad ↑","D-pad ↓","D-pad ←","D-pad →","Xbox"];
const playstation=["✕ Cross","○ Circle","□ Square","△ Triangle","L1","R1","L2","R2","Share","Options","L3","R3","D-pad ↑","D-pad ↓","D-pad ←","D-pad →","PS"];
const positions=["Bottom face button","Right face button","Left face button","Top face button","Left bumper","Right bumper","Left trigger","Right trigger","Select","Start","Left stick","Right stick","D-pad ↑","D-pad ↓","D-pad ←","D-pad →","Home"];
export const guitarInputs=["Green fret","Red fret","Yellow fret","Blue fret","Orange fret","Strum up","Strum down","Start / Pause"];

export function controllerFamily(pad){
  const id=typeof pad?.id==="string"?pad.id:"";
  if(/guitar|les paul|riffmaster|xplorer|red octane|rock band|crkd.*(?:ck25|gibson)/i.test(id))return "guitar";
  if(/dualsense|dualshock|playstation|sony|\b054c\b/i.test(id))return "playstation";
  if(/xbox|xinput|microsoft|\b045e\b/i.test(id))return "xbox";
  return "controller";
}
export function inputCap(entry,pad,labels=[]){
  if(!entry)return "Not set";
  const physical=Array.isArray(labels)?labels.find(row=>row?.input&&sameControl(row.input,entry)&&guitarInputs.includes(row.label)):null;
  if(physical)return physical.label;
  const family=controllerFamily(pad);
  if(entry.kind==="button"&&pad?.mapping==="standard"&&family!=="guitar"){
    const label=(family==="playstation"?playstation:family==="xbox"?xbox:positions)[entry.index];
    if(label)return label;
  }
  return entry.kind==="button"?"Button "+(entry.index+1):"Axis "+(entry.index+1)+" · "+Number(entry.value.toFixed(2));
}
