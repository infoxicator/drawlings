import {sceneSprites} from './sceneSprites.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {seededRandom} from './artCatalogue.js';

export const WORKSHOP = new T.Vector3(6,1.4,-5);
export const PATROL_STOPS = [
 {name:'Starlight Green',x:0,z:11.6},
 {name:'Lantern Meadow',x:16.2,z:8.2},
 {name:'Aurora Meadow',x:21.2,z:-3.2},
 {name:'Pinewood Grove',x:14.4,z:-12.4},
 {name:'Workshop Green',x:3.2,z:1.2},
 {name:'Gingerbread Grove',x:-7.0,z:-12.8},
 {name:'Candy Cane Grove',x:-18.4,z:-6.8},
 {name:'Frosty Meadow',x:-18.2,z:7.2},
];
const SLEIGH_WAYPOINTS = [
 [0.0,2.2,14.0],[7.8,2.4,13.8],
 [16.2,3.0,11.6],[22.4,4.5,6.0],[15.2,2.7,0.8],[23.0,4.3,-5.2],
 [18.2,5.5,-12.4],[8.8,6.1,-11.4],[1.0,5.7,-2.5],
 [-7.5,3.0,5.8],[-16.6,2.3,11.4],[-23.4,4.0,5.0],
 [-15.6,2.6,-1.2],[-22.6,4.3,-8.8],[-15.2,3.6,-12.0],[-5.2,2.9,-13.0],
 [1.0,2.3,-5.2],[4.4,2.4,3.0],[-3.2,2.5,8.8],[-11.5,2.3,13.2],[-4.8,2.2,14.0]
];
export const SLEIGH_TRACK = new T.CatmullRomCurve3(SLEIGH_WAYPOINTS.map(([x,y,z])=>new T.Vector3(x,y,z)),true,'centripetal');
SLEIGH_TRACK.arcLengthDivisions = 400;
export function starGeometry(radius=1,compact=false){
 const shape=new T.Shape();
 for(let i=0;i<10;i++){
  const a=Math.PI/2+i*Math.PI/5,r=i%2?radius*.47:radius;
  shape[i?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a));
 }
 shape.closePath();
 const g=new T.ExtrudeGeometry(shape,{depth:radius*.18,bevelEnabled:!compact,bevelSize:radius*.06,bevelThickness:radius*.05,bevelSegments:2});
 g.center();return g;
}
export function disposeObjects(root){
 const geometries=new Set(),materials=new Set(),textures=new Set();
 root.traverse(o=>{
  if(o.geometry)geometries.add(o.geometry);
  for(const m of [o.material].flat().filter(Boolean)){materials.add(m);if(m.map)textures.add(m.map);}
  if(o.isInstancedMesh)o.dispose();
 });
 geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
}
function signTexture(words,bg){
 const c=document.createElement('canvas');c.width=768;c.height=154;
 const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,768,154);
 ctx.strokeStyle='#efcb82';ctx.lineWidth=5;ctx.strokeRect(9,9,750,136);
 ctx.fillStyle='#fff2cd';ctx.font='bold 72px Georgia';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(words,384,79);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;return map;
}
// A skirt of overlapping bough tips. The snow follows the same branches,
// leaving green needles visible at the scalloped lip of each tier.
function boughGeometry(snow,distant=false,coarse=false){
 let rings=snow?[[.81,-.25],[.91,-.20],[.73,-.05],[.40,.24],[.05,.49]]:
  [[.11,-.43],[.76,-.42],[1,-.33],[.84,-.14],[.45,.18],[.04,.49]];
 // The outer forest occupies only a few screen pixels per branch. Keep its
 // snowy tier silhouettes and reserve the densely scalloped tips for the village.
 if(distant)rings=snow?[rings[0],rings[1],rings.at(-1)]:[rings[0],rings[2],rings[3],rings.at(-1)];
 const geometry=new T.BufferGeometry(),vertices=[],indices=[],steps=coarse?8:distant?18:36;
 for(const [r,y] of rings)for(let i=0;i<steps;i++){
  const a=i/steps*Math.PI*2,lobe=Math.cos(a*(distant?6:9)),radius=r*(1+.095*lobe);
  vertices.push(Math.sin(a)*radius,y-.068*r*lobe,Math.cos(a)*radius);
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<steps;i++){
  const a=j*steps+i,b=j*steps+(i+1)%steps;
  indices.push(a,b,b+steps,a,b+steps,a+steps);
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
// The aurora is static. Tabulate the same sky colours on the sphere's UVs
// once so the compact camera can fly beneath it without evaluating the
// ribbon's trigonometry for every sky pixel in every frame.
function auroraMap(){
 const w=512,h=256,pixels=new Uint8Array(w*h*4),color=new T.Color();
 for(let y=0;y<h;y++){
  const theta=Math.PI*(1-(y+.5)/h),height=Math.cos(theta),radial=Math.sin(theta);
  const blend=T.MathUtils.smoothstep(height,-.08,.38);
  const glow=T.MathUtils.smoothstep(Math.max(height,0),.02,.22);
  for(let x=0;x<w;x++){
   const phi=2*Math.PI*(x+.5)/w,nx=-Math.cos(phi)*radial,nz=Math.sin(phi)*radial;
   const ribbon=.20+.055*Math.sin(3*nx+2*nz)+.04*Math.sin(8*nx);
   const light=Math.exp(-25*Math.abs(Math.max(height,0)-ribbon))*glow;
   color.setRGB(.40-.381*blend+.045*light,.39-.353*blend+.30*light,.57-.465*blend+.21*light).convertLinearToSRGB();
   const i=4*(y*w+x);pixels[i]=Math.round(255*color.r);pixels[i+1]=Math.round(255*color.g);
   pixels[i+2]=Math.round(255*color.b);pixels[i+3]=255;
  }
 }
 const texture=new T.DataTexture(pixels,w,h);texture.colorSpace=T.SRGBColorSpace;
 texture.wrapS=T.RepeatWrapping;texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return texture;
}
function snowField(){
 const c=document.createElement('canvas');c.width=c.height=1024;
 const g=c.getContext('2d'),random=seededRandom(2512),unit=1024/84;
 g.fillStyle='#d3e2f0';g.fillRect(0,0,1024,1024);g.translate(512,512);g.scale(unit,unit);
 // Wind-carved drifts and the scenic sleigh tracks underneath the flight course.
 for(let i=0;i<560;i++){const x=random()*84-42,z=random()*84-42;
  const drift=g.createRadialGradient(x,z,0,x,z,1.8+random()*4.5);drift.addColorStop(0,i%2?'#faf9ff68':'#93abd13b');drift.addColorStop(1,'#cedcf000');g.fillStyle=drift;g.fillRect(x-7,z-7,14,14);}
 const trackSamples=SLEIGH_TRACK.getSpacedPoints(220);
 for(const offset of [-.45,.45]){
  for(const [stroke,width,shift] of [['#8faac459',.13,0],['#ffffffa0',.08,.12]]){
   g.strokeStyle=stroke;g.lineWidth=width;g.beginPath();
   for(let i=0;i<=220;i++){
    const curr=trackSamples[i%220],prev=trackSamples[(i+219)%220],next=trackSamples[(i+1)%220];
    const tx=next.x-prev.x,tz=next.z-prev.z,len=Math.hypot(tx,tz)||1;
    const nx=-tz/len,nz=tx/len;
    const x=curr.x+nx*(offset+shift),z=curr.z+nz*(offset+shift);
    if(i===0)g.moveTo(x,z);else g.lineTo(x,z);
   }
   g.closePath();g.stroke();
  }
 }
 for(let i=0;i<68;i++){
  const t=i/67,x=6-12*t+Math.sin(t*7)*1.5,z=-6+10*t;
  g.fillStyle='#9eb3c968';g.beginPath();g.ellipse(x+(i%2?.10:-.10),z,.073,.12,-.7,0,Math.PI*2);g.fill();
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
export function winterLandscape(scene){
 const root=new T.Group();root.name='Little North Pole';scene.add(root);
 const random=seededRandom(1225),batches=new Map(),materials=new Map(),dummy=new T.Object3D();
 const box=new T.BoxGeometry(),ball=new T.SphereGeometry(1,16,10),bough=boughGeometry(false),cap=boughGeometry(true),pole=new T.CylinderGeometry(1,1,1,14);
 const farBough=boughGeometry(false,true),farCap=boughGeometry(true,true);
 const star=starGeometry(1);
 function mat(color,lit=false){
  const key=color+lit;
  if(!materials.has(key))materials.set(key,lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.86}));
  return materials.get(key);
 }
 function add(g,color,x,y,z,w,h,d,rz=0,rx=0,lit=false,ry=0){
  const m=mat(color,lit),key=g.uuid+m.uuid;
  if(!batches.has(key))batches.set(key,{g,m,transforms:[]});
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(w,h,d);dummy.updateMatrix();
  batches.get(key).transforms.push(dummy.matrix.clone());
 }
 const snow='#edf7ff',green='#1e6163',brass='#e8b965',cranberry='#a93c47';
 add(box,'#c9dced',0,-.26,0,165,.48,165);
 const field=new T.Mesh(new T.PlaneGeometry(84,84),new T.MeshStandardMaterial({map:snowField(),roughness:1}));
 field.rotation.x=-Math.PI/2;root.add(field);
 for(let i=0;i<48;i++){
  const a=i*.49,r=36+random()*18;
  add(ball,i%3===0?'#bdcfe8':'#d2deee',Math.cos(a)*r,-1.7,Math.sin(a)*r,5+random()*13,3+random()*6,6+random()*7);
 }
 function pine(x,z,h,distant=false){
  add(pole,'#78514d',x,h*.15,z,h*.065,h*.32,h*.065);
  for(let j=0;j<3;j++){
   const width=h*(.31-j*.072),height=h*(.54-j*.068),y=h*(.37+j*.225);
   add(distant?farBough:bough,j%2?green:'#245456',x,y,z,width,height,width,0,0,false,j*.31+x);
   add(distant?farCap:cap,snow,x,y+height*.032,z,width,height,width,0,0,false,j*.31+x);
  }
 }
 const farTreeCount=142;
 for(let i=0;i<farTreeCount;i++){
  const a=random()*Math.PI*2,r=28+random()*32;pine(Math.cos(a)*r,Math.sin(a)*r,2.5+random()*7,true);
 }
 for(const [x,z,h] of [[-8,-5,4.2],[-7,-8,5.3],[-5.9,-7.1,3.1],[9,-5,3.4],[10,-8,5.1],[3.3,-11,4.1],[-10,2,3.7]])pine(x,z,h);
 function board(words,bg,x,y,z,w,h){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:signTexture(words,bg)}));
  mesh.position.set(x,y,z);root.add(mesh);
 }
 function cabin(x,z,s,main){
  const draw=(g,c,dx,dy,dz,w,h,d,rz=0,lit=false)=>add(g,c,x+s*dx,s*dy,z+s*dz,s*w,s*h,s*d,rz,0,lit);
  draw(box,main?'#a74c48':'#46737b',0,1.12,0,3.75,2.24,2.8);
  for(let i=0;i<10;i++)draw(box,'#854343',0,.12+.23*i,1.407,3.73,.021,.022);
  const shape=new T.Shape();shape.moveTo(-2,0);shape.lineTo(2,0);shape.lineTo(0,1.32);shape.closePath();
  const gable=new T.ExtrudeGeometry(shape,{depth:2.85,bevelEnabled:false});draw(gable,'#ad5b4c',0,2.24,-1.425,1,1,1);
  for(const side of [-1,1]){
   draw(box,'#593e47',side*1.05,2.94,0,2.59,.20,3.35,-side*.58);
   draw(box,snow,side*1.06,3.075,0,2.67,.19,3.43,-side*.58);
   for(let i=0;i<9;i++)draw(ball,snow,side*(i*.244+.10),3.76-i*.16,1.64,.18,.13,.14);
  }
  draw(box,'#78444d',1.15,3.48,-.7,.46,1.49,.52);draw(box,snow,1.15,4.24,-.7,.60,.14,.66);
  draw(box,'#324d56',0,.76,1.44,.79,1.5,.12);draw(box,'#376961',0,.75,1.52,.65,1.35,.07);
  draw(ball,brass,.22,.74,1.58,.055,.055,.04);
  for(const dx of [-1.2,1.2]){
   draw(box,'#523a41',dx,1.29,1.45,.91,.96,.13);draw(box,'#ffd387',dx,1.29,1.53,.72,.78,.045,0,true);
   draw(box,cream,dx,1.29,1.56,.06,.82,.06);draw(box,cream,dx,1.29,1.57,.77,.06,.06);
   draw(box,snow,dx,.82,1.55,.98,.12,.23);
  }
  draw(ball,'#ffdfa3',0,2.65,1.47,.24,.24,.06,0,true);
  // Lanterns, firewood and fir wreath on the workshop porch.
  if(main){
   const wreath=new T.Mesh(new T.TorusGeometry(.20*s,.065*s,8,18),mat('#245448'));
   wreath.position.set(x,.99*s,z+1.58*s);root.add(wreath);
   for(const side of [-1,1]){
    draw(ball,cranberry,side*.07,1.16,1.62,.09,.048,.045);
    draw(box,'#624532',side*.61,1.5,1.55,.20,.07,.25);
    draw(box,'#ffe09a',side*.61,1.36,1.54,.13,.22,.17,0,true);
    draw(box,'#795a41',side*.61,1.22,1.54,.19,.06,.21);
   }
   for(let k=0;k<5;k++)draw(ball,'#b98660',2.07+.17*(k%3),.18+.23*Math.floor(k/3),.92,.16,.16,.45);
   for(let k=0;k<5;k++)draw(ball,'#d0d3e1',1.15+k*.13,4.4+k*.26,-.7,.16+k*.046,.14+k*.044,.16+k*.047);
  }
  if(main)board('TOY WORKSHOP','#285b57',x,s*1.94,z+s*1.54,s*2.13,s*.43);
 }
 const cream='#f6e5bf';
 cabin(6,-8,1.12,true);cabin(-12,-15,.81,false);cabin(-5,-19,.84,false);cabin(14,-19,.67,false);
 function stripedPost(x,z,h){
  for(let j=0;j<12;j++)add(pole,j%2?snow:cranberry,x,(j+.5)*h/12,z,.088,h/12,.088);
  add(ball,brass,x,h+.08,z,.15,.15,.15);
 }
 stripedPost(-4.7,-3.8,2.72);board('NORTH POLE','#943b48',-4.7,2.39,-3.67,1.74,.36);
 for(const stop of PATROL_STOPS){
  const lx=stop.x+(stop.x>=0?-2.2:2.2),lz=stop.z+(stop.z>=0?-1.8:1.8);
  stripedPost(lx,lz,1.25);add(ball,'#ffe1a1',lx,1.48,lz,.16,.24,.16,0,0,true);
 }
 const bulbs=[],clock={value:0};
 for(const [start,end] of [[[-5.9,3.9,-7.1],[.5,3.25,-7.2]],[[.5,3.25,-7.2],[6,3.8,-6.15]]]){
  const a=new T.Vector3(...start),b=new T.Vector3(...end),points=[];
  for(let j=0;j<=20;j++){
   const t=j/20,p=a.clone().lerp(b,t);p.y-=.53*Math.sin(Math.PI*t);points.push(p);
   if(j%2===1)bulbs.push({position:p.clone(),color:['#ffd882','#ff7584','#b5ffdb'][j%3]});
  }
  const cord=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),24,.017,6,false),mat('#354957'));root.add(cord);
 }
 const glass=new T.MeshBasicMaterial();
 glass.onBeforeCompile=shader=>{
  shader.uniforms.winterTime=clock;
  shader.vertexShader='uniform float winterTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\ntransformed.y *= .92 + .18 * sin(2. * winterTime + float(gl_InstanceID));');
 };
 const lights=new T.InstancedMesh(ball,glass,bulbs.length);
 lights.name='Workshop string lights';
 bulbs.forEach(({position,color},i)=>{
  dummy.position.copy(position);dummy.position.y-=.08;dummy.rotation.set(0,0,0);dummy.scale.set(.067,.10,.067);dummy.updateMatrix();
  lights.setMatrixAt(i,dummy.matrix);lights.setColorAt(i,new T.Color(color));
 });
 root.add(lights);
 add(pole,'#694d4d',.5,1.64,-7.2,.06,3.28,.06);
 // Snow-covered centrepiece with a brass star and coloured glass baubles.
 pine(-.9,-6.5,5.05);
 add(star,'#ffdb80',-.9,5.32,-6.5,.29,.29,.29,0,0,true);
 for(let i=0;i<28;i++){
  const t=i/29,y=.9+t*3.4,r=(1-t)*1.03+.17,a=i*2.4;
  add(ball,i%2?'#f3bd59':'#d65161',-.9+Math.cos(a)*r,y,-6.5+Math.sin(a)*r,.09,.105,.09);
 }
 const distantBatches=[];let trunks;
 for(const {g,m,transforms} of batches.values()){
  const group=new T.InstancedMesh(g,m,transforms.length);transforms.forEach((matrix,i)=>group.setMatrixAt(i,matrix));root.add(group);
  if(g===farCap||g===farBough)distantBatches.push({group,g});
  if(g===pole&&m===mat('#78514d'))trunks={group,transforms};
 }
 const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=64;
 const gc=glowCanvas.getContext('2d'),gradient=gc.createRadialGradient(32,32,1,32,32,32);
 gradient.addColorStop(0,'#fff0b6aa');gradient.addColorStop(.25,'#ffc5735e');gradient.addColorStop(1,'#ffb96100');
 gc.fillStyle=gradient;gc.fillRect(0,0,64,64);
 const glow=new T.SpriteMaterial({map:new T.CanvasTexture(glowCanvas),transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const lampQuads=sceneSprites();
 for(const x of [-1.2,1.2]){const light=lampQuads.create(glow);light.position.set(6+1.12*x,1.43,-6.18);light.scale.set(2.2,2.1,1);root.add(light);}
 const sky=new T.Mesh(new T.SphereGeometry(92,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,
  vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 dir;void main(){vec3 n=normalize(dir);float h=max(n.y,0.);
   vec3 c=mix(vec3(.40,.39,.57),vec3(.019,.037,.105),smoothstep(-.08,.38,n.y));
   float ribbon=.20+.055*sin(3.*n.x+2.*n.z)+.04*sin(8.*n.x);
   c+=vec3(.045,.30,.21)*exp(-25.*abs(h-ribbon))*smoothstep(.02,.22,h);
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`}));
 root.add(sky);
 const specks=[];for(let i=0;i<900;i++){const a=random()*Math.PI*2,h=.12+random()*.85,r=78*Math.sqrt(1-h*h);specks.push(Math.cos(a)*r,h*78,Math.sin(a)*r);}
 const dots=new T.BufferGeometry();dots.setAttribute('position',new T.Float32BufferAttribute(specks,3));
 root.add(new T.Points(dots,new T.PointsMaterial({size:.095,color:'#ffefd8',fog:false})));
 const moon=new T.Mesh(ball,mat('#fff1c9',true));moon.position.set(-21,14,-55);moon.scale.setScalar(2.0);root.add(moon);
 const flakes=new Float32Array(800*3);for(let i=0;i<flakes.length;i+=3){flakes[i]=random()*56-28;flakes[i+1]=random()*19;flakes[i+2]=random()*46-23;}
 const snowGeo=new T.BufferGeometry();snowGeo.setAttribute('position',new T.BufferAttribute(flakes,3));
 const flakesMaterial=new T.PointsMaterial({color:'#ffffff',size:.043,transparent:true,opacity:.83,depthWrite:false});
 // Seed positions stay on the GPU. Only the clock changes each frame.
 flakesMaterial.onBeforeCompile=shader=>{
  shader.uniforms.winterTime=clock;
  shader.vertexShader='uniform float winterTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float phase = 3. * float(gl_VertexID);
   transformed.y = mod(position.y - winterTime * (.55 + .05 * mod(phase, 11.)), 19.);
   transformed.x += (.15 / .47) * (cos(phase) - cos(phase + .47 * winterTime));
  `);
 };
 const snowfall=new T.Points(snowGeo,flakesMaterial);snowfall.name='Falling snow';
 const moving=new T.Group();scene.add(moving);moving.add(snowfall,lights);
 const coarsePines=new Map();
 const ballBatches=root.children.filter(o=>o.isInstancedMesh&&o.geometry===ball);
 let coarseBall,coarsePole;
 const staticBatches=root.children.filter(o=>o.isInstancedMesh);
 let tiles;
 function bakeTiles(){
  // The ground, buildings and trees have fixed normals in world space. Bake
  // the compact shader’s diffuse light once and retain the original indices.
  const groups=new Map(),matrix=new T.Matrix4(),normal=new T.Vector3();
  const sun=new T.Vector3(-5,8,6).normalize(),rim=new T.Vector3(3,5,-6).normalize();
  for(const mesh of staticBatches){
   const colour=mesh.material.color,lit=mesh.material.isMeshBasicMaterial;
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    const cell=[Math.floor(matrix.elements[12]/12),Math.floor(matrix.elements[14]/12)].join('/');
    if(!groups.has(cell))groups.set(cell,[]);
    const g=mesh.geometry.clone();
    if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));
    for(const key of Object.keys(g.attributes))if(!['position','normal'].includes(key))g.deleteAttribute(key);
    g.applyMatrix4(matrix);
    const colors=new Float32Array(g.attributes.position.count*3);
    for(let j=0;j<g.attributes.position.count;j++){
     if(lit){colour.toArray(colors,j*3);continue;}
     normal.fromBufferAttribute(g.attributes.normal,j);
     const top=normal.y*.5+.5,key=Math.max(0,normal.dot(sun)),edge=Math.max(0,normal.dot(rim));
     colors[j*3]=colour.r*(.48+.24*top+.66*key+.36*edge);
     colors[j*3+1]=colour.g*(.42+.34*top+.58*key+.40*edge);
     colors[j*3+2]=colour.b*(.46+.39*top+.49*key+.48*edge);
    }
    g.deleteAttribute('normal');g.setAttribute('color',new T.BufferAttribute(colors,3));groups.get(cell).push(g);
   }
   mesh.visible=false;
  }
  const tiles=new T.Group(),material=new T.MeshBasicMaterial({vertexColors:true});
  for(const pieces of groups.values()){
   const geometry=mergeGeometries(pieces);pieces.forEach(g=>g.dispose());
   tiles.add(new T.Mesh(geometry,material));
  }
  root.add(tiles);return tiles;
 }
 let reduced=false,snowCount=800;
 function setMotion(value){reduced=value;snowGeo.setDrawRange(0,reduced?Math.round(snowCount*.12):snowCount);}
 function setQuality(tier){
  if(tier&&!coarseBall)coarseBall=new T.SphereGeometry(1,8,5);
  for(const batch of ballBatches)batch.geometry=tier?coarseBall:ball;
  snowCount=[800,520,280][tier];setMotion(reduced);
  dots.setDrawRange(0,[900,660,460][tier]);
  // Keep whole trees, including their trunks. Near-village trees occupy
  // the tail of the trunk batch and remain visible at every setting.
  const kept=Math.round(farTreeCount*[1,.8,.52][tier]);
  const keptTrunks=trunks.transforms.slice(0,kept).concat(trunks.transforms.slice(farTreeCount));
  keptTrunks.forEach((matrix,i)=>trunks.group.setMatrixAt(i,matrix));
  trunks.group.instanceMatrix.needsUpdate=true;trunks.group.count=keptTrunks.length;
  for(const {group,g} of distantBatches){
   if(tier&&!coarsePines.has(g))coarsePines.set(g,boughGeometry(g===farCap,true,true));
   group.geometry=tier?coarsePines.get(g):g;
   // Instances share a seeded order across the cap and foliage materials.
   group.count=kept*(group.instanceMatrix.count/farTreeCount);
  }
  if(tier===2&&!tiles){
   sky.material.dispose();
   sky.material=new T.MeshBasicMaterial({map:auroraMap(),side:T.BackSide,depthWrite:false,fog:false,toneMapped:false});
   // At grazing angles the moving camera minifies the whole snow field.
   field.material.map.anisotropy=1;
   field.material.map.minFilter=T.LinearMipmapNearestFilter;field.material.map.needsUpdate=true;
   coarsePole=new T.CylinderGeometry(1,1,1,6);
   for(const mesh of staticBatches){
    if(mesh.geometry===pole)mesh.geometry=coarsePole;
    if(mesh.geometry===bough||mesh.geometry===cap)mesh.geometry=coarsePines.get(mesh.geometry===cap?farCap:farBough);
   }
   lights.geometry=coarseBall;
   tiles=bakeTiles();
  }
 }
 return {root,setQuality,setMotion,update(dt){clock.value+=dt*(reduced?.18:1);},dispose(){
  scene.remove(root,moving);disposeObjects(root);disposeObjects(moving);
  coarsePole?.dispose();bough.dispose();cap.dispose();pole.dispose();coarseBall?.dispose();farCap.dispose();farBough.dispose();for(const g of coarsePines.values())g.dispose();
 }};
}
