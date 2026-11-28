import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {colourZooPanels} from './zooDrawing.js';
import {cleanTemplateTexture} from './textureCleanup.js';
import {createPetting,PET_DURATION} from './petting.js';
import {createArrival,EFFECT_TIME} from './arrival.js';
import {makeWalker,advanceWalker,stepFeet,walkBodyPose,groundHeight,resolveWalkerContacts,WALK,flightPose} from './zooMotion.js';
import {batchHabitat,resizeMeadowCoats,startSafariHabitat} from './zooMeshes.js';
import {createLandRig,rigLegacyLegs} from './zooRig.js';
import {createModelCache,reconcileResidents,sizeRenderer} from './sceneResources.js';
import {createPatrol} from './patrol.js';
import {createSafariWorld,SAFARI_ANIMAL_BOUNDS} from './safariScenery.js';
import {courseHeight} from './safariCourse.js';
import {bindPatrolInput} from './patrolInput.js';

const modelUrl=name=>{
 const revision=name.includes('/')||name==='zoo-habitat'?'zoo-walking-joints-7':'zoo-contours-12';
 return `/models/${name}.glb?v=${revision}`;
};
const sameCoat=(a,b)=>a.type===b.type&&a.artwork===b.artwork&&
 a.modelVersion===b.modelVersion&&a.templateLines===b.templateLines;
const studioFloor=()=>0;
const colours={zebra:'#eee9db',lion:'#e4ae54',pangolin:'#a37a50',elephant:'#a7b5b1',buffalo:'#716553',rhino:'#a7a89a',butterfly:'#e69ac7',eagle:'#668dca'};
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
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  sun.position.set(-9,15,7);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-18,right:18,top:13,bottom:-13,near:.5,far:49});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.018;sun.shadow.bias=-.00025;
 }
 let disposed=false,version=0,animals=[],time=0,last=null,frame,paused=false,suspended=false,dirty=true,bounds=10,feeding=0,target=null;const effects=new Map(),pets=new Map(),seen=new Set();
 let safari=null,safariWorld=null,safariHabitat=null,carAsset=null,patrolRequest=0;
 const state={scene,camera,renderer,animals,ready:false,paused:false,petCount:0,feedCount:0,patrol:null};if(import.meta.env.DEV&&!preview)window.__littleZoo=state;
 const retainModel=createModelCache(),habitat=showHabitat?retainModel(modelUrl('zoo-habitat'),batchHabitat):null;
 habitat?.model.then(model=>{
  if(disposed)return;
  scene.add(model);renderer.shadowMap.needsUpdate=true;state.habitatLoaded=true;dirty=true;
 }).catch(e=>{if(!disposed)onError?.(e);});
 function resize(){const {width,height}=host.getBoundingClientRect();if(!width||!height)return;sizeRenderer(renderer,width,height);dirty=true;camera.aspect=width/height;camera.updateProjectionMatrix();bounds=Math.max(2,camera.aspect*6.8);safari?.resize(camera.aspect);}
 let controls,portraitType;
 const portraitCenter=new THREE.Vector3(),cameraTravel=new THREE.Vector3();
 if(preview){
  controls=new OrbitControls(camera,renderer.domElement);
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
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 function disposeAnimal(a){
  a.group?.removeFromParent();
  a.materials.forEach(m=>m.dispose());a.texture?.dispose();
  a.model?.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();if(o.userData.generatedLeg)o.geometry.dispose();});
  a.shadow?.geometry.dispose();a.shadow?.material.dispose();
  a.soleShadows?.geometry.dispose();a.soleShadows?.material.dispose();a.soleShadows?.dispose();
  a.modelAsset.release();
 }
 async function setFish(list,{arrivalId}={}){
  if(disposed)return;
  const token=++version,isCurrent=()=>!disposed&&token===version;
  try{
   await reconcileResidents(list,animals,{
    record:a=>a.f,matches:sameCoat,dispose:disposeAnimal,isCurrent,
    async build(f,i,previous){
     const prior=previous?.f.type===f.type?previous:null;
     const legacy=!!f.artwork&&(f.modelVersion??1)===1;
     const previousSheet=f.artwork&&f.modelVersion===2&&['buffalo','lion'].includes(f.type);
     const name=legacy?`zoo-v1/${f.type}`:previousSheet?`zoo-v2/${f.type}`:f.type;
     const modelAsset=retainModel(modelUrl(name),preview?undefined:resizeMeadowCoats);
     const a={f,modelAsset,materials:[]};
     try{
      const source=await modelAsset.model;
      if(!isCurrent()){modelAsset.release();return;}
      if(f.artwork){
       const img=new Image();img.src=f.artwork;await img.decode();
       if(!isCurrent()){modelAsset.release();return;}
       const layout=source.getObjectByName('Animal_'+f.type)?.userData.drawingPanels;
       const sheet=layout?colourZooPanels(img,f.type,JSON.parse(layout)):
        legacy&&f.templateLines!==false?cleanTemplateTexture(img,f.type,'zoo-v1'):img;
       a.texture=new THREE.CanvasTexture(sheet);const texture=a.texture;texture.channel=layout?2:legacy?0:1;
       texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
      }
      const model=a.model=legacy?source.clone(true):cloneRig(source),legs=[],wings=[],wrists=[];let head,tail,trunk;
      model.traverse(o=>{
       if(o.name.startsWith('LookHead'))head=o;
       if(o.name.startsWith('TrunkTip'))trunk=o;
       if(o.name.startsWith('TailBase'))tail=o;
       if(o.name.startsWith('FlightWrist_'))wrists.push(o);
       if(o.name.startsWith('Wing_'))wings.push(o);
       if(legacy&&o.isMesh&&o.name.startsWith('Leg'))legs.push(o);
       if(!o.isMesh)return;
       o.receiveShadow=showHabitat;o.userData.animalId=f.id;
       const painted=o.name.startsWith('Paint_')||o.name.startsWith('Mapped_')||legacy&&o.name.startsWith('Leg');
       if(painted&&(a.texture||legacy)){
        const material=o.material.clone();a.materials.push(material);o.material=material;
        if(a.texture){material.color.set('white');material.map=a.texture;}else material.color.set(colours[f.type]);
       }
      });
      const group=a.group=new THREE.Group();group.add(model);if(prior)group.position.copy(prior.group.position);
      const fly=['eagle','butterfly'].includes(f.type);
      if(legacy&&!fly)rigLegacyLegs(model,f.type,legs);
      const rig=fly?null:createLandRig(model,f.type);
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
      return Object.assign(a,{rig,flightFrame,motion,effort:prior?.effort,wings,wrists,head,tail,trunk,legacy,
       phase:prior?.phase??i*2.399,fly,happy:prior?.happy??-100,born:prior?.born??time,newborn:prior?.newborn??false});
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
      a.f=list[i];if(!a.group.parent)scene.add(a.group);
      if(a.f.id!==arrivalId||seen.has(arrivalId))return;
      seen.add(arrivalId);a.newborn=true;a.born=time;
      const effect=createArrival(scene,new THREE.Vector3(0,1.3,2),Math.random);
      effects.set(arrivalId,{effect,start:time});onArrivalStarted?.(arrivalId);
     });
     safariWorld?.syncResidents(animals);
     state.ready=true;onReady?.();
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
 function endPatrol(){
  patrolRequest++;input?.deactivate();safari?.dispose();safari=null;state.patrol=null;
  if(safariWorld){
   // The normal zoo resumes with its own positions and fresh foot placements.
   for(const animal of animals)animal.motion.lastFootPose=null;
   safariWorld=null;
  }
  if(safariHabitat){
   safariHabitat.dispose();safariHabitat=null;renderer.shadowMap.needsUpdate=true;
  }
  carAsset?.release();carAsset=null;dirty=true;
 }
 async function startPatrol(onChange,onTrack,cue,onReward){
  if(preview||disposed||!state.ready)return false;
  endPatrol();const request=patrolRequest;
  carAsset=retainModel('/models/safari-car.glb?v=1');
  try{
   const [model,habitatModel]=await Promise.all([carAsset.model,habitat.model]);
   if(disposed||request!==patrolRequest)return false;
   safariWorld=createSafariWorld(shadowTexture,model);
   safariWorld.syncResidents(animals);
   safariHabitat=startSafariHabitat(habitatModel,scene.fog,sun);
   safari=createPatrol({scene,renderer,aspect:camera.aspect,safari:safariWorld,residents:()=>animals,
    onChange,onTrack,cue,onReward,celebrate});
   renderer.shadowMap.needsUpdate=true;state.patrol=safari;input.activate();return true;
  }catch(error){
   if(disposed||request!==patrolRequest)return false;
   endPatrol();throw error;
  }
 }
 function tap(e){if(safari)return;const box=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-box.left)/box.width*2-1,-(e.clientY-box.top)/box.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(animals.map(a=>a.group),true).find(h=>!h.object.userData.contactShadow);if(hit){const a=animals.find(a=>a.f.id===hit.object.userData.animalId);if(a){state.petCount++;celebrate(a);}}else{target=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());if(target){target.x=THREE.MathUtils.clamp(target.x,-bounds,bounds);target.z=THREE.MathUtils.clamp(target.z,-2,3);feeding=time+8;}}paused=false;state.paused=false;onTap?.();}
 if(!preview)renderer.domElement.addEventListener('click',tap);
 function animate(now){
  frame=requestAnimationFrame(animate);
  const idle=paused||suspended,orbiting=controls?.update();
  if(idle&&!dirty&&!orbiting){last=null;return;}
  const dt=idle?0:last===null?1/60:Math.max(0,Math.min((now-last)/1000,.05));
  last=idle?null:now;time+=dt;dirty=false;
  const neighbors=animals.map(a=>safariWorld?.motionFor(a)??a.motion),walkBounds=safari?SAFARI_ANIMAL_BOUNDS:bounds;
  const heightAt=safari?courseHeight:!preview||habitatPortrait?groundHeight:studioFloor;
  for(const [index,a] of animals.entries()){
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
  for(const [index,a] of animals.entries()){
   const w=neighbors[index],scale=w.scale,age=time-a.born,arrival=a.newborn?THREE.MathUtils.smoothstep(age,0,1.5):1;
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
    for(const wing of a.wings){
     const sign=wing.userData.flapSide||1;
     if(a.legacy)wing.rotation.y=sign*pose.shoulder;
     else{
      wing.rotation.x=-sign*pose.shoulder;
      if(type==='butterfly'&&wing.name.includes('Lower'))wing.rotation.x*=.90;
     }
    }
    for(const wrist of a.wrists){
     const sign=wrist.userData.flapSide;
     wrist.rotation.x=-sign*pose.wrist;wrist.rotation.y=-sign*pose.sweep;
    }
   }
  }
  if(dt)safari?.update(dt);
  safariHabitat?.update(time);
  const currentCamera=safari?.camera??camera;
  for(const [id,e] of effects){e.effect.update(time-e.start,currentCamera,1);if(time-e.start>EFFECT_TIME){e.effect.dispose();effects.delete(id);}}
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
export default function Zoo({fish,animal,preview=false,habitatPortrait=false,paused=false,suspended=false,feedSignal=0,controlRef,onReady,onTap,arrivalId,onArrivalStarted}){
 const list=fish||animal,host=useRef(),engine=useRef(),callbacks=useRef(),[error,setError]=useState(''),[ready,setReady]=useState(false);callbacks.current={onReady,onTap,onArrivalStarted};
 useEffect(()=>{try{engine.current=createZoo(host.current,{preview,habitatPortrait,onReady:()=>{setReady(true);callbacks.current.onReady?.();},onTap:()=>callbacks.current.onTap?.(),onArrivalStarted:id=>callbacks.current.onArrivalStarted?.(id),onError:e=>{console.error(e);setError('The zoo could not load. Please refresh and try again.');}});if(controlRef)controlRef.current=engine.current;}catch(e){setError('Your browser could not start 3D. Please enable WebGL.');}return()=>{engine.current?.dispose();if(controlRef?.current===engine.current)controlRef.current=null;engine.current=null;};},[preview,habitatPortrait]);
 useEffect(()=>{engine.current?.setFish(list,{arrivalId});},[list,arrivalId,preview,habitatPortrait]);useEffect(()=>engine.current?.setPaused(paused),[paused,preview,habitatPortrait]);useEffect(()=>engine.current?.setSuspended(suspended),[suspended,preview,habitatPortrait]);useEffect(()=>{if(feedSignal)engine.current?.feed();},[feedSignal,preview,habitatPortrait]);
 return <div ref={host} className={`ocean-canvas ${preview?'fish-preview':''}`} data-ready={ready} data-animal-count={list.length}>{!ready&&!error&&<div className="ocean-loading">Waking up the zoo…</div>}{error&&<div className="ocean-loading error" role="alert">{error}</div>}</div>;
}
