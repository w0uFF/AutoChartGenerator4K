import {normalizeContour,replayStudioModel} from "./note-studio-718.js";
import {BOSS_NOTES,BOSS_NOTES_NAME,BOSS_NOTE_COLORS} from "./boss-reward-notes.mjs";

const ellipse = (x,y,w,h,segments=12) => Array.from({length:segments},(_,i) => {
  const angle=(i+.5)*Math.PI*2/segments;
  return [x+Math.cos(angle)*w/2,y+Math.sin(angle)*h/2];
});
const box = (x0,y0,x1,y1) => [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const stripe = (x0,y0,x1,y1,width) => {
  const d=Math.hypot(x1-x0,y1-y0),dx=(y1-y0)*width/(2*d),dy=(x0-x1)*width/(2*d);
  return [[x0+dx,y0+dy],[x1+dx,y1+dy],[x1-dx,y1-dy],[x0-dx,y0-dy]];
};
const mark = (color,points) => ({color,points});

const definitions = [
  {
    flatId:BOSS_NOTES,name:BOSS_NOTES_NAME,motif:"Cat ears & eyes",
    colors:BOSS_NOTE_COLORS,shadow:"#26172c",width:92,depth:78,lift:42,style:"plain",
    outline:[[-.5,-.17],[-.38,-.50],[-.24,-.29],[.24,-.29],[.38,-.50],[.50,-.17],[.50,.24],[.31,.45],[-.31,.45],[-.50,.24]],
    inlays:[mark("light",ellipse(-.18,0,.24,.17,10)),mark("light",ellipse(.18,0,.24,.17,10)),mark("shell",[[0,.105],[.095,.20],[0,.295],[-.095,.20]])]
  },
  {
    flatId:"alley-beats",name:"Alley Beats Rooftop",motif:"Tape cassette",
    colors:["#ffc16f","#79dfd4","#c9a6ff","#f8999a"],shadow:"#171429",
    width:92,depth:68,lift:37,style:"lines",
    outline:[[-.38,-.50],[.38,-.50],[.50,-.34],[.50,.34],[.38,.50],[-.38,.50],[-.50,.34],[-.50,-.34]],
    inlays:[
      mark("flank",box(-.34,-.16,.34,.15)),
      mark("satin",ellipse(-.18,0,.24,.23,10)),
      mark("satin",ellipse(.18,0,.24,.23,10)),
      mark("shell",ellipse(-.18,0,.13,.13,8)),
      mark("shell",ellipse(.18,0,.13,.13,8)),
      mark("light",box(-.24,.24,.24,.30))
    ]
  },
  {
    flatId:"midnight-purr",name:"Midnight Purr Jazz",motif:"Vinyl record",
    colors:["#ffd38e","#9cd8c7","#c5b9ef","#eaa0ad"],shadow:"#21192b",
    width:78,depth:93,lift:49,style:"ring",
    outline:ellipse(0,0,1,1,16),
    inlays:[
      mark("flank",ellipse(0,0,.67,.67,14)),
      mark("satin",ellipse(0,0,.59,.59,14)),
      mark("flank",ellipse(0,0,.43,.43)),
      mark("light",ellipse(0,0,.20,.20,10)),
      mark("shell",ellipse(0,0,.13,.13,8))
    ]
  },
  {
    flatId:"leash-line",name:"Leash Line Garage",motif:"Guitar pick",
    colors:["#ffbd67","#88dbd8","#bfb3ff","#ff997f"],shadow:"#241b17",
    width:84,depth:86,lift:47,style:"plain",
    outline:[[-.48,-.29],[-.40,-.44],[-.20,-.50],[.23,-.50],[.42,-.43],[.50,-.28],
      [.44,-.08],[.29,.17],[.12,.42],[.02,.50],[-.08,.44],[-.26,.21],[-.40,-.04]],
    inlays:[
      mark("flank",[[-.28,-.20],[.29,-.20],[.22,-.09],[-.33,-.09]]),
      mark("light",[[-.20,-.01],[.23,-.01],[.16,.08],[-.15,.08]]),
      mark("shell",[[-.09,.17],[.12,.17],[.02,.30]])
    ]
  },
  {
    flatId:"signal-pack",name:"Signal Pack Electro",motif:"Synth pad",
    colors:["#f0bf7a","#71ead9","#b3bcff","#f993ba"],shadow:"#122331",
    width:95,depth:76,lift:61,style:"lines",
    outline:[[-.50,-.12],[-.38,-.50],[.38,-.50],[.50,-.12],[.50,.12],[.38,.50],[-.38,.50],[-.50,.12]],
    inlays:[
      mark("shell",stripe(-.30,.04,-.15,-.12,.085)),
      mark("shell",stripe(-.15,-.12,0,.03,.085)),
      mark("shell",stripe(0,.03,.15,-.12,.085)),
      mark("shell",stripe(.15,-.12,.30,.04,.085)),
      mark("light",box(-.16,.21,.16,.28))
    ]
  },
  {
    flatId:"mastery-beauceron",name:"Brahtan • Brass Buckle",motif:"Brass buckle",
    colors:["#ffbf6a","#8ed8ca","#c0b0f3","#ff9e94"],shadow:"#181219",
    width:93,depth:69,lift:43,style:"lines",
    outline:[[-0.5,-0.29],[-0.37,-0.46],[0.36,-0.46],[0.5,-0.29],[0.5,0.3],[0.38,0.46],[-0.39,0.46],[-0.5,0.29]],
    inlays:[mark("shell",box(-.30,-.20,.30,.20)),mark("light",box(-.23,-.12,.23,.12)),mark("flank",box(-.15,-.065,.16,.065)),mark("ink",box(.03,-.038,.23,.038))]
  },
  {
    flatId:"mastery-staffie",name:"Billie • Brass & Soul",motif:"Trumpet bell",
    colors:["#ffcf89","#8adccc","#cbb9f7","#ff9ca7"],shadow:"#20141a",
    width:86,depth:88,lift:49,style:"ring",
    outline:[[-0.5,-0.08],[-0.39,-0.33],[-0.25,-0.4],[-0.19,-0.5],[0.19,-0.5],[0.25,-0.4],[0.39,-0.33],[0.5,-0.08],[0.45,0.2],[0.29,0.34],[0.24,0.42],[0.12,0.5],[-0.12,0.5],[-0.24,0.42],[-0.29,0.34],[-0.45,0.2]],
    inlays:[mark("flank",ellipse(0,0,.62,.56)),mark("light",ellipse(0,0,.50,.44)),mark("shell",ellipse(0,0,.33,.31)),mark("ink",ellipse(.025,-.02,.16,.15,8))]
  },
  {
    flatId:"mastery-corgi",name:"Torro • Folkwood",motif:"Folkwood leaf",
    colors:["#ffd176","#94e0b0","#cac1ff","#ffa190"],shadow:"#101c19",
    width:88,depth:86,lift:45,style:"plain",
    outline:[[-0.5,0.08],[-0.41,-0.15],[-0.23,-0.33],[0.04,-0.43],[0.5,-0.49],[0.46,-0.08],[0.33,0.24],[0.14,0.42],[-0.08,0.48],[-0.27,0.39],[-0.43,0.25]],
    inlays:[mark("flank",stripe(-.27,.23,.27,-.28,.075)),mark("light",stripe(-.14,.11,-.16,-.15,.050)),mark("light",stripe(-.02,.00,.21,.03,.052)),mark("light",stripe(.12,-.14,.12,-.30,.060))]
  },
  {
    flatId:"mastery-collie",name:"Bloom • Alpine Bell",motif:"Alpine bell",
    colors:["#ffda87","#98e4cf","#bcb7fa","#ffa6b7"],shadow:"#101c25",
    width:86,depth:84,lift:48,style:"plain",
    outline:[[-0.19,-0.49],[0.19,-0.49],[0.32,-0.34],[0.36,-0.13],[0.38,0.13],[0.5,0.29],[0.49,0.41],[0.31,0.43],[0.17,0.49],[-0.17,0.49],[-0.31,0.43],[-0.49,0.41],[-0.5,0.29],[-0.38,0.13],[-0.36,-0.13],[-0.32,-0.34]],
    inlays:[mark("flank",box(-.25,.04,.25,.13)),mark("shell",box(-.29,.12,.29,.20)),mark("light",ellipse(0,.26,.15,.13,8)),mark("ink",ellipse(0,-.17,.17,.12,8))]
  },
  {
    flatId:"mastery-husky",name:"Gamine • Indie Kite",motif:"Indie kite",
    colors:["#ffc785","#8fdbe5","#c6adff","#ff9eab"],shadow:"#161324",
    width:86,depth:87,lift:39,style:"plain",
    outline:[[0,-0.52],[0.5,-0.07],[0.35,0.15],[0.07,0.51],[-0.07,0.51],[-0.35,0.15],[-0.5,-0.07]],
    inlays:[mark("light",[[0,-.34],[.24,-.07],[0,.04]]),mark("shell",[[0,-.34],[0,.04],[-.24,-.07]]),mark("flank",[[-.24,-.07],[0,.04],[0,.32]]),mark("ink",[[.24,-.07],[0,.32],[0,.04]])]
  },
  {
    flatId:"mastery-beagle",name:"Biscuit • Snack-Bar Special",motif:"Snack biscuit",
    colors:["#ffca73","#89dbcc","#c5b7f4","#ff9e8e"],shadow:"#241719",
    width:94,depth:72,lift:45,style:"lines",
    outline:[[-0.5,-0.23],[-0.41,-0.42],[-0.24,-0.49],[-0.1,-0.4],[0.1,-0.4],[0.24,-0.49],[0.41,-0.42],[0.5,-0.23],[0.41,0],[0.5,0.23],[0.41,0.42],[0.24,0.49],[0.1,0.4],[-0.1,0.4],[-0.24,0.49],[-0.41,0.42],[-0.5,0.23],[-0.41,0]],
    inlays:[mark("flank",ellipse(-.23,0,.12,.12,8)),mark("flank",ellipse(0,0,.12,.12,8)),mark("flank",ellipse(.23,0,.12,.12,8)),mark("light",box(-.12,.135,.12,.19))]
  },
  {
    flatId:"mastery-swiss",name:"Bleiz • Glacier Orchestra",motif:"Glacier crystal",
    colors:["#ffe1a0","#93e5e2","#c6c3ff","#f4accc"],shadow:"#111a29",
    width:90,depth:93,lift:51,style:"ring",
    outline:[[0,-0.51],[0.23,-0.39],[0.25,-0.22],[0.45,-0.18],[0.5,0],[0.45,0.18],[0.25,0.22],[0.23,0.39],[0,0.51],[-0.23,0.39],[-0.25,0.22],[-0.45,0.18],[-0.5,0],[-0.45,-0.18],[-0.25,-0.22],[-0.23,-0.39]],
    inlays:[mark("flank",stripe(0,-.29,0,.29,.10)),mark("shell",stripe(-.26,-.04,.26,.04,.08)),mark("light",stripe(-.18,.16,.18,-.16,.065)),mark("ink",ellipse(0,0,.13,.13,8))]
  },
  {
    flatId:"mastery-aussie",name:"Siouda • Waveside Synth",motif:"Breaking wave",
    colors:["#ffcb8b","#75e4d7","#bcafff","#ffa1b8"],shadow:"#0f1d2b",
    width:88,depth:82,lift:46,style:"plain",
    outline:[[-0.5,0.38],[-0.47,-0.1],[-0.28,-0.38],[-0.04,-0.49],[0.2,-0.44],[0.39,-0.32],[0.5,-0.09],[0.3,-0.1],[0.15,0.03],[0.22,0.19],[0.48,0.29],[0.41,0.48],[-0.36,0.48]],
    inlays:[mark("flank",stripe(-.34,.12,-.25,-.16,.080)),mark("flank",stripe(-.25,-.16,-.04,-.30,.080)),mark("light",stripe(-.04,-.30,.21,-.26,.072)),mark("satin",box(-.27,.15,.05,.22))]
  },
  {
    flatId:"mastery-malinois",name:"Spike • Industrial Pulse",motif:"Industrial bolt",
    colors:["#ffd076","#8ae1d6","#c3b4ff","#ff9d87"],shadow:"#15191d",
    width:92,depth:93,lift:43,style:"lines",
    outline:[[-0.36,-0.49],[0.43,-0.49],[0.5,-0.36],[0.21,-0.05],[0.48,-0.05],[0.4,0.09],[-0.2,0.5],[-0.36,0.5],[-0.16,0.11],[-0.49,0.11],[-0.49,-0.05]],
    inlays:[mark("shell",stripe(-.15,-.20,.29,-.20,.09)),mark("light",stripe(.20,-.17,-.13,.18,.075)),mark("ink",stripe(.09,.02,-.14,.28,.064))]
  }
];

const freezePoints = points => Object.freeze(points.map(row=>Object.freeze(row)));
const tone = (from,to,amount) => "#" + [1,3,5].map(i=>{
  const a=parseInt(from.slice(i,i+2),16),b=parseInt(to.slice(i,i+2),16);
  return Math.round(a+(b-a)*amount).toString(16).padStart(2,"0");
}).join("");
const warmWhite="#fff8ec";
const laneFinishes = (color,shadow) => Object.freeze([
  tone(color,shadow,.80),tone(color,shadow,.62),tone(color,shadow,.10),
  tone(color,warmWhite,.48),tone(color,warmWhite,.88)
]);
const inside = ([x,y],model) => model.triangles.some(triangle=>{
  const corners=triangle.map(i=>model.outline[i]);
  return corners.every(([ax,ay],i)=>{
    const [bx,by]=corners[(i+1)%3];
    return (bx-ax)*(y/.89-ay)-(by-ay)*(x/.89-ax)>=-1e-8;
  });
});

export const SHOP_PERSPECTIVE_NOTES = Object.freeze(definitions.map(definition=>{
  const {flatId,name,motif,colors,shadow}=definition;
  const parsed=replayStudioModel(definition);
  if(!parsed)throw Error(`Invalid shop note model: ${flatId}`);
  const finishes=Object.freeze(colors.map(color=>laneFinishes(color,shadow)));
  const inlays=Object.freeze(definition.inlays.map(({color,points})=>{
    let normalized;
    try{ normalized=normalizeContour(points).outline; }
    catch(error){ throw Error(`Invalid inlay for ${flatId}: ${error.message}`); }
    if(!normalized.every(point=>inside(point,parsed)))throw Error(`Inlay outside note surface: ${flatId}`);
    return Object.freeze({color,points:freezePoints(normalized)});
  }));
  const model=Object.freeze({...parsed,outline:freezePoints(parsed.outline),triangles:freezePoints(parsed.triangles),finishes,inlays});
  return Object.freeze({id:flatId+"-3d",flatId,name,motif,colors:Object.freeze(colors),model});
}));

const byId=new Map(SHOP_PERSPECTIVE_NOTES.map(row=>[row.id,row]));
const byFlatId=new Map(SHOP_PERSPECTIVE_NOTES.map(row=>[row.flatId,row]));

export const shopPerspectiveNote = id => byId.get(id) ?? null;
export const shopPerspectiveNoteForFlat = flatId => byFlatId.get(flatId) ?? null;
