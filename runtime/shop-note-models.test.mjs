import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {replayStudioModel} from "./note-studio-718.js";
import {
  SHOP_PERSPECTIVE_NOTES,shopPerspectiveNote,shopPerspectiveNoteForFlat
} from "./shop-note-models.mjs";

const twiceArea = points=>points.reduce((sum,[x,y],i)=>{
  const [nx,ny]=points[(i+1)%points.length];
  return sum+x*ny-y*nx;
},0);
const channel = n => n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
const luminance = hex => [1,3,5].map(i=>channel(parseInt(hex.slice(i,i+2),16)/255))
  .reduce((sum,value,i)=>sum+value*[.2126,.7152,.0722][i],0);

test("each paid flat Notes piece has exactly one fixed 3D counterpart",()=>{
  assert.equal(SHOP_PERSPECTIVE_NOTES.filter(row=>row.flatId!=="purrgath-encore").length,13);
  assert.equal(shopPerspectiveNoteForFlat("purrgath-encore").id,"purrgath-encore-3d");
  assert.equal(new Set(SHOP_PERSPECTIVE_NOTES.map(x=>x.flatId)).size,SHOP_PERSPECTIVE_NOTES.length);
  for(const entry of SHOP_PERSPECTIVE_NOTES){
    assert.equal(entry.id,entry.flatId+"-3d");
    assert.equal(shopPerspectiveNote(entry.id),entry);
    assert.equal(shopPerspectiveNoteForFlat(entry.flatId),entry);
    assert.equal(shopPerspectiveNote(entry.flatId),null);
    if(entry.flatId==="purrgath-encore")continue;
    const manifest=JSON.parse(readFileSync(new URL("../assets/skins/"+entry.flatId+"/manifest.json",import.meta.url),"utf8"));
    assert.deepEqual(entry.colors,manifest.colors);
    assert.equal(entry.name,manifest.name);
  }
  assert.equal(shopPerspectiveNote("constructor"),null);
  assert.equal(shopPerspectiveNoteForFlat("__proto__"),null);
});

test("each note is a different bold silhouette with valid Studio triangles",()=>{
  const keys=new Set();
  for(const {model} of SHOP_PERSPECTIVE_NOTES){
    assert.ok(Object.isFrozen(model.outline)&&Object.isFrozen(model.outline[0]));
    assert.ok(Object.isFrozen(model.triangles)&&Object.isFrozen(model.triangles[0]));
    const checked=replayStudioModel(model);
    assert.deepEqual(checked.outline,model.outline);
    assert.deepEqual(checked.triangles,model.triangles);
    const area=twiceArea(model.outline);
    assert.ok(area>1.1, `Filled area too small for ${model.width}×${model.depth}: ${area}`);
    const trianglesArea=model.triangles.reduce((sum,tri)=>sum+twiceArea(tri.map(i=>model.outline[i])),0);
    assert.ok(Math.abs(trianglesArea-area)<1e-8);
    assert.ok(model.width>=78&&model.depth>=65&&model.lift>=35);
    const key=JSON.stringify(model.outline);
    assert.ok(!keys.has(key));
    keys.add(key);
  }
});

test("finishes stay readable across lanes and inlay geometry remains bounded",()=>{
  for(const {model} of SHOP_PERSPECTIVE_NOTES){
    assert.equal(model.finishes.length,4);
    for(const lane of model.finishes){
      const [shell,flank,satin,light,ink]=lane;
      assert.match(lane.join(" "),/^(?:#[0-9a-f]{6} ){4}#[0-9a-f]{6}$/u);
      const levels=lane.map(luminance);
      assert.ok(levels.every((level,i)=>!i||level>levels[i-1]));
      assert.ok((luminance(satin)+.05)/(luminance("#21192b")+.05)>=4.5);
      assert.ok((luminance(ink)+.05)/(luminance(flank)+.05)>=3.5);
    }
    assert.ok(model.inlays.length>=3&&model.inlays.length<=6);
    for(const {color,points} of model.inlays){
      assert.ok(["shell","flank","satin","light","ink"].includes(color));
      assert.ok(Object.isFrozen(points)&&Object.isFrozen(points[0]));
      assert.ok(points.length<=14);
      // The WebGL path fans each inlay; requiring convexity keeps both painters equivalent.
      for(let i=0;i<points.length;i++){
        const [a,b,c]=[0,1,2].map(n=>points[(i+n)%points.length]);
        assert.ok(twiceArea([a,b,c])>0);
      }
    }
  }
});
