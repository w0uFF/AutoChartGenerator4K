function artTexture(T,width,height,draw){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 draw(canvas.getContext('2d'));return new T.CanvasTexture(canvas);
}
function pawPrint(ctx,x,y,r){
 ctx.beginPath();ctx.ellipse(x,y+r*.25,r*.56,r*.38,0,0,Math.PI*2);ctx.fill();
 for(const [dx,dy] of [[-.64,-.33],[-.23,-.64],[.23,-.64],[.64,-.33]]){
  ctx.beginPath();ctx.ellipse(x+dx*r,y+dy*r,r*.18,r*.26,dx*.55,0,Math.PI*2);ctx.fill();
 }
}
function seeded(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function parkDetails(T,stage){
 const print=artTexture(T,96,96,ctx=>{ctx.fillStyle='#141b1a';pawPrint(ctx,48,50,37);});
 const dirtMaterial=new T.MeshBasicMaterial({color:0xb6a08b,transparent:true,depthWrite:false,alphaTest:.02});
 const dirt=new T.Mesh(new T.PlaneGeometry(3.43,13.7),dirtMaterial);dirt.rotation.x=-Math.PI/2;dirt.position.set(0,-.965,-4.75);stage.add(dirt);
 const soil=new Image();
 soil.addEventListener('load',()=>{
  const blended=artTexture(T,512,1024,ctx=>{
   for(let i=0;i<5;i++)ctx.drawImage(soil,0,i*205,512,206);
   ctx.globalCompositeOperation='destination-in';
   const fade=ctx.createLinearGradient(0,0,512,0);
   fade.addColorStop(0,'rgba(255,255,255,0)');fade.addColorStop(.21,'white');
   fade.addColorStop(.79,'white');fade.addColorStop(1,'rgba(255,255,255,0)');
   ctx.fillStyle=fade;ctx.fillRect(0,0,512,1024);
  });
  blended.encoding=T.sRGBEncoding;dirtMaterial.map=blended;dirtMaterial.needsUpdate=true;
 });
 soil.addEventListener('error',()=>{dirt.visible=false;});
 soil.src=new URL('./art/park-soil.webp',import.meta.url).href;
 dirt.visible=false;soil.addEventListener('load',()=>{dirt.visible=true;});
 const printMat=new T.MeshBasicMaterial({map:print,transparent:true,opacity:.30,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
 const stamp=new T.PlaneGeometry(.17,.17);
 for(let i=0;i<16;i++){
  const mark=new T.Mesh(stamp,printMat);mark.rotation.set(-Math.PI/2,0,(i%2?-.22:.18));
  mark.position.set((i%2?-.11:.14),-.962,.25-i*.56);stage.add(mark);
 }

}
function forepawGeometry(T){
 const ribs=[
  [-.322,0,.001,-.017],[-.293,.062,.047,-.019],[-.245,.071,.061,-.018],
  [-.194,.067,.058,-.014],[-.145,.058,.050,-.009],[-.097,.051,.041,-.005],
  [-.054,.054,.042,-.002],[-.016,.065,.044,.002],[.019,.077,.047,.005],
  [.052,.075,.042,.006],[.075,.064,.034,.007],[.093,.040,.026,.008],[.105,0,.002,.009]
 ];
 const xyz=[],uv=[],faces=[],furWeights=[],shade=[];
 const sides=38;
 for(const [ring,[y,width,height,zOffset]] of ribs.entries()){
  for(let k=0;k<=sides;k++){
   const angle=k*2*Math.PI/sides;
   const wave=.0007*Math.sin(k*1.14+ring*.8);
   xyz.push(Math.sin(angle)*(width+wave),y,Math.cos(angle)*(height+wave)+zOffset);
   uv.push(k/sides,(y+.322)/.427);
   const transition=-.033+.024*Math.sin(angle*2+1.6)+.012*Math.sin(angle*5.0);
   const w=Math.min(1,Math.max(0,(y-transition)/.045));
   furWeights.push(w*w*(3-2*w));
   shade.push(.81+.18*Math.cos(angle*.999)**2+.035*Math.sin(k*2.9+ring*3.2));
   if(k<sides&&ring<ribs.length-1){
    const a=ring*(sides+1)+k,b=a+1,c=a+sides+1,d=c+1;
    faces.push(a,b,c,b,d,c);
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(xyz.length),3));
 geo.setIndex(faces);geo.computeVertexNormals();
 return {geo,furWeights,shade};
}
function inkOutline(T,mesh,amount,ink){
 const geometry=mesh.geometry.clone();
 const vertices=geometry.attributes.position,normals=geometry.attributes.normal;
 for(let i=0;i<vertices.count;i++){
  vertices.setXYZ(i,vertices.getX(i)+normals.getX(i)*amount,
    vertices.getY(i)+normals.getY(i)*amount,vertices.getZ(i)+normals.getZ(i)*amount);
 }
 const rim=new T.Mesh(geometry,ink);mesh.add(rim);
}
export function pawModel(T,color){
 const tones=new T.DataTexture(new Uint8Array([114,114,114,255,196,196,196,255,255,255,255,255]),3,1,T.RGBAFormat);
 tones.minFilter=tones.magFilter=T.NearestFilter;tones.generateMipmaps=false;tones.needsUpdate=true;
 const coat=new T.MeshToonMaterial({vertexColors:true,gradientMap:tones});
 const toeMaterial=new T.MeshToonMaterial({gradientMap:tones});
 const claw=new T.MeshToonMaterial({color:0x28232a,gradientMap:tones});
 const pad=new T.MeshToonMaterial({color:0x42353a,gradientMap:tones});
 const ink=new T.MeshBasicMaterial({color:0x19191d,side:T.BackSide});
 const limb=new T.Group(),sphere=new T.SphereGeometry(1,18,12);
 const {geo,furWeights,shade}=forepawGeometry(T);
 const body=new T.Mesh(geo,coat);inkOutline(T,body,.0030,ink);limb.add(body);
 function oval(mat,x,y,z,w,h,d){
  const mesh=new T.Mesh(sphere,mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);limb.add(mesh);return mesh;
 }
 oval(pad,0,.033,-.038,.052,.045,.010);
 for(let i=0;i<4;i++){
  const x=(i-1.5)*.035,y=.086-(i===0||i===3?.020:0);
  const toe=oval(toeMaterial,x,y,.020,.023,.032,.024);
  inkOutline(T,toe,.105,ink);
  const nail=oval(claw,x,y+.026,.021,.0085,.016,.009);nail.rotation.x=.43;
  oval(pad,x,y,-.014,.015,.022,.008);
 }
 const wristband=new T.Group();
 wristband.position.set(0,-.133,-.008);
 const hue=new T.Color(color);
 const band=new T.Mesh(new T.CylinderGeometry(.062,.066,.059,28,1,true),
  new T.MeshStandardMaterial({color:hue.clone().multiplyScalar(.50),emissive:hue,emissiveIntensity:.24,metalness:.27,roughness:.48,side:T.DoubleSide}));
 band.scale.z=.85;wristband.add(band);
 const edgeMaterial=new T.MeshBasicMaterial({color:hue.clone().lerp(new T.Color(0xffffff),.31)});
 for(const [y,radius] of [[-.028,.065],[.028,.062]]){
  const edge=new T.Mesh(new T.TorusGeometry(radius,.0024,6,28),edgeMaterial);
  edge.rotation.x=-Math.PI/2;edge.scale.y=.85;edge.position.y=y;wristband.add(edge);
 }
 const print=artTexture(T,96,96,ctx=>{ctx.fillStyle='#fff4dc';pawPrint(ctx,48,50,31);});
 const emblem=new T.Mesh(new T.PlaneGeometry(.044,.044),new T.MeshBasicMaterial({map:print,transparent:true,alphaTest:.20,depthWrite:false}));
 emblem.position.z=.057;wristband.add(emblem);
 limb.add(wristband);
 function setColors(coatColor,toeColor,{exposure=1,toeTint=.23,toeExposure=1}={}){
  const dark=new T.Color(coatColor).multiplyScalar(.78*exposure);
  const tan=new T.Color(toeColor).lerp(new T.Color(0xe4a45a),toeTint).multiplyScalar(exposure);
  const buffer=geo.attributes.color,c=new T.Color();
  for(let i=0;i<buffer.count;i++){
   const amount=furWeights[i]>.73?1:furWeights[i]>.33 ? .45 : 0;
   c.copy(dark).lerp(tan,amount).multiplyScalar(shade[i]);
   buffer.setXYZ(i,c.r,c.g,c.b);
  }
  buffer.needsUpdate=true;
  toeMaterial.color.copy(tan).multiplyScalar(toeExposure);
 }
 setColors(0x302725,0xb67844);
 return {limb,setColors};
}
export function kibbleModel(T,colors){
 const shape=new T.Shape();
 shape.moveTo(-.128,-.030);
 shape.bezierCurveTo(-.156,.027,-.116,.092,-.041,.118);
 shape.bezierCurveTo(.032,.145,.093,.092,.121,.043);
 shape.bezierCurveTo(.151,-.016,.134,-.079,.070,-.104);
 shape.bezierCurveTo(.016,-.126,-.094,-.119,-.128,-.030);
 shape.closePath();
 const biscuitSquare=new T.Shape();
 biscuitSquare.moveTo(-.061,.119);
 biscuitSquare.bezierCurveTo(-.015,.113,.043,.126,.073,.116);
 biscuitSquare.bezierCurveTo(.118,.107,.128,.081,.127,.039);
 biscuitSquare.bezierCurveTo(.127,-.009,.143,-.059,.110,-.089);
 biscuitSquare.bezierCurveTo(.083,-.123,.042,-.106,.010,-.113);
 biscuitSquare.bezierCurveTo(-.038,-.121,-.102,-.115,-.119,-.075);
 biscuitSquare.bezierCurveTo(-.132,-.037,-.126,.012,-.129,.048);
 biscuitSquare.bezierCurveTo(-.127,.100,-.105,.123,-.061,.119);
 biscuitSquare.closePath();
 const biscuitTextures=['#a97444','#935b36'].map((dough,hand)=>artTexture(T,160,160,ctx=>{
  const random=seeded(26+hand*31);
  ctx.fillStyle=dough;ctx.fillRect(0,0,160,160);
  for(let i=0;i<1950;i++){
   const y=random()*160,x=random()*160,r=.45+random()*1.7;
   ctx.fillStyle=i%4===0?'rgba(246,204,144,.29)':i%4===1?'rgba(61,33,19,.44)':'rgba(119,74,45,.28)';
   ctx.beginPath();ctx.ellipse(x,y,r,r*(.5+random()*.55),random()*4,0,Math.PI*2);ctx.fill();
  }
  ctx.fillStyle='rgba(236,185,120,.62)';pawPrint(ctx,82,112,17);
  ctx.fillStyle='rgba(69,38,23,.66)';pawPrint(ctx,82,110,17);
 }));
 const geometries=[shape,biscuitSquare].map(profile=>{
  const body=new T.ExtrudeGeometry(profile,{depth:.067,steps:1,bevelEnabled:true,bevelThickness:.023,bevelSize:.014,bevelSegments:3,curveSegments:8});
  body.translate(0,0,-.0335);
  const uv=body.attributes.uv,vertices=body.attributes.position;
  for(let k=0;k<uv.count;k++)uv.setXY(k,vertices.getX(k)*2.65+.5,vertices.getY(k)*2.65+.5);
  const rim=new T.ExtrudeGeometry(profile,{depth:.012,steps:1,bevelEnabled:true,bevelThickness:.011,bevelSize:.008,bevelSegments:2,curveSegments:8});
  rim.scale(1.19,1.19,1);rim.translate(0,0,-.025);
  return {body,rim};
 });
 const arrow=new T.Shape();
 arrow.moveTo(-.040,-.004);arrow.quadraticCurveTo(-.047,-.013,-.039,-.021);
 arrow.quadraticCurveTo(-.033,-.027,-.024,-.020);arrow.lineTo(0,.003);
 arrow.lineTo(.024,-.020);arrow.quadraticCurveTo(.033,-.027,.039,-.021);
 arrow.quadraticCurveTo(.047,-.013,.040,-.004);arrow.lineTo(.009,.026);
 arrow.quadraticCurveTo(0,.036,-.009,.026);arrow.closePath();
 const iconGeo=new T.ShapeGeometry(arrow);
 const iconMat=new T.MeshBasicMaterial({color:0xfff9ec});
 const arrowShadow=new T.MeshBasicMaterial({color:0x37221c});
 const bakedFaces=biscuitTextures.map(map=>
  new T.MeshPhongMaterial({color:0xb5aa9a,map,bumpMap:map,bumpScale:.006,
   emissive:0x422612,emissiveIntensity:.13,specular:0x18120e,shininess:3}));
 const rims=colors.map(color=>new T.MeshLambertMaterial({color,emissive:color,emissiveIntensity:.28}));
 return hand=>{
  const root=new T.Group(),biscuit=new T.Mesh(geometries[hand].body,bakedFaces[hand]),rim=new T.Mesh(geometries[hand].rim,rims[hand]);
  root.scale.setScalar(1.38);
  root.add(rim,biscuit);
  const icon=new T.Group();
  const outline=new T.Mesh(iconGeo,arrowShadow);outline.scale.setScalar(1.24);outline.position.z=.061;
  const white=new T.Mesh(iconGeo,iconMat);white.position.z=.062;
  icon.add(outline,white);root.add(icon);
  return {root,icon};
 };
}

export function foamHurdleModel(T,{inner,outer,bottom,top,depth}){
 const w=outer-inner,h=top-bottom,r=.065;
 const shape=new T.Shape();
 shape.moveTo(-w/2+r,-h/2);shape.lineTo(w/2-r,-h/2);
 shape.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);shape.lineTo(w/2,h/2-r);
 shape.quadraticCurveTo(w/2,h/2,w/2-r,h/2);shape.lineTo(-w/2+r,h/2);
 shape.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);shape.lineTo(-w/2,-h/2+r);
 shape.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);
 const foam=new T.ExtrudeGeometry(shape,{depth:depth-.024,steps:1,bevelEnabled:true,bevelSegments:3,bevelSize:.012,bevelThickness:.012});
 foam.translate(0,0,-(depth-.024)/2);
 const teal=new T.MeshLambertMaterial({color:0x527b71});
 const canvas=artTexture(T,256,256,ctx=>{
  ctx.fillStyle='#386456';ctx.fillRect(0,0,256,256);
  ctx.strokeStyle='#e7c68b';ctx.lineWidth=5;ctx.setLineDash([8,7]);ctx.strokeRect(13,13,230,230);
  ctx.fillStyle='#eed2a0';pawPrint(ctx,128,108,66);
  ctx.fillRect(77,205,102,5);
 });
 const front=new T.MeshBasicMaterial({map:canvas});
 const face=new T.PlaneGeometry(w-.09,h-.13);
 const feet=new T.BoxGeometry(.115,.12,.19);
 const rubber=new T.MeshLambertMaterial({color:0x453e34});
 return ()=>{
  const root=new T.Group();
  const panel=new T.Mesh(foam,teal);panel.position.y=(bottom+top)/2;root.add(panel);
  const badge=new T.Mesh(face,front);badge.position.set(0,panel.position.y,depth/2+.001);root.add(badge);
  for(const sign of [-1,1]){
   const foot=new T.Mesh(feet,rubber);foot.position.set(sign*(w/2-.078),bottom,.005);root.add(foot);
  }
  return root;
 };
}
