import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ALL_TYPES,TYPES,templateSVG} from '../src/fish.js';
import {CHRISTMAS_TYPES} from '../src/templateCodes.js';
import {markerId,markerIdentity,markerCorners,DRAWING_CORNERS} from '../src/templateMarkers.js';
import {alignMarkers} from '../src/markerScan.js';
import {project} from '../src/scan.js';

for(const [index,type] of CHRISTMAS_TYPES.entries())test(type+' preserves the approved print, scan and panel coordinates',()=>{
 const definition=ALL_TYPES[type];assert.equal(TYPES[type],undefined);
 const sheet=fs.readFileSync('public/templates/'+type+'.svg','utf8');
 assert.equal(sheet,fs.readFileSync('output/christmas-sheets/svg/'+type+'.svg','utf8'));
 assert.equal(templateSVG(type),sheet);
 const projection=[.91,.08,51,-.06,.83,114,.00012,-.00003];
 const markers=[0,1,2,3].map(corner=>{
  const id=160+4*index+corner;assert.equal(markerId(type,corner),id);
  assert.equal(definition.markerStart+corner,id);assert.deepEqual(markerIdentity(id),{type,corner,version:5,modelVersion:1});
  return {id,hammingDistance:0,corners:markerCorners(corner).map(p=>{const [x,y]=project(projection,...p);return {x,y};})};
 });
 const fit=alignMarkers(markers,1500,1200);assert.equal(fit.type,type);assert.equal(fit.alignment,'automatic');
 fit.corners.forEach(([x,y],i)=>{const [ex,ey]=project(projection,...DRAWING_CORNERS[i]);assert.ok(Math.hypot(x*1500-ex,y*1200-ey)<1e-6);});
 const file=fs.readFileSync('public/models/'+type+'.glb');const n=file.readUInt32LE(12);
 const gltf=JSON.parse(file.toString('utf8',20,20+n)),binary=file.subarray(n+28);
 const atlas=JSON.parse(gltf.nodes.find(o=>o.name==='Animal_'+type).extras.drawingPanels);
 function data(i){const a=gltf.accessors[i],v=gltf.bufferViews[a.bufferView];return new Float32Array(binary.buffer,binary.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*2);}
 const seen=new Set();
 for(const node of gltf.nodes.filter(o=>o.mesh!==undefined)){
  const names=node.extras?.paperParts||[node.extras?.paperPart];
  const panels=atlas.panels.filter(p=>p.names.some(name=>names.includes(name)));assert.ok(panels.length,node.name);
  if(names.length===3){
   assert.deepEqual(names,['Body','FarHindLeg','FarFrontLeg']);
   const skin=gltf.skins[node.skin];
   const joints=skin.joints.map(i=>gltf.nodes[i].name);
   for(let leg=0;leg<4;leg++){
    for(const joint of ['Hip','Knee',leg%2?'Carpus':'Hock','Ankle'])
     assert.ok(joints.includes('Walk'+joint+'_'+type+'_'+leg));
   }
   assert.equal(joints.filter(name=>name.startsWith('WalkAnkle_')).length,4);
   assert.deepEqual(gltf.meshes[node.mesh].extras.targetNames,['WalkingStance']);
   assert.ok(gltf.meshes[node.mesh].primitives.every(p=>p.attributes.WEIGHTS_0!==undefined));
  }
  for(const prim of gltf.meshes[node.mesh].primitives){
   const paper=data(prim.attributes.TEXCOORD_0),coat=data(prim.attributes.TEXCOORD_1);
   for(let i=0;i<paper.length;i+=2){
    const panel=panels.find(({source:[x,y,w,h],at:[ax,ay]})=>{
     const px=paper[i]*1000-x,py=paper[i+1]*640-y;
     return px>=0&&py>=0&&px<w&&py<h&&Math.abs(coat[i]*atlas.width-ax-px)<.003&&Math.abs(coat[i+1]*atlas.height-ay-py)<.003;
    });
    assert.ok(panel,node.name+' lost its paper projection');seen.add(panel);
   }
  }
 }
 assert.equal(seen.size,atlas.panels.length,'every panel is worn by the model');
 assert.equal(atlas.panels.filter(p=>!p.reverse).length,definition.parts.filter(p=>!p.clipTo).length);
});
test('adjacent unassigned marker IDs remain unassigned',()=>{
 for(const id of [192,199,232,240])assert.equal(markerIdentity(id),null);
});

test('the elf’s boots follow its legs and keep their bells through each step',()=>{
 const file=fs.readFileSync('public/models/elf.glb'),size=file.readUInt32LE(12);
 const {nodes}=JSON.parse(file.toString('utf8',20,20+size));
 for(const side of ['Left','Right']){
  const [leg,boot,bell]=['Leg','Boot','BootBell'].map(part=>nodes.findIndex(n=>n.extras?.paperPart===side+part));
  assert.ok(nodes[leg].children.includes(boot));
  assert.ok(nodes[boot].children.includes(bell));
 }
});

test('the equipped star sprite flies to a collectible while the sleigh stays parked',async()=>{
 const {Group,Scene}=await import('three');
 const {createSleighPatrol}=await import('../src/sleighPatrol.js');
 const {loadLog,saveLog,SLEIGH_LOG}=await import('../src/diveProgress.js');
 const original=loadLog(SLEIGH_LOG);
 saveLog({...original,shells:0,buddy:true},SLEIGH_LOG);
 const scene=new Scene(),vehicle=new Group(),events=[];
 const patrol=createSleighPatrol({scene,vehicle,aspect:1.5,residents:()=>[],onChange:()=>{},
  onReward:points=>events.push(points)});
 try{
  const sprite=scene.getObjectByName('Star sprite'),before=sprite.position.clone(),parked=vehicle.position.clone();
  patrol.update(1/60);
  assert.equal(events.length,0);
  for(let i=0;i<120&&!events.length;i++)patrol.update(1/60);
  assert.deepEqual(events,[1]);
  assert.equal(loadLog(SLEIGH_LOG).shells,1);
  assert.ok(sprite.position.distanceTo(before)>.45);
  assert.equal(vehicle.position.x,parked.x);assert.equal(vehicle.position.z,parked.z);
 }finally{patrol.dispose();saveLog(original,SLEIGH_LOG);}
});

test('a rotated star ring rewards passage through its opening in either direction',async()=>{
 const {Object3D,Vector3}=await import('three');
 const {crossedPatrolGate}=await import('../src/patrolGate.js');
 const gate=new Object3D();gate.rotation.y=Math.PI/2;gate.position.set(4,2,1);
 const cross=(a,b)=>crossedPatrolGate(new Vector3(...a),new Vector3(...b),gate,1.24);
 assert.equal(cross([2,2,1],[7,2,1]),true);
 assert.equal(cross([7,2,1],[2,2,1]),true);
 assert.equal(cross([3.1,2,1],[3.9,2,1]),false);
 assert.equal(cross([2,2,2.5],[7,2,2.5]),false);
});

test('the next delivery beacon publishes its own range as soon as a candy cane lands',async()=>{
 const {Group,Scene}=await import('three');
 const {createSleighPatrol}=await import('../src/sleighPatrol.js');
 const {loadLog,saveLog,SLEIGH_LOG}=await import('../src/diveProgress.js');
 const original=loadLog(SLEIGH_LOG),vehicle=new Group(),friends=['Santa','Frosty'].map(name=>({f:{name},group:new Group()}));
 saveLog({...original,trips:0,feeder:false},SLEIGH_LOG);
 let snapshot,meters;
 const patrol=createSleighPatrol({scene:new Scene(),vehicle,aspect:1.5,residents:()=>friends,
  onChange:value=>{snapshot=value;},onTrack:(x,y,value)=>{meters=value;},greet(){}});
 try{
  friends[0].group.position.copy(vehicle.position);
  friends[1].group.position.copy(vehicle.position);friends[1].group.position.x+=10;
  patrol.update(1/60);assert.equal(snapshot.range,true);patrol.shoot();
  for(let i=0;i<50&&!snapshot.fed;i++)patrol.update(1/60);
  assert.equal(snapshot.name,'Frosty');assert.equal(snapshot.fed,1);
  assert.equal(snapshot.range,false);assert.equal(meters,10);
 }finally{patrol.dispose();saveLog(original,SLEIGH_LOG);}
});

test('the compact Blender sleigh preserves all eight finishes in a single draw per material',()=>{
 function inspect(name){
  const bytes=fs.readFileSync('public/models/'+name+'.glb');
  const model=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  const primitives=model.meshes.flatMap(mesh=>mesh.primitives);
  return {materials:model.materials.map(m=>m.name).sort(),draws:primitives.length,
   triangles:primitives.reduce((n,p)=>n+model.accessors[p.indices].count/3,0)};
 }
 const detailed=inspect('santa-sleigh'),compact=inspect('santa-sleigh-compact');
 assert.deepEqual(compact.materials,detailed.materials);
 assert.equal(compact.draws,8);
 assert.ok(compact.draws<detailed.draws&&compact.triangles<detailed.triangles/2);
});

test('the sleigh starts with a family drawing on later trips and relays cue and combo rewards',async()=>{
 const {Group,Scene}=await import('three');
 const {createSleighPatrol}=await import('../src/sleighPatrol.js');
 const {loadLog,saveLog,SLEIGH_LOG}=await import('../src/diveProgress.js');
 const original=loadLog(SLEIGH_LOG);
 saveLog({trips:2,shells:0},SLEIGH_LOG);
 const friends=[['christmas-sample-santa','Santa'],['artist','Mia'],['christmas-sample-elf','Pip']]
  .map(([id,name])=>({f:{id,name},group:new Group()}));
 let hud;const cues=[],awards=[],scene=new Scene(),vehicle=new Group();
 const flight=createSleighPatrol({vehicle,scene,aspect:1.5,residents:()=>friends,
  onChange:v=>{hud=v;},cue:k=>cues.push(k),onReward:n=>awards.push(n)});
 try{
  assert.equal(hud.name,'Mia');assert.equal(hud.quota,16);assert.ok(hud.stop);
  assert.ok(scene.getObjectsByProperty('name','Delivery star ring').some(o=>o.visible));
  const launch=vehicle.position.clone(),camera=flight.camera.clone(),orientation=vehicle.quaternion.clone();
  const probe=camera.clone();
  flight.previewDeparture(1.4,probe,()=>{
   assert.ok(vehicle.position.distanceTo(launch)>3);assert.ok(probe.position.distanceTo(camera.position)>2);
  });
  assert.ok(vehicle.position.equals(launch));assert.ok(vehicle.quaternion.equals(orientation));
  assert.ok(flight.camera.position.equals(camera.position));assert.deepEqual(cues,[]);assert.deepEqual(awards,[]);
  flight.guide();assert.equal(cues.at(-1),'beacon');flight.guide();
  flight.shoot();for(let i=0;i<45;i++)flight.update(1/60);
  assert.equal(hud.fed,0);assert.equal(cues.at(-1),'snack');assert.deepEqual(awards,[]);
  friends.forEach(a=>a.group.position.copy(vehicle.position));
  flight.update(1/60);flight.key(' ',true);
  for(let i=0;i<82;i++)flight.update(1/60);
  flight.key(' ',false);
  assert.equal(hud.fed,2);assert.equal(hud.name,'Santa');
  assert.deepEqual(awards,[3,4]);assert.equal(cues.filter(c=>c==='feed').length,2);
  assert.match(hud.message,/streak/i);
  flight.depart();assert.equal(hud.fed,0);assert.equal(hud.name,'Mia');assert.equal(hud.shells,7);
 }finally{flight.dispose();saveLog(original,SLEIGH_LOG);}
});

test('both drawn eyes are visible from directly ahead of the bear, reindeer and owl',async()=>{
 const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js');
 const {Raycaster,Texture,Vector3}=await import('three');
 const loader=new GLTFLoader().register(()=>({name:'headless_coat',loadTexture:()=>Promise.resolve(new Texture())}));
 for(const type of ['polarbear','reindeer','snowyowl']){
  const file=fs.readFileSync('public/models/'+type+'.glb');
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'');
  scene.updateMatrixWorld(true);
  const eyes=ALL_TYPES[type].eyes,visible=[[],[]];
  // Shoot horizontal sight lines through the actual brow, ears, snout and
  // coat in the exported stance. Read paper coordinates on the first hit.
  const ray=new Raycaster(new Vector3(3,1+eyes[0].y,0),new Vector3(-1,0,0));
  for(let mm=-420;mm<=420;mm+=8){
   ray.ray.origin.z=mm/1000;
   const hit=ray.intersectObject(scene,true)[0];
   if(!hit?.uv)continue;
   const part=hit.object.userData;
   if(!(part.paperParts?.includes('Body')||part.paperPart==='FacialDisc'))continue;
   const x=(hit.uv.x-.5)*3.3,y=(.5-hit.uv.y)*2.112;
   if(eyes.some(e=>((x-e.x)/e.rx)**2+((y-e.y)/e.ry)**2<1))visible[mm>0?1:0].push(mm);
  }
  assert.ok(visible.every(side=>side.length>=3),type+' shows both eyes from its forward axis');
  const center=side=>(side[0]+side.at(-1))/2;
  assert.ok(Math.abs(center(visible[0])+center(visible[1]))<32,type+' eyes flank its centerline');
 }
});

test('experienced sleigh pilots feed 20 times across four rounds before the workshop opens',async()=>{
 const {Group,Scene}=await import('three');
 const {createSleighPatrol}=await import('../src/sleighPatrol.js');
 const {loadLog,saveLog,SLEIGH_LOG}=await import('../src/diveProgress.js');
 const original=loadLog(SLEIGH_LOG),scene=new Scene(),vehicle=new Group();
 const friends=['Elf','Penguin','Owl'].map((name,i)=>{
  const group=new Group();group.position.set(i*4-4,0,i);return {f:{name},group};
 });
 const fed=[];let hud;
 saveLog({trips:4},SLEIGH_LOG);
 const patrol=createSleighPatrol({scene,vehicle,aspect:1.5,residents:()=>friends,onChange:v=>{hud=v;},greet:a=>fed.push(a)});
 try{
  for(let i=0;i<20;i++){
   assert.equal(hud.quota,20);assert.equal(hud.round,1+Math.floor(i/5));assert.equal(hud.phase,'feed');
   const friend=friends.find(a=>a.f.name===hud.name);
   vehicle.position.copy(friend.group.position);patrol.update(1/60);
   patrol.shoot();assert.equal(scene.getObjectByName('Candy cane treat').visible,true);
   for(let frame=0;frame<38;frame++)patrol.update(1/60);
   assert.equal(hud.fed,i+1);assert.equal(fed[i],friend);
   if(i%3===2)assert.equal(new Set(fed.slice(i-2)).size,3);
  }
  assert.equal(hud.phase,'return');
 }finally{patrol.dispose();saveLog(original,SLEIGH_LOG);}
});
