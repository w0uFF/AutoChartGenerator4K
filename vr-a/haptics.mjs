export async function rumble(source,strength,millis){
  const gamepad=source?.gamepad;
  if(!gamepad)return 'unavailable';
  const actuators=[...new Set([...(gamepad.hapticActuators??[]),gamepad.vibrationActuator].filter(Boolean))];
  for(const actuator of actuators){
    if(typeof actuator.pulse==='function'){
      try{if(await actuator.pulse(strength,millis)!==false)return 'sent';}catch{}
    }
    if(typeof actuator.playEffect==='function'){
      try{
        const result=await actuator.playEffect('dual-rumble',{
          duration:millis,startDelay:0,strongMagnitude:strength,weakMagnitude:strength
        });
        if(result===undefined||result===true||result==='complete')return 'sent';
      }catch{}
    }
  }
  return actuators.length?'rejected':'unavailable';
}

export function contactPulse(previous,distance){
  if(!Number.isFinite(distance))return {near:false,pulse:false};
  const near=distance<(previous?.near ? .17 : .11);
  return {near,pulse:near&&!previous?.near};
}
