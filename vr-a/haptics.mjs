export function rumble(source,strength,millis){
  const gamepad=source?.gamepad;
  try{
    const actuator=gamepad?.hapticActuators?.[0]??gamepad?.vibrationActuator;
    if(!actuator)return;
    const pending=actuator.pulse?.(strength,millis)??actuator.playEffect?.('dual-rumble',{
      duration:millis,strongMagnitude:strength,weakMagnitude:strength
    });
    Promise.resolve(pending).catch(()=>{});
  }catch{}
}

export function contactPulse(previous,distance){
  if(!Number.isFinite(distance))return {near:false,pulse:false};
  const near=distance<(previous?.near ? .17 : .11);
  return {near,pulse:near&&!previous?.near};
}
