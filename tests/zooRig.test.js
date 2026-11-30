import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Group,Quaternion,Texture,Vector3} from 'three';
import {createLandRig,rigLegacyLegs,solveLeg} from '../src/zooRig.js';
import {stepFeet,walkBodyPose,WALK} from '../src/zooMotion.js';
import {christmasWalkProfiles} from '../src/christmasMotion.js';
const walkers=['elephant','rhino','buffalo','lion','zebra','pangolin'];
for(const type of walkers)test(`${type}: four independent rigid joint chains keep feet on separate tracks`,async()=>{
 // Node has no image decoder. The geometry/IK check uses the real GLB skeleton
 // and a texture placeholder for the embedded sample coat.
 const loader=new GLTFLoader().register(()=>({name:'headless_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 const b=fs.readFileSync(`public/models/${type}.glb`),g=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const model=g.scene,rig=createLandRig(model,type),original=[];
 model.traverse(o=>{if(o.isMesh)original.push([o,o.geometry.attributes.position.array.slice()]);});
 assert.ok(original.every(([mesh])=>mesh.isSkinnedMesh),'the body and all limbs share the exported armature');
 assert.equal(rig.feet.length,4);assert.ok(rig.feet[0].z>0&&rig.feet[2].z<0);
 assert.ok(rig.feet[1].x-rig.feet[0].x>.7);
 for(let frame=0;frame<80;frame++){
  rig.update(rig.feet.map((f,i)=>({x:Math.sin(frame*.1+i)*.12,y:.05+Math.max(0,Math.sin(frame*.1+i))*.06,z:2})));model.updateMatrixWorld(true);
  for(let i=0;i<4;i++){
   const hip=model.getObjectByName(`WalkHip_${type}_${i}`),knee=model.getObjectByName(`WalkKnee_${type}_${i}`),ankle=model.getObjectByName(`WalkAnkle_${type}_${i}`);
   const fore=i%2===1;
   const distal=model.getObjectByName(`Walk${fore?'Carpus':'Hock'}_${type}_${i}`);
   assert.ok(distal&&knee.parent===hip&&distal.parent===knee&&ankle.parent===distal);
   const h=hip.getWorldPosition(new Vector3()),k=knee.getWorldPosition(new Vector3());
   const end=distal.getWorldPosition(new Vector3()),a=ankle.getWorldPosition(new Vector3());
   const anatomy=model.getObjectByName(`WalkHip_${type}_${i%2}`).userData;
   assert.ok(Math.abs(h.distanceTo(k)-anatomy.proximalLength)<1e-6);
   assert.ok(Math.abs(k.distanceTo(end)-anatomy.middleLength)<1e-6);
   assert.ok(Math.abs(end.distanceTo(a)-anatomy.distalLength)<1e-6);
   assert.ok(a.z*rig.feet[i].z>0,'even an unreachable target cannot cross the other side');
   assert.ok(ankle.getWorldQuaternion(new Quaternion()).angleTo(new Quaternion())<1e-6,'supporting foot remains level in three dimensions');
  }
 }
 original.forEach(([o,positions])=>assert.deepEqual(o.geometry.attributes.position.array,positions,'rig never warps the mesh'));
});
test('joint solver reaches a reachable foot target without changing segment lengths',()=>{
 const a=solveLeg(.1,.45,.3,.25);assert.ok(Math.abs(Math.sin(a.hip)*.3+Math.sin(a.hip+a.knee)*.25-.1)<1e-6);assert.ok(Math.abs(Math.cos(a.hip)*.3+Math.cos(a.hip+a.knee)*.25-.45)<1e-6);
});

test('both eagle wingtips rise on the same stroke and carry the same ink through the glide',async()=>{
 const {flightPose}=await import('../src/zooMotion.js');
 const file=fs.readFileSync('public/models/eagle.glb');
 const loader=new GLTFLoader().register(()=>({name:'headless_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
 for(const side of ['Near','Far']){
  const wing=scene.getObjectByName('Paint_Wing_'+side),shoulder=scene.getObjectByName('Wing_'+side),wrist=scene.getObjectByName('FlightWrist_'+side);
  const positions=wing.geometry.getAttribute('position'),uv=wing.geometry.getAttribute('uv1');
  let tip=0;
  for(let i=1;i<positions.count;i++)if(Math.abs(positions.getZ(i))>Math.abs(positions.getZ(tip)))tip=i;
  const paper=[uv.getX(tip),uv.getY(tip)];
  function height(time){
   const pose=flightPose('eagle',time),sign=shoulder.userData.flapSide;
   shoulder.rotation.x=-sign*pose.shoulder;wrist.rotation.x=-sign*pose.wrist;wrist.rotation.y=-sign*pose.sweep;
   scene.updateMatrixWorld(true);
   return wing.getVertexPosition(tip,new Vector3()).y;
  }
  assert.ok(height(.95)>height(1.35)+.9,side+' wing bends through its full stroke');
  assert.equal(height(4.2),height(5.8));
  assert.deepEqual([uv.getX(tip),uv.getY(tip)],paper);
 }
});

for(const type of [...walkers,...Object.keys(christmasWalkProfiles)])test(type+' torso and four feet share one connected walking skin',async()=>{
 const loader=new GLTFLoader().register(()=>({name:'headless_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 const b=fs.readFileSync('public/models/'+type+'.glb');
 const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 let hide;
 scene.traverse(o=>{if(o.isSkinnedMesh&&(/^Paint_(Body|Hide)/.test(o.name)||o.userData.paperParts?.includes('Body')))hide=o;});
 const g=hide.geometry;
 const positions=g.getAttribute('position'),joints=g.getAttribute('skinIndex'),weights=g.getAttribute('skinWeight');
 const index=g.getIndex(),keys=new Map(),vertices=[],parent=[];
 function find(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i];}return i;}
 const hooves=new Set();
 for(let i=0;i<positions.count;i++){
  // glTF splits vertices at drawing UV seams. Weld those copies for the
  // connectivity check and retain the actual exported skin weights.
  const key=[positions.getX(i),positions.getY(i),positions.getZ(i)].join(',');
  if(!keys.has(key)){keys.set(key,parent.length);parent.push(parent.length);}
  vertices.push(keys.get(key));
  for(let k=0;k<4;k++){
   const name=hide.skeleton.bones[joints.getComponent(i,k)].name;
   if(name.startsWith('WalkAnkle_'+type+'_')&&weights.getComponent(i,k)>.8)hooves.add(name);
  }
 }
 for(let i=0;i<index.count;i+=3){
  const first=find(vertices[index.getX(i)]);
  for(let j=1;j<=2;j++)parent[find(vertices[index.getX(i+j)])]=first;
 }
 assert.equal(hooves.size,4);
 assert.equal(new Set(parent.map((_,i)=>find(i))).size,1);
});

test('the staggered paper paws unfold beneath paired shoulders and hips',async()=>{
 const loader=new GLTFLoader().register(()=>({name:'headless_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 for(const path of ['elephant','rhino','lion','zebra','pangolin','zoo-v2/lion']){
  const b=fs.readFileSync('public/models/'+path+'.glb'),type=path.split('/').pop();
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  createLandRig(scene,type);
  let hide;
  scene.traverse(o=>{if(o.isSkinnedMesh&&o.name.startsWith('Paint_Body'))hide=o;});
  const {position,skinIndex,skinWeight}=hide.geometry.attributes;
  const paws=Array.from({length:4},()=>({min:Infinity,max:-Infinity}));
  for(let j=0;j<position.count;j++){
   const name=hide.skeleton.bones[skinIndex.getX(j)].name;
   if(!name.startsWith('WalkAnkle')||skinWeight.getX(j)<.98)continue;
   const x=hide.getVertexPosition(j,new Vector3()).x,paw=paws[Number(name.at(-1))];
   paw.min=Math.min(x,paw.min);paw.max=Math.max(x,paw.max);
  }
  const centers=paws.map(p=>(p.min+p.max)/2);
  for(const i of [0,1])assert.ok(Math.abs(centers[i]-centers[i+2])<.02,path+' symmetric physical paw positions');
 }
});

for(const type of [...walkers,...Object.keys(christmasWalkProfiles)])test(type+' plants the actual sole through straight travel, a turn and a stop',async()=>{
 const loader=new GLTFLoader().register(()=>({name:'test_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 const file=fs.readFileSync('public/models/'+type+'.glb');
 const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
 const profile=christmasWalkProfiles[type]??type;
 const rig=createLandRig(scene,type,WALK[profile]),root=new Group();root.add(scene);
 const soles=rig.feet.map(()=>null);
 scene.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const {skinIndex,skinWeight}=mesh.geometry.attributes;
  for(let j=0;j<skinIndex.count;j++)for(let k=0;k<4;k++){
   const joint=mesh.skeleton.bones[skinIndex.getComponent(j,k)];
   if(!joint.name.startsWith('WalkAnkle')||skinWeight.getComponent(j,k)<.87)continue;
   const i=Number(joint.name.at(-1)),y=mesh.getVertexPosition(j,new Vector3()).y;
   if(!soles[i]||y<soles[i].y)soles[i]={mesh,vertex:j,y};
  }
 });
 const w={type:profile,x:0,z:0,heading:0,cycle:.10},last=Array(4),stepped=new Set();
 let effort=0;
 for(let frame=0;frame<780;frame++){
  const dt=1/60,v=frame<360||frame>=595&&frame<720?WALK[profile].speed:0;
  w.x+=Math.cos(w.heading)*v*dt;w.z-=Math.sin(w.heading)*v*dt;
  if(frame>140&&frame<310)w.heading+=.42*dt;
  if(frame>=450&&frame<595)w.heading+=WALK[profile].speed*1.1*dt;
  const targets=stepFeet(w,rig.feet,dt,1,0,()=>0);
  effort+=(w.gaitDrive-effort)*(1-Math.exp(-6*dt));
  const body=walkBodyPose(profile,w.cycle,effort,rig.wheelbase);
  targets.forEach(t=>t.z-=body.sway);
  const height=Math.min(-rig.restDrop-effort*rig.walkCompression+body.height,rig.supportHeight(targets,body.pitch));
  assert.ok(height+rig.restDrop>-.055,'body stays at walking height');
  targets.forEach(t=>t.y-=height);rig.update(targets,body.pitch);
  root.position.set(w.x+Math.sin(w.heading)*body.sway,height,w.z+Math.cos(w.heading)*body.sway);
  root.rotation.y=w.heading;root.updateMatrixWorld(true);
  assert.ok(rig.feet.filter(f=>f.swing).length<=2,'at least two supporting feet');
  soles.forEach(({mesh,vertex},i)=>{
   const at=mesh.getVertexPosition(vertex,new Vector3()).applyMatrix4(mesh.matrixWorld),foot=rig.feet[i];
   // Measure the actual posed bones in body coordinates, including in turns.
   const point=name=>root.worldToLocal(scene.getObjectByName(`Walk${name}_${type}_${i}`).getWorldPosition(new Vector3()));
   const fore=i%2===1,h=point('Hip'),k=point('Knee'),d=point(fore?'Carpus':'Hock'),a=point('Ankle');
   const ahead=(p,from,to)=>(p.x-from.x)*(from.y-to.y)-(from.y-p.y)*(to.x-from.x);
   const sign=fore?-1:1;
   assert.ok(sign*ahead(k,h,d)>-1e-5,'elbow trails the shoulder; stifle leads the hip');
   assert.ok(sign*ahead(d,h,a)<1e-5,'wrist and hock fold opposite their upper joint');
   if(foot.swing)stepped.add(i);
   else{
    assert.ok(Math.abs(at.y)<.004,'skinned sole touches the floor');
    if(last[i])assert.ok(last[i].distanceTo(at)<.001,'skin stays planted in world space as the body turns');
   }
   last[i]=foot.swing?null:at;
  });
 }
 assert.equal(stepped.size,4);
 assert.ok(rig.feet.every(f=>!f.swing&&f.lift===0),'all four soles settle at rest');
});

test('legacy drawing models keep their UVs and use four independently bending legs',async()=>{
 const loader=new GLTFLoader().register(()=>({name:'test_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 for(const type of walkers){
  const b=fs.readFileSync('public/models/zoo-v1/'+type+'.glb');
  const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  const legs=[];scene.traverse(o=>{if(o.isMesh&&o.name.startsWith('Leg'))legs.push(o);});
  rigLegacyLegs(scene,type,legs);
  for(const original of legs){
   const skin=scene.getObjectByName(original.name);
   assert.ok(skin.isSkinnedMesh);assert.deepEqual(skin.geometry.attributes.uv.array,original.geometry.attributes.uv.array);
  }
  const rig=createLandRig(scene,type);
  assert.deepEqual(rig.feet.map(f=>[Math.sign(f.x),Math.sign(f.z)]),[[-1,1],[1,1],[-1,-1],[1,-1]]);
 }
});
