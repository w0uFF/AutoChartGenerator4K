export const BOSS_NOTES="purrgath-encore";
export const BOSS_NOTES_NAME="Purrgath’s Encore";
export const BOSS_NOTE_COLORS=Object.freeze(["#ffd078","#83e0d1","#c9acff","#ffa5ba"]);

export function makeBossNotes(template, doc=document){
  const skin={...template,id:BOSS_NOTES,name:BOSS_NOTES_NAME,colors:BOSS_NOTE_COLORS,noteAspect:1.75,noteScale:.77,sprites:{...template.sprites}};
  for(const [role,on] of [["tap",true],["idle",false],["pressed",true]]){
    skin[role]=BOSS_NOTE_COLORS.map((color,i)=>{
      const tile=doc.createElement("canvas");
      tile.width=168;tile.height=96;
      const ctx=tile.getContext("2d");
      ctx.beginPath();
      for(const [x,y] of [[11,33],[28,10],[44,23],[124,23],[140,10],[157,33],[157,68],[135,85],[33,85],[11,68]])ctx.lineTo(x,y);
      ctx.closePath();
      const fill=ctx.createLinearGradient(0,12,0,85);
      fill.addColorStop(0,on?color:"#302839");fill.addColorStop(1,on?"#33203d":"#1c1524");
      ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle="#15111d";ctx.lineWidth=9;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=4;ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(42,43);ctx.lineTo(72,49);ctx.lineTo(62,59);ctx.closePath();
      ctx.moveTo(126,43);ctx.lineTo(96,49);ctx.lineTo(106,59);ctx.closePath();
      ctx.fillStyle=on?"#fff4db":color;ctx.fill();
      ctx.beginPath();ctx.moveTo(77,64);ctx.lineTo(91,64);ctx.lineTo(84,71);ctx.closePath();ctx.fill();
      const key="encore-"+role+"-"+i;
      skin.sprites[key]=tile;
      return key;
    });
  }
  return skin;
}
