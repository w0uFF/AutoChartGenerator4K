export const chargeNeeded=.5;
export const streakMultiplier=streak=>Math.min(4,1+Math.floor(streak/10));

export function markPowerPhrases(notes,bpm){
  if(notes.length<8)return notes;
  const beat=60/bpm;
  // Phrase windows stay anchored to musical attacks, not a random subset of gems.
  let startTime=notes[0].t+beat*8, phrase=0;
  for(let i=0;i<notes.length-3;i++){
    if(notes[i].t<startTime)continue;
    let end=i;
    while(end+1<notes.length&&notes[end+1].t-notes[i].t<=beat*8&&
      notes[end+1].t-notes[end].t<=beat*2.7)end++;
    if(end-i<3)continue;
    phrase++;
    for(let n=i;n<=end;n++)notes[n]={...notes[n],power:phrase,powerStart:n===i,powerEnd:n===end};
    startTime=notes[end].t+beat*24;
    i=end;
  }
  return notes;
}

export function createGuitarScoring(bpm=120){
  const beat=60/(Number.isFinite(bpm)&&bpm>=30?bpm:120);
  const drainRate=1/(beat*32);
  let charge=0,powerOn=false,score=0,streak=0,clock=null,phrase=null,lastGoodPhrase=null,failed=false,whammyAmount=0;
  const baseMultiplier=()=>streakMultiplier(streak);
  const multiplier=()=>baseMultiplier()*(powerOn?2:1);
  function blurWhammy(){whammyAmount=0;}
  function advance(time,sustain){
    if(!Number.isFinite(time)||clock!==null&&time<clock)return false;
    const since=clock??time;
    clock=time;
    const elapsed=time-since;
    const poweredTime=powerOn?Math.min(elapsed,charge/drainRate):0;
    if(sustain){
      const holdTime=Math.max(0,Math.min(time,sustain.end)-Math.max(since,sustain.t));
      const poweredHold=powerOn?Math.min(holdTime,Math.max(0,since+poweredTime-Math.max(since,sustain.t))):0;
      score+=(holdTime+poweredHold)*25/beat*baseMultiplier();
      if(sustain.power&&(phrase===sustain.power&&!failed||lastGoodPhrase===sustain.power)&&whammyAmount>.04){
        charge=Math.min(1,charge+Math.min(.035,whammyAmount*.08)*holdTime/beat);
      }
    }
    if(powerOn){
      charge=Math.max(0,charge-elapsed*drainRate);
      if(charge<=1e-8){charge=0;powerOn=false;}
    }
    return true;
  }
  function mark(note,success){
    if(!note.power)return;
    if(phrase!==note.power){phrase=note.power;failed=false;}
    if(!success)failed=true;
    if(note.powerEnd){
      if(!failed){charge=Math.min(1,charge+.25);lastGoodPhrase=note.power;}
      phrase=null;
    }
  }
  return {
    advance,blurWhammy,
    hit(note){streak++;score+=50*Math.max(1,note.frets.length)*multiplier();mark(note,true);},
    miss(note){streak=0;mark(note,false);},
    overstrum(noteInWindow){streak=0;if(phrase!==null)failed=true;else if(noteInWindow?.powerStart){phrase=noteInWindow.power;failed=true;}},
    boost(){
      if(powerOn||charge<chargeNeeded)return false;
      powerOn=true;return true;
    },
    whammy(value){whammyAmount=Number.isFinite(value)?Math.max(0,Math.min(value,1)):0;},
    state:()=>({score:Math.floor(score+1e-8),streak,whammyAmount,baseMultiplier:baseMultiplier(),multiplier:multiplier(),charge,boostActive:powerOn,boostReady:!powerOn&&charge>=chargeNeeded})
  };
}
