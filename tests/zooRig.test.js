import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Texture,Vector3} from 'three';
import {createLandRig,solveLeg} from '../src/zooRig.js';
for(const type of ['elephant','rhino','buffalo','lion','zebra','pangolin'])test(`${type}: four independent rigid joint chains keep feet on separate tracks`,async()=>{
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
   assert.equal(knee.parent,hip);assert.equal(ankle.parent,knee);
   const h=hip.getWorldPosition(new Vector3()),k=knee.getWorldPosition(new Vector3()),a=ankle.getWorldPosition(new Vector3());
   assert.ok(Math.abs(h.distanceTo(k)-hip.userData.upperLength)<1e-6,'upper leg never stretches');
   assert.ok(Math.abs(k.distanceTo(a)-hip.userData.lowerLength)<1e-6,'lower leg never stretches');
   assert.ok(Math.abs(a.z-rig.feet[i].z)<1e-6,'foot cannot cross to the other side');
   assert.ok(Math.abs(hip.rotation.z+knee.rotation.z+ankle.rotation.z)<1e-6,'foot remains level');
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

test('the buffalo torso and all four hooves share one connected walking skin',async()=>{
 const loader=new GLTFLoader().register(()=>({name:'headless_materials',loadTexture:()=>Promise.resolve(new Texture())}));
 const b=fs.readFileSync('public/models/buffalo.glb');
 const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const hide=scene.getObjectByName('Paint_Hide'),g=hide.geometry;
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
   if(name.startsWith('WalkAnkle_buffalo_')&&weights.getComponent(i,k)>.8)hooves.add(name);
  }
 }
 for(let i=0;i<index.count;i+=3){
  const first=find(vertices[index.getX(i)]);
  for(let j=1;j<=2;j++)parent[find(vertices[index.getX(i+j)])]=first;
 }
 assert.equal(hooves.size,4);
 assert.equal(new Set(parent.map((_,i)=>find(i))).size,1);
});
