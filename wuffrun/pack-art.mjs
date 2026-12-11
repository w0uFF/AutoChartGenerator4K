const worlds={
  billie:"Backstage Bullpen",
  bleiz:"Alpine Observatory",
  bloom:"Luthier’s Hollow",
  siouda:"Twilight Conservatory",
  gamine:"Indie Kite Garden",
  spike:"Foundry Soundcheck",
  torro:"Folkwood Hollow",
  biscuit:"Jukebox Boardwalk"
};

export const EXTRA_THEMES=Object.fromEntries(Object.entries(worlds).map(([id,label])=>{
  const prop=name=>id+"-prop-"+name;
  const tap=name=>id+"-tap-"+name;
  return [id,{label,background:id+"-world",ground:tap("ground"),jump:tap("jump"),slide:tap("slide"),paw:tap("paw"),
    connectors:{stairs:prop("stairs"),ladder:prop("ladder"),mast:prop("mast"),trolley:prop("trolley"),landing:prop("landing"),brace:prop("brace")},
    holds:{spring:prop("spring"),edge:prop("edge"),duct:prop("duct"),mouth:prop("mouth"),cart:prop("cart"),gate:prop("gate")}
  }];
}));
export const EXTRA_COMPANIONS=Object.fromEntries(Object.keys(worlds).map(id=>{
  const frame=name=>id+"-dog-"+name;
  return [id,{label:id[0].toUpperCase()+id.slice(1),runs:[0,1,2,3].map(n=>frame("run-"+n)),
    jump:frame("jump"),slide:frame("slide"),paw:frame("paw"),miss:frame("stumble"),
    climb:["0","1","2","top"].map(n=>frame("climb-"+n)),
    hang:[0,1].map(n=>frame("zip-"+n)),push:[0,1].map(n=>frame("push-"+n))
  }];
}));
