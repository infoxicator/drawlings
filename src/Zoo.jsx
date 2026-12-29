import {loadDrawings} from './loadDrawings.js';
import lionV2 from './lion-v2-clip.json' with {type:'json'};
import buffaloV2 from './buffalo-v2-clip.json' with {type:'json'};
import LEGACY_ZOO from './zoo-legacy-definitions.json' with {type:'json'};
import React from 'react';
import HabitatCanvas from './HabitatCanvas.jsx';
import * as THREE from 'three';
import {lightGraphics,useShadows} from './device.js';
import {PortraitControls} from './portraitControls.js';
import {createPetting,PET_DURATION} from './petting.js';
import {createArrival,EFFECT_TIME,REVEAL_TIME} from './arrival.js';
import {makeWalker,advanceWalker,stepFeet,walkBodyPose,groundHeight,resolveWalkerContacts,WALK,flightPose} from './zooMotion.js';
import {batchHabitat,prepareMeadowAnimal,startSafariHabitat} from './zooMeshes.js';
import {disposeZooDrawing,loadZooDrawing,poseZooWings,zooModelUrl} from './zooDrawingModel.js';
import {createModelCache,createReveal,prepareShaders,reconcileResidents,sizeRenderer,observeSceneSize} from './sceneResources.js';
import {createPatrol} from './patrol.js';
import {createSafariWorld,SAFARI_ANIMAL_BOUNDS} from './safariScenery.js';
import {courseHeight} from './safariCourse.js';
import {bindPatrolInput} from './patrolInput.js';

const sameCoat=(a,b)=>a.type===b.type&&a.artwork===b.artwork&&
 a.modelVersion===b.modelVersion&&a.templateLines===b.templateLines;
const studioFloor=()=>0;
export function createZoo(host,{preview=false,habitatPortrait=false,onReady,onError,onTap,onArrivalStarted}={}){
 const showHabitat=!preview||habitatPortrait;
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(preview?36:39,1,.1,100);
 camera.position.set(0,preview?1.5:7,preview?5.8:20);camera.lookAt(0,preview?1:1,0);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:preview,preserveDrawingBuffer:preview});renderer.setClearColor('#b8dbca',preview?0:1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NeutralToneMapping;host.appendChild(renderer.domElement);renderer.domElement.setAttribute('aria-label',preview?'3D preview of your animal':'Interactive 3D zoo');
 scene.add(new THREE.HemisphereLight(showHabitat?'#e5f2ff':'#fff5e4',showHabitat?'#c0ad90':'#c2b3a3',showHabitat?1.28:1.55));
 const sun=new THREE.DirectionalLight(showHabitat?'#fff1d6':'#ffebd0',showHabitat?2.16:2.05);sun.position.set(4,7,5);scene.add(sun);
 const rim=new THREE.DirectionalLight('#d4e8ff',1.55);rim.position.set(-4,4,-5);scene.add(rim);let sky;
 if(showHabitat){
  const skyCanvas=document.createElement('canvas');skyCanvas.width=4;skyCanvas.height=256;
  const ctx=skyCanvas.getContext('2d'),skyGradient=ctx.createLinearGradient(0,0,0,256);
  skyGradient.addColorStop(0,'#98c5d8');skyGradient.addColorStop(.32,'#d6e4d3');skyGradient.addColorStop(1,'#f1e4c9');
  ctx.fillStyle=skyGradient;ctx.fillRect(0,0,4,256);
  sky=new THREE.CanvasTexture(skyCanvas);sky.colorSpace=THREE.SRGBColorSpace;scene.background=sky;
  scene.fog=new THREE.Fog('#cadbcf',habitatPortrait?5.5:26,habitatPortrait?32:58);
  if(habitatPortrait){
   // Gentle reflected light keeps the child's colours legible as the camera orbits.
   const fill=new THREE.DirectionalLight('#fff3e3',1.15);
   fill.position.set(1,2,3);camera.add(fill);camera.add(fill.target);
   fill.target.position.set(0,0,-2);scene.add(camera);
  }
  sun.position.set(-9,15,7);
  if(useShadows()){
   renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
   renderer.shadowMap.autoUpdate=false;
   sun.castShadow=true;
   Object.assign(sun.shadow.camera,{left:-18,right:18,top:13,bottom:-13,near:.5,far:49});
   sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.setScalar(lightGraphics()?1024:2048);sun.shadow.normalBias=.018;sun.shadow.bias=-.00025;
  }
 }
 let disposed=false,version=0,animals=[],time=0,last=null,frame,paused=false,suspended=false,dirty=true,bounds=10,feeding=0,target=null;const effects=new Map(),pets=new Map(),seen=new Set();
 let safari=null,safariWorld=null,safariHabitat=null,carAsset=null,patrolRequest=0,preparing=false;
 const state={scene,camera,renderer,animals,ready:false,paused:false,petCount:0,feedCount:0,patrol:null};if(import.meta.env.DEV&&!preview)window.__littleZoo=state;
 const retainModel=createModelCache(),habitat=showHabitat?retainModel(zooModelUrl('zoo-habitat'),batchHabitat):null;
 // The meadow and its animals build their shaders one model at a time, then
 // join the picture a few meshes per frame behind the loading message.
 const reveal=createReveal();
 let building=Promise.resolve(),habitatPlaced=false,residentsPlaced=false;
 function buildShaders(model,isCurrent){
  if(preview)return;
  return building=building.catch(()=>{}).then(()=>prepareShaders(renderer,model,camera,isCurrent,{scene}));
 }
 function place(object){
  if(!preview&&!state.ready)reveal.add(object);
  scene.add(object);dirty=true;
 }
 function finishReveal(){
  if(habitatPlaced){habitatPlaced=false;state.habitatLoaded=true;if(renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;dirty=true;}
  if(residentsPlaced){residentsPlaced=false;state.ready=true;onReady?.();}
 }
 const habitatReady=habitat?.model.then(async model=>{
  await buildShaders(model,()=>!disposed);
  if(disposed)return;
  place(model);habitatPlaced=true;
  if(preview)finishReveal();
  return model;
 });
 habitatReady?.catch(e=>{if(!disposed)onError?.(e);});
 function resize(){if(preparing)return;const {width,height}=host.getBoundingClientRect();if(!width||!height)return;sizeRenderer(renderer,width,height);dirty=true;camera.aspect=width/height;camera.updateProjectionMatrix();bounds=Math.max(2,camera.aspect*6.8);safari?.resize(camera.aspect);}
 let controls,portraitType;
 const portraitCenter=new THREE.Vector3(),cameraTravel=new THREE.Vector3();
 if(preview){
  controls=new PortraitControls(camera,renderer.domElement);
  controls.enableDamping=true;controls.enablePan=false;controls.rotateSpeed=.62;
  controls.maxPolarAngle=Math.PI*.49;controls.minPolarAngle=.15;
  controls.minDistance=2.55;controls.maxDistance=6.8;
  renderer.domElement.style.touchAction='none';
 }
 function framePortrait(type,painted){
  if(!controls||portraitType===type)return;
  portraitType=type;
  const airborne=type==='eagle'||type==='butterfly';
  controls.target.set(0,type==='pangolin'?.54:airborne?1.06:.95,0);
  const angle=type==='butterfly'?1.19:airborne?.48:.20;
  const distance=(type==='eagle'?4.45:type==='butterfly'?4.45:3.85)*Math.max(1,1.42/camera.aspect);
  const direction=type==='butterfly'?[.92,.39]:airborne?[.70,.71]:painted?[.29,.96]:[.43,.90];
  camera.position.set(direction[0],Math.tan(angle),direction[1]).normalize().multiplyScalar(distance).add(controls.target);
  controls.update();
 }
 const shade=document.createElement('canvas');shade.width=shade.height=96;
 const context=shade.getContext('2d'),gradient=context.createRadialGradient(48,48,1,48,48,48);
 gradient.addColorStop(0,'rgba(46,36,31,.65)');gradient.addColorStop(.48,'rgba(46,36,31,.41)');gradient.addColorStop(1,'rgba(46,36,31,0)');
 context.fillStyle=gradient;context.fillRect(0,0,96,96);
 const shadowTexture=new THREE.CanvasTexture(shade);shadowTexture.colorSpace=THREE.SRGBColorSpace;
 const observer=observeSceneSize(host,resize);
 function disposeAnimal(a){
  a.shadow?.geometry.dispose();a.shadow?.material.dispose();
  a.soleShadows?.geometry.dispose();a.soleShadows?.material.dispose();a.soleShadows?.dispose();
  disposeZooDrawing(a);
 }
 async function setFish(list,{arrivalId}={}){
  if(disposed)return;
  const token=++version,isCurrent=()=>!disposed&&token===version;
  try{
   if(list.some(f=>f.artwork))await loadDrawings('zoo');
   if(!isCurrent())return;
   await reconcileResidents(list,animals,{
    record:a=>a.f,matches:sameCoat,dispose:disposeAnimal,isCurrent,concurrency:preview?Infinity:2,
    async build(f,i,previous){
     const prior=previous?.f.type===f.type?previous:null;
     const a=await loadZooDrawing(f,retainModel,isCurrent,{prepare:preview?undefined:model=>prepareMeadowAnimal(model,{compact:!renderer.shadowMap.enabled}),receiveShadow:showHabitat&&renderer.shadowMap.enabled});
     if(!a)return;
     const {model,fly,rig}=a;
     try{
      const group=a.group=new THREE.Group();group.add(model);
      if(prior){group.position.copy(prior.group.position);group.visible=prior.group.visible;}
      if(rig&&prior?.rig&&prior.f.modelVersion===f.modelVersion){
       rig.feet.forEach((foot,i)=>Object.assign(foot,{...prior.rig.feet[i],x:foot.x,y:foot.y,z:foot.z}));
      }
      let flightFrame;
      if(fly){
       flightFrame=new THREE.Group();flightFrame.position.y=1;
       group.add(flightFrame);flightFrame.add(model);model.position.y=-1;
      }
      if(!fly){const shadow=a.shadow=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,opacity:.43,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.25,.56,1);shadow.userData.contactShadow=true;group.add(shadow);}
      if(rig){
       const soleShadows=a.soleShadows=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,opacity:.56,depthWrite:false}),4);
       soleShadows.userData.contactShadow=true;soleShadows.frustumCulled=false;group.add(soleShadows);
      }
      const motion=prior?.motion||makeWalker(f.type,i,bounds);
      if(preview&&!prior&&!fly){
       Object.assign(motion,{x:habitatPortrait?-2.6:0,z:habitatPortrait?1.3:0,heading:0,rest:0});
       if(habitatPortrait)motion.destination={x:1.3,z:1.5};
      }
      await buildShaders(group,isCurrent);
      return Object.assign(a,{flightFrame,motion,effort:prior?.effort,
       phase:prior?.phase??i*2.399,fly,happy:prior?.happy??-100,born:prior?.born??null});
     }catch(e){disposeAnimal(a);throw e;}
    },
    commit(loaded){
     animals=loaded;state.animals=animals;dirty=true;
     if(preview&&animals.length)framePortrait(list[0].type,!!animals[0].texture);
     const ids=new Set(list.map(f=>f.id));
     for(const id of seen)if(!ids.has(id))seen.delete(id);
     for(const [id,e] of effects)if(!ids.has(id)){e.effect.dispose();effects.delete(id);}
     for(const [id,p] of pets)if(!ids.has(id)){p.effect.dispose();pets.delete(id);}
     loaded.forEach((a,i)=>{
      a.f=list[i];
      if(!preview&&a.f.id===arrivalId&&!seen.has(arrivalId)){
       seen.add(arrivalId);a.born=time;a.group.visible=false;
       const w=a.motion;
       // Give flyers their first orbit position before placing the cloud.
       if(a.fly)advanceWalker(w,1/60,{bounds});
       const height=a.fly?(a.f.type==='eagle'?3.65:2.25):groundHeight(w.x,w.z)+1.3;
       const effect=createArrival(scene,new THREE.Vector3(w.x,height,w.z),Math.random);
       effect.update(0,camera,1);
       effects.set(arrivalId,{effect,start:time});onArrivalStarted?.(arrivalId);
      }
      if(!a.group.parent)place(a.group);
     });
     safariWorld?.syncResidents(animals);
     residentsPlaced=true;if(!reveal.waiting)finishReveal();
    }
   });
  }catch(e){if(isCurrent())onError?.(e);}
 }
 const solePose=new THREE.Object3D();solePose.rotation.x=-Math.PI/2;
 const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
 function celebrate(animal){
  animal.happy=time;pets.get(animal.f.id)?.effect.dispose();
  pets.set(animal.f.id,{effect:createPetting(scene,animal,Math.random),start:time});
 }
 const input=preview?null:bindPatrolInput(renderer.domElement,()=>safari);
 // The last zoo picture stays up while the ride's shaders build.
 function stopPreparing(){if(!preparing)return;preparing=false;resize();}
 function endPatrol(){
  patrolRequest++;stopPreparing();input?.deactivate();safari?.dispose();safari=null;state.patrol=null;
  if(safariWorld){
   // The normal zoo resumes with its own positions and fresh foot placements.
   for(const animal of animals)animal.motion.lastFootPose=null;
   safariWorld=null;
  }
  if(safariHabitat){
   safariHabitat.dispose();safariHabitat=null;if(renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
  }
  carAsset?.release();carAsset=null;dirty=true;
 }
 async function startPatrol(onChange,onTrack,cue,onReward){
  if(preview||disposed||!state.ready)return false;
  endPatrol();const request=patrolRequest;
  carAsset=retainModel('/models/safari-car.glb?v=1');
  try{
   const [model,habitatModel]=await Promise.all([carAsset.model,habitatReady]);
   if(disposed||request!==patrolRequest)return false;
   safariWorld=createSafariWorld(shadowTexture,model);
   safariWorld.syncResidents(animals);
   safariHabitat=startSafariHabitat(habitatModel,scene.fog,sun);
   safari=createPatrol({scene,renderer,aspect:camera.aspect,safari:safariWorld,residents:()=>animals,
    onChange,onTrack,cue,onReward,celebrate});
   if(renderer.shadowMap.enabled)renderer.shadowMap.needsUpdate=true;
   const isCurrent=()=>!disposed&&request===patrolRequest;
   preparing=true;await prepareShaders(renderer,scene,safari.camera,isCurrent);
   if(!isCurrent())return false;
   stopPreparing();state.patrol=safari;input.activate();return true;
  }catch(error){
   if(disposed||request!==patrolRequest)return false;
   endPatrol();throw error;
  }
 }
 function tap(e){if(safari)return;const box=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-box.left)/box.width*2-1,-(e.clientY-box.top)/box.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(animals.filter(a=>a.group.visible).map(a=>a.group),true).find(h=>!h.object.userData.contactShadow);if(hit){const a=animals.find(a=>a.f.id===hit.object.userData.animalId);if(a){state.petCount++;celebrate(a);}}else{target=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());if(target){target.x=THREE.MathUtils.clamp(target.x,-bounds,bounds);target.z=THREE.MathUtils.clamp(target.z,-2,3);feeding=time+8;}}paused=false;state.paused=false;onTap?.();}
 if(!preview)renderer.domElement.addEventListener('click',tap);
 function animate(now){
  frame=requestAnimationFrame(animate);
  if(preparing){last=null;return;}
  const idle=paused||suspended,orbiting=controls?.update();
  if(idle&&!dirty&&!orbiting&&!reveal.waiting){last=null;return;}
  if(reveal.step())finishReveal();
  const dt=idle?0:last===null?1/60:Math.max(0,Math.min((now-last)/1000,.05));
  last=idle?null:now;time+=dt;dirty=false;
  const visibleAnimals=animals.filter(a=>{
   if(a.born!==null&&time-a.born>=REVEAL_TIME)a.group.visible=true;
   return a.group.visible;
  });
  const neighbors=visibleAnimals.map(a=>safariWorld?.motionFor(a)??a.motion),walkBounds=safari?SAFARI_ANIMAL_BOUNDS:bounds;
  const heightAt=safari?courseHeight:!preview||habitatPortrait?groundHeight:studioFloor;
  for(const [index,a] of visibleAnimals.entries()){
   const w=neighbors[index];
   const scale=preview?1:Math.min(1,walkBounds/6)*({elephant:1.35,rhino:1.25,buffalo:1.2,lion:1.15,zebra:1.15,pangolin:.95,eagle:1.05,butterfly:.65}[a.f.type]||1);
   w.scale=scale;
   const snack=safari?.baitFor(a);
   if(!preview||habitatPortrait&&!a.fly)advanceWalker(w,dt,{bounds:walkBounds,scale,feed:snack??(!safari&&feeding>time&&target?{x:target.x+Math.sin(a.phase)*2.6,z:target.z+Math.cos(a.phase)*2}:null),neighbors});
   else if(!a.fly){
    a.motion.speed=WALK[a.f.type].speed*.86;
    a.motion.x+=a.motion.speed*dt;
   }
  }
  if(!preview&&dt)resolveWalkerContacts(neighbors,walkBounds);
  for(const [index,a] of visibleAnimals.entries()){
   const w=neighbors[index],scale=w.scale;
   const arrival=a.born===null?1:THREE.MathUtils.lerp(.65,1,THREE.MathUtils.smoothstep(time-a.born,REVEAL_TIME,REVEAL_TIME+.45));
   a.group.scale.setScalar(scale*arrival);
   const type=a.f.type,profile=WALK[type],clock=time+a.phase;
   const inMeadow=!preview||habitatPortrait;
   const floor=heightAt(w.x,w.z);
   const pose=a.fly?flightPose(type,time,a.phase):null;
   const physicalScale=scale*arrival;
   const heading=inMeadow?w.heading:0;
   a.group.rotation.y=preview&&a.fly?0:heading;
   a.group.position.set(inMeadow&&!(a.fly&&preview)?w.x:0,
    a.fly?(preview?0:(type==='eagle'?3.65:2.25))+pose.height*scale:floor,
    inMeadow&&!(a.fly&&preview)?w.z:0);
   let walkNod=0;
   if(a.rig&&arrival>.05){
    const offsets=stepFeet(w,a.rig.feet,dt,physicalScale,floor,heightAt);
    a.effort=THREE.MathUtils.damp(a.effort||0,w.gaitDrive||0,6,dt);
    const body=walkBodyPose(type,w.cycle,a.effort,a.rig.wheelbase);
    const sway=body.sway;
    walkNod=body.nod-body.pitch;
    offsets.forEach(v=>v.z-=sway);
    const ceiling=a.rig.supportHeight(offsets,body.pitch);
    const desired=-a.rig.restDrop-a.effort*a.rig.walkCompression+body.height;
    const bodyHeight=Math.min(ceiling,desired);
    a.group.position.x+=Math.sin(heading)*sway*physicalScale;
    a.group.position.z+=Math.cos(heading)*sway*physicalScale;
    a.group.position.y+=bodyHeight*physicalScale;
    offsets.forEach(v=>v.y-=bodyHeight);
    a.rig.update(offsets,body.pitch);
    const soleSize={elephant:.46,rhino:.41,buffalo:.30,zebra:.24,lion:.32,pangolin:.20}[type];
    offsets.forEach((offset,i)=>{
     const foot=a.rig.feet[i],lift=(foot.lift||0)/physicalScale;
     const size=soleSize*Math.max(.36,1-lift*5);
     solePose.position.set(foot.x+offset.x+.028,offset.y-lift+.014,foot.z+offset.z);
     solePose.scale.set(size*1.2,size,1);solePose.updateMatrix();
     a.soleShadows.setMatrixAt(i,solePose.matrix);
    });
    a.soleShadows.instanceMatrix.needsUpdate=true;
    if(preview&&habitatPortrait){
     portraitCenter.set(w.x,type==='pangolin'?.54:.95,w.z);
     cameraTravel.subVectors(portraitCenter,controls.target);
     camera.position.add(cameraTravel);controls.target.copy(portraitCenter);
    }
   }
   const gait=w.cycle*2*Math.PI,weight=a.effort||0;
   if(a.shadow){a.shadow.position.y=(floor-a.group.position.y)/Math.max(.001,physicalScale)+.01;a.shadow.material.opacity=(preview?.42:.52)*arrival;}
   if(a.head){
    const greeting=Math.max(0,1-(time-a.happy)/2);
    const grazing=!a.fly&&w.feeding&&w.speed<profile.speed*.43;
    const pitch=(grazing?-.25:0)+.023*(1-weight)*Math.sin(clock*1.6)+greeting*.11;
    a.lookPitch=THREE.MathUtils.damp(a.lookPitch||0,pitch,4,dt);
    a.head.rotation.z=a.lookPitch+walkNod;
    a.head.rotation.y=.065*(1-weight*.8)*Math.sin(clock*.84)+greeting*.19
     +(type==='pangolin'?.048*weight*Math.sin(gait-.8):0);
   }
   if(a.trunk)a.trunk.rotation.z=.07*(1-weight)*Math.sin(clock*1.15)+.13*weight*Math.sin(gait-.85)+Math.max(0,1-(time-a.happy)/2)*.15;
   if(a.tail){
    a.tail.rotation.y=(type==='pangolin'?.09:.19)*(1-weight)*Math.sin(clock*1.9)
     +(profile.tailSwing||0)*weight*Math.sin(gait-.92);
    a.tail.rotation.z=pose?.tail??.033*(1-weight)*Math.cos(clock*1.42);
   }
   if(pose){
    a.flightFrame.rotation.x=preview?(type==='eagle'?-.11:-.16):w.bank||0;
    a.flightFrame.rotation.z=pose.pitch;
    poseZooWings(a,pose,type);
   }
  }
  if(dt)safari?.update(dt);
  safariHabitat?.update(time);
  const currentCamera=safari?.camera??camera;
  for(const [id,e] of effects){
   const age=time-e.start;
   if(age>=EFFECT_TIME){e.effect.dispose();effects.delete(id);}
   else e.effect.update(age,currentCamera,1);
  }
  for(const [id,p] of pets){const a=animals.find(a=>a.f.id===id);if(!a||time-p.start>PET_DURATION){p.effect.dispose();pets.delete(id);}else p.effect.update(time-p.start,a);}
  renderer.render(scene,currentCamera);state.time=time;
 }
 frame=requestAnimationFrame(animate);
 return {
  setFish,state,startPatrol,endPatrol,
  setPaused(value){paused=value;state.paused=value;last=null;},
  setSuspended(value){suspended=value;last=null;},
  feed(){feeding=time+8;target=new THREE.Vector3(0,0,2);state.feedCount++;},
  capture(){renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');},
  dispose(){
   if(disposed)return;
   disposed=true;version++;cancelAnimationFrame(frame);observer.disconnect();controls?.dispose();
   if(import.meta.env.DEV&&window.__littleZoo===state)delete window.__littleZoo;
   endPatrol();input?.dispose();shadowTexture.dispose();sky?.dispose();sun.shadow.dispose();
   renderer.domElement.removeEventListener('click',tap);
   animals.forEach(disposeAnimal);animals=[];state.animals=animals;
   effects.forEach(e=>e.effect.dispose());effects.clear();pets.forEach(e=>e.effect.dispose());pets.clear();
   habitat?.release();scene.clear();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
  }
 };
}
export default function Zoo(props){return <HabitatCanvas createScene={createZoo} {...props}/>;}

export function savedZooOutline(fish){
 if(!fish.artwork)return;
 if((fish.modelVersion??1)===1)return LEGACY_ZOO[fish.type];
 if(fish.modelVersion===2&&fish.type==='lion')return lionV2;
 if(fish.modelVersion===2&&fish.type==='buffalo')return buffaloV2;
}
