import test from "node:test";
import assert from "node:assert/strict";
import {access,readFile,readdir} from "node:fs/promises";
import {DIFFICULTIES,ACTIONS,assertRunChart,buildRunChart,holdObstacle,capRepeatedActions} from "./chart.mjs";
import {loadRunLibrary} from "./catalog.mjs";
import {RunSession} from "./session.mjs";
import {connectorPoint,routePose} from "./yard.mjs";
import {pickRunPacks,THEMES,COMPANIONS} from "./packs.mjs";
import {DEFAULT_BINDINGS,changeBinding,readBindings,keyLabel,mouseInput,bindingCue,CONTROL_PRESETS,presetFor,readAlternates,assignInput,actionForInput} from "./controls.mjs";
import {gamepadProfile,padBindings,padAlternates,assignPad,padCue,pressedPadInputs,applyPadPreset,padPresetFor} from "./gamepad.mjs";

const pulse={
  duration:15,period:.5,phase:0,confidence:.6,
  peaks:Array.from({length:58},(_,i)=>({t:.3+i*.25,s:i%4===0?1.8:1,band:i%5}))
};

test("a deterministic native course uses musical accents, never an old chart lane",()=>{
  for(const key of Object.keys(DIFFICULTIES)){
    const course=buildRunChart(pulse,key);
    assert.deepEqual(course,buildRunChart(pulse,key));
    assert.equal(assertRunChart(course),course);
    const accents=new Set(pulse.peaks.map(p=>Math.round(p.t*1000)/1000));
    for(const cue of course.obstacles){
      assert.ok(accents.has(cue.t));
      assert.ok(Object.hasOwn(ACTIONS,cue.action));
      assert.equal(cue.lane,undefined);
    }
    assert.ok(new Set(course.obstacles.map(cue=>cue.action)).size>=2);
  }
  assert.throws(()=>buildRunChart({duration:12,peaks:[]},"normal"),/rhythmic accents/);
});
test("each active built-in has a full-length, validated course in all four difficulties",async()=>{
  const tracks=await loadRunLibrary(async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,"utf8"))}));
  assert.equal(tracks.length,24);
  const archives=JSON.parse(await readFile(new URL("../assets/tracks-maman-est-en-haut.json",import.meta.url),"utf8"));
  assert.equal(archives.length,6);
  assert.ok(!tracks.some(track=>archives.some(archive=>archive.id===track.id)));
  const stores=await readdir(new URL("./charts/",import.meta.url));
  assert.deepEqual(stores.sort(),[...tracks,...archives].map(t=>t.id+".json").sort());
  for(const archive of archives){
    await access(new URL("../"+archive.audio,import.meta.url));
    const saved=JSON.parse(await readFile(new URL(`./charts/${archive.id}.json`,import.meta.url),"utf8"));
    for(const level of Object.keys(DIFFICULTIES))assert.equal(assertRunChart(saved[level]).difficulty,level);
  }
  for(const row of tracks){
    await access(new URL(row.audio));
    const saved=JSON.parse(await readFile(new URL(`./charts/${row.id}.json`,import.meta.url),"utf8"));
    for(const level of Object.keys(DIFFICULTIES)){
      const c=assertRunChart(saved[level]);
      assert.equal(c.difficulty,level);
      for(let i=5;i<c.obstacles.length;i++)
        assert.ok(c.obstacles.slice(i-5,i).some(note=>note.action!==c.obstacles[i].action),row.id+"/"+level+" has six repeated cues");
      assert.ok(c.duration>120 && c.obstacles.at(-1).t>c.duration*.89,row.id+"/"+level);
      const run=new RunSession(c);
      assert.equal(c.version,4);
      const scoredCrossings=c.obstacles.filter(note=>note.connector);
      assert.equal(scoredCrossings.length,c.route.length-1);
      const stageKinds=new Set(c.route.slice(1).map(point=>point.connector));
      for(const kind of stageKinds)assert.ok(["stairs","ladder","zipline"].includes(kind));
      for(let i=1;i<c.obstacles.length;i++){
        const a=c.obstacles[i-1],b=c.obstacles[i];
        if(b.chain){assert.notEqual(a.action,b.action);assert.notEqual(a.variant,"double-gate");assert.notEqual(a.variant,"tunnel");assert.notEqual(a.variant,"barricade");}
      }
      c.obstacles.forEach(note=>{
        assert.equal(run.input(note.action,note.t),note.hold?"holding":"perfect");
        if(note.hold)assert.equal(run.release(note.action,note.t+note.hold),"perfect");
      });
      assert.deepEqual(run.result(),{score:1000000,accuracy:100,maxCombo:c.obstacles.length,total:c.obstacles.length,perfect:c.obstacles.length,good:0,miss:0});
    }
  }
});
test("one miss does not end the song; later rhythm inputs still count",()=>{
  const chart={version:1,difficulty:"normal",duration:8,obstacles:[{t:1,action:"jump"},{t:2,action:"slide"},{t:3,action:"paw"}]};
  const run=new RunSession(chart);
  assert.equal(run.input("jump",.4),null);
  assert.equal(run.input("slide",1),"miss");
  assert.equal(run.input("slide",2.09),"good");
  assert.equal(run.input("paw",3.016),"perfect");
  run.advance(8);
  assert.deepEqual(run.result(),{score:550000,accuracy:55,maxCombo:2,total:3,perfect:1,good:1,miss:1});
  assert.equal(run.input("paw",8.01),null);
});


test("the first held action needs a press on the beat and a continuous hold",()=>{
  const chart={version:2,difficulty:"normal",duration:8,route:[{t:0,dir:1,level:0}],
    obstacles:[{t:1,action:"jump",variant:"gap",hold:.9},{t:2.4,action:"slide",variant:"tunnel",hold:1},{t:4,action:"paw",variant:"stack",hold:1.2}]};
  const run=new RunSession(chart);
  assert.equal(run.input("jump",1),"holding");
  assert.equal(run.result().perfect,0);
  assert.equal(run.release("jump",1.4),"miss");
  assert.equal(run.input("slide",2.4),"holding");
  assert.equal(run.release("slide",3.38),"perfect");
  assert.equal(run.input("paw",4),"holding");
  run.advance(5.2);
  assert.equal(run.result().perfect,2);
  assert.equal(run.result().miss,1);
});

test("route motion climbs and reverses direction smoothly without changing track time",()=>{
  const route=[{t:0,dir:1,level:0},{t:12,dir:-1,level:1},{t:25,dir:1,level:2}];
  const before=routePose(route,11.99),after=routePose(route,12.01);
  assert.equal(before.dir,1);assert.equal(after.dir,-1);
  assert.ok(Math.abs(before.distance-after.distance)<.02);
  assert.ok(Math.abs(before.floor-after.floor)<=10);
  assert.ok(routePose(route,16).distance<routePose(route,14).distance);
  assert.ok(routePose(route,27).floor<routePose(route,15).floor);
  assert.ok(routePose(route,28).distance>routePose(route,27).distance);
});

test("timing and obstacle mix follow different audio accents, not a fixed sequence",()=>{
  const make=(offset,band)=>({duration:70,period:.5,phase:offset,confidence:.6,
    peaks:Array.from({length:138},(_,i)=>({t:offset+i*.5,s:i%8===0?2:1,band}))});
  const bass=buildRunChart(make(.14,0),"normal");
  const treble=buildRunChart(make(.29,4),"normal");
  assert.notDeepEqual(bass.obstacles.map(n=>n.t),treble.obstacles.map(n=>n.t));
  const fraction=(chart,action)=>chart.obstacles.filter(note=>note.action===action).length/chart.obstacles.length;
  assert.ok(fraction(bass,"jump")>fraction(treble,"jump")+.20);
  assert.ok(fraction(treble,"slide")>fraction(bass,"slide")+.20);
  assert.ok(fraction(treble,"paw")>fraction(bass,"paw")+.10);
  assert.ok(bass.obstacles.every(note=>Math.abs((note.t-.14)*2-Math.round((note.t-.14)*2))<.002));
});

test("an explicit or random world never changes the chosen companion",()=>{
  const fixtures={
    themes:{yard:{},workshop:{},garden:{}},
    companions:{brahtan:{},billie:{}},
    random:()=>.99
  };
  assert.deepEqual(pickRunPacks({theme:"workshop",companion:"brahtan"},fixtures),{theme:"workshop",companion:"brahtan"});
  assert.deepEqual(pickRunPacks({theme:"random",companion:"billie",previousTheme:"garden"},fixtures),{theme:"workshop",companion:"billie"});
  assert.deepEqual(pickRunPacks({companion:"brahtan"}),{theme:"night-yard",companion:"brahtan"});
});


test("stairs, ladder and zipline each follow a distinct physical path between floors",()=>{
  const edge={point:{t:12,dir:-1,level:1,connector:"stairs",span:2},before:{t:0,dir:1,level:0},radius:1,startDistance:11};
  const stairs=connectorPoint(edge,.47),ladder=connectorPoint({...edge,point:{...edge.point,connector:"ladder"}},.47);
  assert.notEqual(stairs.distance,ladder.distance);
  assert.notEqual(stairs.level,ladder.level);
  const zipline={...edge,before:{...edge.before,level:2},point:{...edge.point,connector:"zipline"}};
  assert.ok(connectorPoint(zipline,.8).distance>connectorPoint(zipline,.2).distance);
  assert.ok(connectorPoint(zipline,.8).level<connectorPoint(zipline,.2).level);
  assert.equal(connectorPoint(zipline,1).level,1);
});

test("life recovers on a hit, runs out on repeated misses, then locks judging",()=>{
  const chart={version:3,difficulty:"normal",duration:20,route:[{t:0,dir:1,level:0}],
    obstacles:Array.from({length:18},(_,i)=>({t:i+1,action:"paw"}))};
  const run=new RunSession(chart);
  run.advance(2.4);assert.equal(run.health,80);
  assert.equal(run.input("paw",3),"perfect");assert.equal(run.health,82);
  run.advance(12.3);assert.equal(run.health,0);assert.equal(run.failed,true);
  const settled=run.result();
  assert.equal(run.input("paw",14),null);run.advance(20);assert.deepEqual(run.result(),settled);
});


test("world crossing art and dedicated companion poses ship independently",async()=>{
  for(const world of Object.values(THEMES)){
    assert.equal(Object.keys(world.connectors).length,6);
    assert.equal(Object.keys(world.holds).length,6);
    await Promise.all([...Object.values(world.connectors),...Object.values(world.holds)].map(name=>access(new URL("./art/"+name+".webp",import.meta.url))));
  }
  for(const [id,dog] of Object.entries(COMPANIONS)){
    assert.equal(dog.climb.length,4);assert.equal(dog.hang.length,2);assert.equal(dog.push.length,id==="brahtan"?3:2);
    assert.ok([...dog.climb,...dog.hang,...dog.push].every(name=>!dog.runs.includes(name)));
    await Promise.all([...dog.climb,...dog.hang,...dog.push].map(name=>access(new URL("./art/"+name+".webp",import.meta.url))));
  }
});

test("climbing keeps the scenery and ladder fixed and resumes camera tracking without snaps",()=>{
  for(const entry of [1,-1]){
    const route=entry===1?[{t:0,dir:1,level:0},{t:12,dir:-1,level:1,span:2,connector:"ladder"}]:
      [{t:0,dir:1,level:0},{t:10,dir:-1,level:1,span:2,connector:"stairs"},{t:22,dir:1,level:2,span:2,connector:"ladder"}];
    const t=route.at(-1).t,frames=Array.from({length:21},(_,i)=>routePose(route,t-1+i*.1));
    assert.deepEqual(new Set(frames.map(pose=>pose.cameraOrigin)).size,1);
    assert.deepEqual(new Set(frames.map(pose=>pose.sceneryDistance)).size,1);
    assert.ok(frames[14].floor<frames[6].floor);
    for(const boundary of [t-1,t+1]){
      const before=routePose(route,boundary-.001),after=routePose(route,boundary+.001);
      assert.ok(Math.abs(before.cameraOrigin-after.cameraOrigin)<1);
      assert.ok(Math.abs(before.x-after.x)<1);
    }
    assert.equal(routePose(route,t+3).dir,-entry);
    assert.notEqual(routePose(route,t+2).cameraOrigin,frames.at(-1).cameraOrigin);
  }
});

test("short cues and holds use separate physical obstacles for each action",()=>{
  assert.equal(holdObstacle({action:"jump"}),null);
  assert.deepEqual(["jump","slide","paw"].map(action=>holdObstacle({action,hold:1}).kind),["pit","duct","cart"]);
});

test("percussion follows its real phase without adding holds or fake route changes",()=>{
  const metronome={duration:36,period:.5,phase:.13,confidence:.85,peaks:[]};
  for(let i=1;i<72;i++){
    metronome.peaks.push({t:.13+i*.5,s:3,band:0},{t:.31+i*.5,s:2,band:4});
  }
  const normal=buildRunChart(metronome,"normal");
  assert.ok(normal.obstacles.length>=52);
  assert.ok(normal.obstacles.every(n=>Math.abs((n.t-.13)*2-Math.round((n.t-.13)*2))<.003));
  assert.ok(normal.obstacles.every(n=>!n.hold));
  assert.equal(normal.route.length,1);
});

test("crossing holds share the audible span, award normally, and can be missed",()=>{
  const starts=[12.10,25.10,38.10];
  const a={duration:55,period:.5,phase:.10,confidence:.85,
   peaks:Array.from({length:106},(_,i)=>({t:.6+i*.5,s:4,band:i%4})),
   sustains:[{t:1.60,end:2.33,confidence:.72,prominence:.25},
     ...starts.map(t=>({t,end:t+1.82,confidence:.75,prominence:.40}))]};
  const chart=buildRunChart(a,"normal");
  const crossing=chart.obstacles.filter(n=>n.connector);
  assert.deepEqual(crossing.map(n=>n.connector),["stairs","ladder","zipline"]);
  assert.deepEqual(crossing.map(n=>n.t),starts);
  assert.equal(crossing.length,chart.route.length-1);
  assert.ok(crossing.every(n=>n.hold===1.82));
  const run=new RunSession(chart);
  for(const note of chart.obstacles.slice(0,chart.obstacles.indexOf(crossing[0]))){
    run.input(note.action,note.t);
    if(note.hold)run.release(note.action,note.t+note.hold);
  }
  assert.equal(run.input(crossing[0].action,crossing[0].t),"holding");
  assert.equal(run.release(crossing[0].action,crossing[0].t+.25),"miss");
  assert.equal(run.health,90);
});

test("WuffRun rebinds one key without overwriting another action or Escape",()=>{
  assert.equal(changeBinding(DEFAULT_BINDINGS,"jump","KeyS").conflict,"slide");
  assert.equal(changeBinding(DEFAULT_BINDINGS,"jump","Escape").error,"reserved");
  const next=changeBinding(DEFAULT_BINDINGS,"jump","KeyK").bindings;
  assert.deepEqual(next,{jump:"KeyK",slide:"KeyS",paw:"ArrowRight"});
  assert.deepEqual(readBindings(next),next);
  assert.deepEqual(readBindings({jump:"ArrowDown",slide:"ArrowDown"}),DEFAULT_BINDINGS);
  assert.equal(keyLabel(next.jump),"K");
});

test("mouse buttons use the same persistent binding slot as keys",()=>{
  assert.equal(mouseInput(0),"Mouse0");assert.equal(mouseInput(1),"Mouse1");assert.equal(mouseInput(2),"Mouse2");
  assert.equal(mouseInput(3),"Mouse3");assert.equal(mouseInput(4),"Mouse4");assert.equal(mouseInput(5),null);
  const a=changeBinding(DEFAULT_BINDINGS,"paw",mouseInput(2)).bindings;
  assert.equal(keyLabel(a.paw),"Right Click");
  assert.deepEqual(bindingCue(a.paw),{button:"right",label:"Right"});
  assert.deepEqual(bindingCue("KeyK"),{button:null,label:"K"});
  assert.equal(changeBinding(a,"jump","Mouse2").conflict,"paw");
  assert.deepEqual(readBindings(a),a);
  assert.equal(changeBinding(a,"paw","KeyJ").bindings.paw,"KeyJ");
});

test("the cap leaves five repeated taps alone and changes only the sixth when safe",()=>{
  const base=Array.from({length:5},(_,i)=>({t:i+1,action:"paw",variant:"crate"}));
  assert.deepEqual(capRepeatedActions(structuredClone(base),DIFFICULTIES.normal,{peaks:[]}),base);
  const six=[...base,{t:6,action:"paw",variant:"crate"}];
  const result=capRepeatedActions(structuredClone(six),DIFFICULTIES.normal,{peaks:[]});
  assert.deepEqual(result.slice(0,5),base);
  assert.equal(result[5].t,6);
  assert.notEqual(result[5].action,"paw");
});

test("if an action swap would be unplayable, the limiter can omit one weak tap without shifting timing",()=>{
  const seq=Array.from({length:7},(_,i)=>({t:Math.round((1+i*.27)*1000)/1000,action:"paw",variant:"crate"}));
  const result=capRepeatedActions(structuredClone(seq),DIFFICULTIES.expert,{peaks:seq.map((note,i)=>({...note,s:i===2?.8:2,band:4}))});
  assert.ok(result.length<=seq.length);
  assert.ok(result.every(x=>seq.some(y=>y.t===x.t)));
  for(let i=5;i<result.length;i++)assert.notEqual(new Set(result.slice(i-5,i+1).map(x=>x.action)).size,1);
});

test("keyboard arrow hints use four solid directional shapes, not font glyphs",()=>{
  for(const direction of ["Up","Down","Left","Right"]){
    assert.equal(bindingCue("Arrow"+direction).shape,direction.toLowerCase());
  }
});

test("gamepad hints follow physical positions and keep device profiles separate",()=>{
  const xbox=gamepadProfile({id:"Xbox Wireless",mapping:"standard"});
  const ps=gamepadProfile({id:"Wireless Controller (Vendor: 054c Product: 0ce6)",mapping:"standard"});
  const sw=gamepadProfile({id:"Nintendo Switch Pro Controller",mapping:"standard"});
  const raw=gamepadProfile({id:"USB Gamepad",mapping:""});
  assert.equal(padCue(ps,"b0").shape,"cross");
  assert.equal(padCue(ps,"b3").shape,"triangle");
  assert.equal(padCue(xbox,"b0").label,"A");
  assert.equal(padCue(sw,"b0").label,"B");
  assert.equal(padCue(sw,"b1").label,"A");
  assert.equal(padCue(sw,"b12").shape,"up");
  assert.equal(padCue(raw,"b0").label,"B1");
  assert.equal(padBindings({},raw).jump,null);
  assert.equal(assignPad({},sw,"jump","b1").conflict,"slide");
  const persisted=JSON.parse(JSON.stringify(assignPad({},sw,"jump","b3").saved));
  assert.equal(padBindings(persisted,sw).jump,"b3");
  assert.equal(padBindings(persisted,xbox).jump,"b0");
  assert.equal(padCue(raw,"a1-").label,"A2−");
});

test("gamepad analog input has separate engage and release thresholds",()=>{
  const sample=(value,axis)=>({buttons:[{value,pressed:false}],axes:[axis]});
  const first=pressedPadInputs(sample(.72,-.8));
  assert.deepEqual([...first],["b0","a0-"]);
  assert.deepEqual([...pressedPadInputs(sample(.5,-.51),first)],["b0","a0-"]);
  assert.equal(pressedPadInputs(sample(.4,-.44),first).size,0);
  assert.equal(pressedPadInputs(sample(.5,-.51)).size,0);
});

test("alternate keyboard and mouse controls preserve prior primary bindings",()=>{
  const primary=readBindings({jump:"KeyK",slide:"KeyS",paw:"ArrowRight"});
  const empty=readAlternates(null,primary);
  const moved=assignInput(primary,empty,"jump","alt","Mouse2");
  assert.deepEqual(moved.primary,primary);
  assert.equal(actionForInput(primary,moved.alternate,"KeyK"),"jump");
  assert.equal(actionForInput(primary,moved.alternate,"Mouse2"),"jump");
  assert.equal(assignInput(primary,moved.alternate,"slide","main","Mouse2").conflict,"jump");
  assert.equal(assignInput(primary,moved.alternate,"jump","alt","KeyK").conflict,"jump");
  assert.equal(assignInput(primary,moved.alternate,"jump","alt",null).alternate.jump,null);
  assert.deepEqual(readAlternates({jump:"KeyK",slide:"Mouse2",paw:"Mouse2"},primary),{jump:null,slide:"Mouse2",paw:null});
});

test("controller alternates stay separate from primary bindings and device profiles",()=>{
  const xbox=gamepadProfile({id:"Xbox",mapping:"standard"});
  const ps=gamepadProfile({id:"DualSense",mapping:"standard"});
  const saved=assignPad({},xbox,"jump","b12","alt").saved;
  assert.equal(padBindings(saved,xbox).jump,"b0");
  assert.equal(padAlternates(saved,xbox).jump,"b12");
  assert.equal(padAlternates(saved,ps).jump,null);
  assert.equal(assignPad(saved,xbox,"slide","b12").conflict,"jump");
});

test("keyboard presets use physical positions and show the actual writing key",()=>{
  assert.deepEqual(DEFAULT_BINDINGS,{jump:"KeyW",slide:"KeyS",paw:"ArrowRight"});
  assert.deepEqual(CONTROL_PRESETS["keyboard-mouse"],{jump:"Space",slide:"KeyD",paw:"Mouse0"});
  assert.equal(presetFor(DEFAULT_BINDINGS),"keyboard");
  assert.equal(presetFor({...DEFAULT_BINDINGS,paw:"KeyF"}),"custom");
  assert.equal(keyLabel("KeyW",new Map([["KeyW","z"]])),"Z");
  assert.equal(bindingCue("KeyW",new Map([["KeyW","z"]])).label,"Z");
  assert.equal(keyLabel("KeyW",new Map([["KeyW","w"]])),"W");
  assert.equal(bindingCue("ArrowRight",new Map([["ArrowRight","right"]])).shape,"right");
});

test("controller presets reset only the selected standard profile and keep compatible alternates",()=>{
  const saved={xbox:{jump:"b3",slide:"b1",paw:"b2",alternate:{jump:"b4",slide:"b0"}},"raw:usb pad":{jump:"b8"}};
  const {profile,saved:next}=applyPadPreset(saved,"pad-xbox");
  assert.deepEqual(padBindings(next,profile),{jump:"b0",slide:"b1",paw:"b2"});
  assert.deepEqual(padAlternates(next,profile),{jump:"b4",slide:null,paw:null});
  assert.equal(next["raw:usb pad"],saved["raw:usb pad"]);
  assert.equal(padPresetFor(next,profile),"pad-xbox");
  assert.equal(padPresetFor(saved,profile),"custom");
  assert.equal(padPresetFor(next,gamepadProfile({id:"USB Pad",mapping:""})),"custom");
  assert.equal(applyPadPreset(saved,"__proto__"),null);
  for(const [preset,face] of [["pad-xbox",["A","B","X"]],["pad-playstation",["×","○","□"]],["pad-generic",["B1","B2","B3"]]]){
    const value=applyPadPreset(saved,preset);
    assert.deepEqual(Object.values(padBindings(value.saved,value.profile)).map(code=>padCue(value.profile,code).label),face);
  }
});
