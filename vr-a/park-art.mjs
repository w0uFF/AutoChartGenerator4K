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
 const handCue=new T.Mesh(new T.SphereGeometry(.006,8,6),new T.MeshBasicMaterial({color}));
 handCue.position.set(0,-.077,.040);limb.add(handCue);
 function setColors(coatColor,toeColor){
  const dark=new T.Color(coatColor).multiplyScalar(.78),tan=new T.Color(toeColor).lerp(new T.Color(0xe4a45a),.23);
  const buffer=geo.attributes.color,c=new T.Color();
  for(let i=0;i<buffer.count;i++){
   const amount=furWeights[i]>.73?1:furWeights[i]>.33 ? .45 : 0;
   c.copy(dark).lerp(tan,amount).multiplyScalar(shade[i]);
   buffer.setXYZ(i,c.r,c.g,c.b);
  }
  buffer.needsUpdate=true;
  toeMaterial.color.copy(tan);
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
 const grit=artTexture(T,160,160,ctx=>{
  const random=seeded(26);
  ctx.fillStyle='#bba078';ctx.fillRect(0,0,160,160);
  for(let i=0;i<2300;i++){
   const y=random()*160,x=random()*160,r=.5+random()*2.5;
   ctx.fillStyle=i%4===0?'rgba(246,200,130,.45)':i%4===1?'rgba(65,32,14,.62)':'rgba(126,79,43,.54)';
   ctx.beginPath();ctx.ellipse(x,y,r,r*(.5+random()*.55),random()*4,0,Math.PI*2);ctx.fill();
  }
 });
 const body=new T.ExtrudeGeometry(shape,{depth:.067,steps:1,bevelEnabled:true,bevelThickness:.023,bevelSize:.014,bevelSegments:3,curveSegments:8});
 body.translate(0,0,-.0335);
 const uv=body.attributes.uv,vertices=body.attributes.position;
 for(let k=0;k<uv.count;k++)uv.setXY(k,vertices.getX(k)*2.65+.5,vertices.getY(k)*2.65+.5);
 const rimGeometry=new T.ExtrudeGeometry(shape,{depth:.012,steps:1,bevelEnabled:true,bevelThickness:.011,bevelSize:.008,bevelSegments:2,curveSegments:8});
 rimGeometry.scale(1.105,1.105,1);
 rimGeometry.translate(0,0,-.025);
 const arrow=new T.Shape();
 arrow.moveTo(-.067,.005);arrow.lineTo(0,.077);arrow.lineTo(.067,.005);arrow.lineTo(.044,-.016);
 arrow.lineTo(.018,.014);arrow.lineTo(.018,-.064);arrow.lineTo(-.018,-.064);
 arrow.lineTo(-.018,.014);arrow.lineTo(-.044,-.016);arrow.closePath();
 const iconGeo=new T.ShapeGeometry(arrow);
 const iconMat=new T.MeshBasicMaterial({color:0xfff9ec});
 const arrowShadow=new T.MeshBasicMaterial({color:0x37221c});
 const bakedFace=new T.MeshPhongMaterial({color:0xaf783e,map:grit,bumpMap:grit,bumpScale:.012,emissive:0x553017,emissiveIntensity:.31,specular:0x4b3324,shininess:8});
 const rims=colors.map(color=>new T.MeshBasicMaterial({color,transparent:false}));
 return hand=>{
  const root=new T.Group(),biscuit=new T.Mesh(body,bakedFace),rim=new T.Mesh(rimGeometry,rims[hand]);
  root.scale.setScalar(1.38);
  root.add(rim,biscuit);
  const icon=new T.Group();
  const outline=new T.Mesh(iconGeo,arrowShadow);outline.scale.setScalar(1.24);outline.position.z=.061;
  const white=new T.Mesh(iconGeo,iconMat);white.position.z=.062;
  icon.add(outline,white);root.add(icon);
  return {root,icon};
 };
}
