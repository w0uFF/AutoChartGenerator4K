const limit=(n,min,max)=>Math.min(max,Math.max(min,n));
const turn=v=>[0,90,180,270].includes(v)?v:0;
const decimal=n=>Math.round(n*10)/10;
export function normalizeDogDock(value){
  if(!value||typeof value!=="object"||!Number.isFinite(value.x)||!Number.isFinite(value.y))return null;
  return {x:decimal(limit(value.x,0,100)),y:decimal(limit(value.y,0,100)),
    size:Number.isFinite(value.size)?decimal(limit(value.size,50,175)):100,turn:turn(value.turn)};
}
export function placeDogDock(tiles,width,height,value,gutter=6){
  const cfg=normalizeDogDock(value);
  if(!cfg||!tiles.length)return null;
  const radians=cfg.turn*Math.PI/180, cos=Math.round(Math.cos(radians)), sin=Math.round(Math.sin(radians));
  const rotate=(x,y)=>[cos*x-sin*y,sin*x+cos*y];
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const tile of tiles)for(const x of [tile.x,tile.x+tile.width])for(const y of [tile.y,tile.y+tile.height+(tile.plateHeight??0)]){
    const [rx,ry]=rotate(x,y);
    left=Math.min(left,rx);top=Math.min(top,ry);right=Math.max(right,rx);bottom=Math.max(bottom,ry);
  }
  const spanX=Math.max(1,right-left),spanY=Math.max(1,bottom-top);
  const factor=Math.min(cfg.size/100,Math.max(1,width-2*gutter)/spanX,Math.max(1,height-2*gutter)/spanY);
  const travelX=Math.max(0,width-2*gutter-spanX*factor),travelY=Math.max(0,height-2*gutter-spanY*factor);
  const x=gutter+cfg.x*travelX/100, y=gutter+cfg.y*travelY/100;
  const positioned=tiles.map(tile=>{
    const [cx,cy]=rotate(tile.x+tile.width/2,tile.y+tile.height/2);
    return {...tile,x:x+(cx-left-tile.width/2)*factor,y:y+(cy-top-tile.height/2)*factor,
      width:tile.width*factor,height:tile.height*factor,plateHeight:(tile.plateHeight??0)*factor,turn:cfg.turn};
  });
  return {x,y,width:spanX*factor,height:spanY*factor,travelX,travelY,tiles:positioned};
}
