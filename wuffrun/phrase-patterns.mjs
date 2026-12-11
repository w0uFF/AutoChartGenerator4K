const maxSize={easy:3,normal:4,hard:5,expert:6};
const patterns={
  1:["0","1"],
  2:["00","11","01","10"],
  3:["001","110","011","100","010","101","000","111"],
  4:["0011","1100","0101","1010","0010","1101","0100","1011"],
  5:["00101","11010","01001","10110","00110","11001","01100","10011"],
  6:["001011","110100","010011","101100","001101","110010","010110","101001"]
};
const soundAction=(accent)=>accent?.band<=1?"jump":"slide";
const middle=values=>values.length?[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]:0;
const longRest=(gap,period)=>gap>=Math.max(.83,period*2.15);

export function phrasePatternPreferences(notes,{difficulty,accentAt,beatAt}){
  const max=maxSize[difficulty];
  if(!max)return new Map();
  const result=new Map();
  let block=[],previous=null;
  function flush(reset){
    if(!block.length){if(reset)previous=null;return;}
    const accents=block.map(row=>accentAt(row.t));
    const base=middle(accents.map(accent=>accent?.s).filter(Number.isFinite));
    const special=new Set();
    if(block.length>=3&&base>0){
      const high=accents.map((accent,i)=>({accent,i})).filter(({accent})=>accent?.band>=3&&accent.s>=base*(difficulty==="easy"?1.8:1.45));
      high.sort((a,b)=>b.accent.s-a.accent.s||b.i-a.i);
      if(high.length)special.add(high[0].i);
    }
    const forms=patterns[block.length]??patterns[2];
    let best;
    for(const form of forms){
      if(difficulty==="easy"&&[...form].slice(1).filter((key,i)=>key!==form[i]).length>1)continue;
      const motif=[...form].map((key,i)=>special.has(i)?"paw":key==="0"?"jump":"slide");
      const texture=motif.join("/");
      let merit=0;
      for(let i=0;i<motif.length;i++){
        const accent=accents[i];
        if(!accent)continue;
        if(motif[i]==="paw")merit+=.9;
        else if(motif[i]===soundAction(accent))merit+=accent.s>=base ? .8 : .48;
        else merit-=accent.s>=base ? .44 : .17;
      }
      if(previous?.length===motif.length&&texture===previous.texture)merit-=.18;
      if(previous?.length===motif.length&&form===previous.answer)merit+=.22;
      if(!best||merit>best.merit)best={motif,texture,form,length:motif.length,merit};
    }
    if(best){
      block.forEach((row,i)=>result.set(row.t,{action:best.motif[i],accent:special.has(i)}));
      previous={...best,answer:[...best.form].map(key=>key==="0"?"1":"0").join("")};
    }
    block=[];
    if(reset)previous=null;
  }
  for(const note of notes){
    if(note.hold||note.connector){flush(true);continue;}
    const prev=block.at(-1),beat=beatAt(note.t);
    if(prev&&longRest(note.t-prev.t,beat))flush(true);
    block.push(note);
    if(block.length===max)flush(false);
  }
  flush(true);
  return result;
}
