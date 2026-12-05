import {clone as cloneRig} from 'three/addons/utils/SkeletonUtils.js';
import {initChristmasMotion,animateChristmasFriend} from './christmasMotion.js';
import {loadDrawings} from './loadDrawings.js';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {PortraitControls} from './portraitControls.js';
import {createModelCache,reconcileResidents,sizeRenderer,observeSceneSize} from './sceneResources.js';
import {ALL_TYPES} from './artCatalogue.js';
import {createPetting,PET_DURATION} from './petting.js';
import {createArrival,EFFECT_TIME,REVEAL_TIME} from './arrival.js';
import {bindPatrolInput} from './patrolInput.js';
import {winterQuality,winterDevice,winterPixelBudget,useWinterVertexLight} from './christmasQuality.js';
import {winterSnapshot} from './winterSnapshot.js';
import {winterBackdrop} from './winterBackdrop.js';
import {winterLandscape,PATROL_STOPS} from './winterLandscape.js';

const departureSeconds=[0,.18,.45,.65,.85,1.4,2.65];
// Perspective-camera distances that contain each animated limb envelope at
// a 36-degree vertical field of view, including top-down and reverse orbits.
const portraitDistance={snowyowl:6.25,polarbear:5.55,reindeer:4.9};
const patrolGuests=[
 {type:'elf',name:'Workshop elf',x:-4.7,z:-2.6,arm:'RightArm'},
 {type:'snowman',name:'Snowman',x:7.8,z:3.4,arm:'RightArm'},
 {type:'penguin',name:'Holiday penguin',x:-9,z:5,arm:'Wing_Right'},
];
const positions=[[-2.4,1.8],[2.35,-1.15],[-5.2,-1.4],[.1,.4],[3.6,2.4],[5.75,.4],[-4.8,2.4],[-1.6,-2.5]];
const sameArt=(a,b)=>a.type===b.type&&a.artwork===b.artwork;
function contactMap(){
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,1,32,32,31);g.addColorStop(0,'#4148709c');g.addColorStop(.55,'#41487053');g.addColorStop(1,'#41487000');
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new T.CanvasTexture(c);
}
// The compact GLB retains its eight editable paint materials. In software
// flight they use the same vertex lighting, so one indexed draw can carry
// their exact base colours along with the original positions and normals.
function batchSleighPaint(model){
 const parts=[];
 model.updateMatrixWorld(true);model.traverse(o=>{if(o.isMesh)parts.push(o);});
 if(!parts.length||parts.some(p=>p.material.map||p.material.transparent||p.material.emissive?.getHex()))return;
 const inverse=model.matrixWorld.clone().invert(),transform=new T.Matrix4();
 const pieces=parts.map(part=>{
  const geometry=part.geometry.clone().applyMatrix4(transform.multiplyMatrices(inverse,part.matrixWorld));
  const colors=new Float32Array(geometry.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)part.material.color.toArray(colors,i);
  geometry.setAttribute('color',new T.BufferAttribute(colors,3));return geometry;
 });
 const geometry=mergeGeometries(pieces);pieces.forEach(g=>g.dispose());
 if(!geometry)return;
 const materials=new Set(),geometries=new Set();
 for(const part of parts){materials.add(part.material);geometries.add(part.geometry);part.removeFromParent();}
 for(const m of materials)m.dispose();
 for(const g of geometries)g.dispose();
 const hull=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true}));
 hull.name='Carved sleigh';model.add(hull);
}
// A closed coat has no visible inside faces. Keep movable and morphing panels
// separate; rigid panels share the same atlas and can draw together.
function batchRigidPanels(animal){
 if(animal.batchGeometries)return;
 animal.batchGeometries=[];
 const root=animal.model.getObjectByName('Animal_'+animal.f.type);
 if(!root)return;
 const groups=new Map();
 for(const part of root.children){
  if(!part.isMesh||part.children.length||part.isSkinnedMesh||part.userData.joint||part.morphTargetInfluences?.length)continue;
  if(!groups.has(part.material))groups.set(part.material,[]);
  groups.get(part.material).push(part);
 }
 for(const [material,parts] of groups){
  if(parts.length<2)continue;
  const pieces=parts.map(part=>{part.updateMatrix();return part.geometry.clone().applyMatrix4(part.matrix);});
  const geometry=mergeGeometries(pieces,true);pieces.forEach(piece=>piece.dispose());
  if(!geometry)continue;
  const batch=new T.Mesh(geometry,material);batch.userData.friend=animal.f.id;
  batch.userData.paperGroups=parts.map(part=>part.userData.paperParts||[part.userData.paperPart]);
  batch.name='Rigid coat panels of '+animal.f.type;animal.batchGeometries.push(geometry);
  root.remove(...parts);root.add(batch);
 }
 animal.model.traverse(part=>{
  if(!part.isMesh)return;
  const material=part.material;
  if(material.side===T.DoubleSide){material.side=T.FrontSide;material.needsUpdate=true;}
  // Factory coats are seen from a moving camera in the village. Select the
  // nearest mip level and keep bilinear filtering within it. Preserve the
  // full atlas and filtering of every child's artwork and inspector.
  const map=material.map;
  if(!animal.f.artwork&&map&&map.minFilter!==T.LinearMipmapNearestFilter){
   map.minFilter=T.LinearMipmapNearestFilter;map.needsUpdate=true;
  }
 });
}
export function createChristmasScene(host,{preview,habitatPortrait=false,onReady,onError,onTap,onArrivalStarted,onPreparation,onContextChange}){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(preview?36:39,1,.08,135);
 const device=winterDevice();
 // An anonymous TV driver cannot drop canvas MSAA once the context exists.
 // Carry its measured budget into the next portrait or village on this page.
 const quality=winterQuality(device.software,device.tier,tier=>{if(!device.identified)device.tier=tier;});
 const renderer=new T.WebGLRenderer({antialias:device.identified&&!device.software,alpha:preview});renderer.setClearColor('#e4eff8',preview?0:1);
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NeutralToneMapping;
 const canvas=renderer.domElement;host.appendChild(canvas);canvas.setAttribute('aria-label',preview?'3D preview of your Christmas friend':'Interactive 3D North Pole');
 // A newly visible SwiftShader canvas can make the browser compositor wait
 // synchronously for the entire first coat upload. Present it once the GPU
 // has completed that draw. The family sees the loader until then.
 let preparingPortrait=!!preview&&!habitatPortrait&&device.software,portraitFence=null;
 if(preparingPortrait)canvas.style.visibility='hidden';
 scene.add(new T.HemisphereLight('#f2f4ff','#dacede',1.8));
 const sun=new T.DirectionalLight('#fff0d2',2);sun.position.set(-5,8,6);scene.add(sun);
 const rim=new T.DirectionalLight('#cbdfff',1.2);rim.position.set(3,5,-6);scene.add(rim);
 const controls=preview?new PortraitControls(camera,canvas):null;
 let manualOrbit=false;
 const rememberOrbit=()=>{manualOrbit=true;};
 controls?.addEventListener('start',rememberOrbit);
 function orbitKey(event){
  if(!controls||event.altKey||event.ctrlKey||event.metaKey)return;
  const offset=camera.position.clone().sub(controls.target),pose=new T.Spherical().setFromVector3(offset);
  switch(event.key){
   case 'ArrowLeft':pose.theta-=Math.PI/12;break;
   case 'ArrowRight':pose.theta+=Math.PI/12;break;
   case 'ArrowUp':pose.phi-=Math.PI/18;break;
   case 'ArrowDown':pose.phi+=Math.PI/18;break;
   case '+':case '=':pose.radius/=1.15;break;
   case '-':pose.radius*=1.15;break;
   default:return;
  }
  event.preventDefault();
  rememberOrbit();
  pose.phi=T.MathUtils.clamp(pose.phi,.08,controls.maxPolarAngle);
  pose.radius=T.MathUtils.clamp(pose.radius,controls.minDistance,controls.maxDistance);
  camera.position.setFromSpherical(pose).add(controls.target);controls.update();dirty=true;
 }
 if(controls){
  canvas.tabIndex=0;canvas.setAttribute('aria-description','Use arrow keys to turn your friend. Use plus and minus to zoom.');
  canvas.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight ArrowUp ArrowDown + -');
  canvas.addEventListener('keydown',orbitKey);
  controls.enableDamping=true;controls.enablePan=false;controls.minDistance=2.8;controls.maxDistance=8;controls.maxPolarAngle=Math.PI*.61;canvas.style.touchAction='none';}
 if(!preview)scene.fog=new T.FogExp2('#c4c7df',.021);
 const winter=preview?null:winterLandscape(scene);
 if(!preview&&!device.software)onPreparation?.(false);
 winter?.setQuality(quality.tier);if(quality.tier===2)useWinterVertexLight(scene);
 let backdrop;
 function selectTier(){
  host.dataset.winterQuality=quality.tier;
  if(quality.tier===2&&winter&&!backdrop)backdrop=winterBackdrop(scene,winter.root,renderer);
 }
 selectTier();
 const retain=createModelCache(),shadowMap=contactMap(),shadowGeo=new T.PlaneGeometry(1,1);
 const shadowMat=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false});
 const state={scene,camera,renderer,animals:[],patrol:null,ready:false,paused:false,feedCount:0,petCount:0};
 if(import.meta.env.DEV&&!preview)window.__littleChristmas=state;
 let dead=false,revision=0,ticket=0,hangar=null,flightEvents=null,frame,last,time=0,suspended=false,dirty=true,gatherUntil=0,portrait=null;
 const target=new T.Vector3(),effects=new Set(),visitors=[],visitorAssets=[];
 let boarding=null,firstVillageFrame=false,picture=null;
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let background=document.hidden,lost=false;
 const input=preview?null:bindPatrolInput(canvas,()=>boarding||background||lost?null:state.patrol);
 function updateMotion(){
  state.reducedMotion=motion.matches;winter?.setMotion(motion.matches);
  if(controls)controls.enableDamping=!motion.matches;
  dirty=true;
 }
 function releasePicture(){picture?.reject(Error('The picture was interrupted.'));picture=null;}
 function suspendAnimation(){
  releasePicture();
  cancelAnimationFrame(frame);frame=null;last=undefined;
  input?.reset();state.patrol?.setSnackHeld(false);
 }
 function resumeAnimation(){
  if(!dead&&!lost&&!background&&frame==null){last=undefined;dirty=true;frame=requestAnimationFrame(animate);}
 }
 function visibility(){
  if(document.hidden)suspendAnimation();
  background=document.hidden;
  if(!background)resumeAnimation();
 }
 function contextLost(event){
  event.preventDefault();suspendAnimation();lost=true;portraitFence=null;host.dataset.contextLost='true';onContextChange?.(true);
 }
 function contextRestored(){
  lost=false;delete host.dataset.contextLost;onContextChange?.(false);
  if(hangar){hangar.sync=null;hangar.step=0;}
  if(boarding){boarding.sync=null;boarding.paints=0;}
  backdrop?.invalidate();resize();resumeAnimation();
 }
 document.addEventListener('visibilitychange',visibility);
 canvas.addEventListener('webglcontextlost',contextLost);
 canvas.addEventListener('webglcontextrestored',contextRestored);
 motion.addEventListener('change',updateMotion);updateMotion();
 function frameCamera(){
  if(preview){
   if(manualOrbit)return;
   const owl=portrait==='snowyowl';
   // Leave room for the full wingbeat and for the walkers' foreshortened
   // legs when the child turns through the rear three-quarter view.
   const distance=(portraitDistance[portrait]??3.75)*Math.max(1,1.36/camera.aspect);
   controls.target.set(0,.99,0);
   // The owl's breast sits underneath its unfolded wings. A shallower
   // three-quarter view shows both the upper wing ink and the body drawing.
   const viewX=owl ? 1.1 : portraitDistance[portrait] ? .54 : .24;
   camera.position.set(viewX,owl?.42:.16,1).normalize().multiplyScalar(distance).add(controls.target);controls.update();
  }else{
   const z=Math.max(13.7,12/camera.aspect);
   camera.position.set(.6,4.1,z);camera.lookAt(0,1.85,-1.2);
  }
 }
 // On compact devices the village and patrol share a display framebuffer.
 // CSS sizes the village and the camera supplies its actual projection.
 // Keep the warmed allocation when the stage expands to the screen.
 function sizeView(width,height){
  const budget=winterPixelBudget(quality.tier,preview);
  if(preview||quality.tier!==2){sizeRenderer(renderer,width,height,budget);return;}
  const aspect=window.innerWidth/window.innerHeight,area=Math.min(budget,width*height*(window.devicePixelRatio||1)**2);
  const w=Math.max(1,Math.floor(Math.sqrt(area*aspect))),h=Math.max(1,Math.floor(Math.sqrt(area/aspect)));
  if(w!==canvas.width||h!==canvas.height)renderer.setDrawingBufferSize(w,h,1);
 }
 let hostWidth,hostHeight;
 function resize(){
  const {width,height}=host.getBoundingClientRect();if(!width||!height)return;
  // Chrome replaces presentation surfaces when the village enters full screen.
  if(hangar?.compact&&!state.patrol&&(width!==hostWidth||height!==hostHeight)){
   hangar.step=0;host.dataset.sleighReady='false';onPreparation?.(true);
  }
  hostWidth=width;hostHeight=height;
  sizeView(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();
  hangar?.flight?.resize(state.patrol?camera.aspect:window.innerWidth/window.innerHeight);frameCamera();backdrop?.invalidate();dirty=true;
 }
 const observer=observeSceneSize(host,resize);
 function greet(a){
  a.happy=time;state.petCount++;
  effects.add({effect:createPetting(scene,a,Math.random),animal:a,start:time,duration:PET_DURATION});
 }
 function disposeAnimal(a){a.soleShadows?.dispose();a.model?.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose();});a.group.removeFromParent();a.texture?.dispose();a.material?.dispose();a.batchGeometries?.forEach(g=>g.dispose());a.asset.release();}
 async function setFish(list,{arrivalId}={}){
  const version=++revision,isCurrent=()=>!dead&&version===revision;
  // Choose the framing as soon as the friend is known. A model download
  // or delayed ResizeObserver must preserve the child's first orbit gesture.
  if(preview&&portrait!==list[0]?.type){portrait=list[0]?.type;manualOrbit=false;frameCamera();}
  if(!preview&&quality.tier===2&&!hangar)void reserveFlight().catch(()=>{});
  // A new drawing is prepended to the collection. Reserve existing residents’
  // spots before assigning it a home, including while model loads are pending.
  const oldSlots=new Map(state.animals.map(a=>[a.f.id,a.slot]));
  const reserved=new Set(list.map(f=>oldSlots.get(f.id)).filter(slot=>slot!==undefined));
  let free=0;
  const slots=list.map(f=>{
   if(oldSlots.has(f.id))return oldSlots.get(f.id);
   while(reserved.has(free))free++;
   const slot=free++;return slot;
  });
  try{
   if(list.some(f=>f.artwork))await loadDrawings('christmas');
   if(!isCurrent())return;
   await reconcileResidents(list,state.animals,{record:a=>a.f,matches:sameArt,isCurrent,dispose:disposeAnimal,
    async build(f,i,prior){
     const asset=retain('/models/'+f.type+'.glb'),group=new T.Group(),a={f,asset,group,joints:[],bodies:[],happy:-100,born:prior?.born??null};
     group.visible=prior?.group.visible??true;
     try{
      const source=await asset.model;
      if(!isCurrent()){asset.release();return;}
      const model=a.model=cloneRig(source);group.add(model);
      if(f.artwork){
       const img=new Image();img.src=f.artwork;await img.decode();
       if(!isCurrent()){asset.release();return;}
       const layout=JSON.parse(model.getObjectByName('Animal_'+f.type).userData.drawingPanels);
       const {christmasCoat}=await import('./christmasScan.js');
       const coat=await christmasCoat(img,f.type,layout,ALL_TYPES[f.type]);
       if(!isCurrent()){asset.release();return;}
       a.texture=new T.CanvasTexture(coat);a.texture.channel=1;
       // Preserve single-stroke writing across the broad mirrored flanks.
       // Flight wings and their steep underside still need trilinear filtering.
       if(f.type==='polarbear'||f.type==='reindeer')a.texture.minFilter=T.LinearMipmapNearestFilter;
       a.texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
       a.texture.flipY=false;a.texture.colorSpace=T.SRGBColorSpace;
       a.material=new T.MeshStandardMaterial({map:a.texture,roughness:.78});
      }
      model.traverse(o=>{if(o.userData.joint)a.joints.push(o);if(o.isMesh){o.userData.friend=f.id;if(a.material)o.material=a.material;if(o.morphTargetDictionary?.['Stride A']!==undefined)a.bodies.push(o);}});
      const shadow=a.shadow=new T.Mesh(shadowGeo,shadowMat);shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.5,.8,1);group.add(shadow);
      a.slot=slots[i];a.phase=a.slot*2.4;
      const [x,z]=positions[a.slot]||[5.4*Math.sin(a.phase),.6+2.5*Math.cos(a.phase)];
      a.home=new T.Vector3(x,0,z);
      initChristmasMotion(a,preview);
      if(!preview)group.position.copy(a.home);
      return a;
     }catch(e){disposeAnimal(a);throw e;}
    },
    commit(next){
     state.animals=next;
     const ids=new Set(list.map(f=>f.id));
     for(const e of effects)if(e.arrivalId&&!ids.has(e.arrivalId)){e.effect.dispose();effects.delete(e);}
     next.forEach((a,i)=>{
      a.f=list[i];
      if(!preview&&a.f.id===arrivalId&&a.born===null){
       a.born=time;a.group.visible=false;
       animateChristmasFriend(a,0,time,false);
       const origin=a.group.position.clone();
       origin.y+=a.f.type==='snowyowl'?a.model.position.y:1;
       const effect=createArrival(scene,origin,Math.random);
       effect.update(0,camera,1);
       effects.add({effect,start:time,duration:EFFECT_TIME,arrivalId});onArrivalStarted?.(arrivalId);
      }
      if(!a.group.parent)scene.add(a.group);
     });
     if(quality.tier===2){if(!preview)next.forEach(batchRigidPanels);useWinterVertexLight(scene);}
     // When the sleigh has already arrived with the residents, let the
     // compositor present its first moving views beneath the loading screen.
     // A slow optional download never holds up the village.
     firstVillageFrame ||= !state.ready&&!!hangar?.compact&&!!hangar.flight;
     state.ready=true;dirty=true;if(!firstVillageFrame&&!preparingPortrait)onReady?.();
    }});
  }catch(e){if(isCurrent())onError?.(e);}
 }
 function finishBoarding(){
  if(!boarding)return;
  const {resolve,sync}=boarding;boarding=null;
  if(sync)renderer.getContext().deleteSync(sync);
  resolve();
 }
 function releaseFlight(){
  const slot=hangar;hangar=null;
  if(!slot)return;
  if(slot.sync)renderer.getContext().deleteSync(slot.sync);
  slot.flight?.dispose();slot.asset.release();
 }
 function assignPatrolStops(shift=0,avoidPos=null,nextFriend=null){
  let chosen=shift;
  if(avoidPos&&nextFriend){
   const index=state.animals.indexOf(nextFriend);
   if(index>=0){
    let best=-1;
    for(let offset=0;offset<PATROL_STOPS.length;offset++){
     const candidate=shift+offset;
     const stop=PATROL_STOPS[(index+candidate)%PATROL_STOPS.length];
     const d=Math.hypot(stop.x-avoidPos.x,stop.z-avoidPos.z);
     if(d>best){best=d;chosen=candidate;}
     if(d>=18&&offset>0)break;
    }
   }
  }
  state.animals.forEach((a,i)=>{
   if(!a.villageHome)a.villageHome=a.home.clone();
   const stop=PATROL_STOPS[(i+chosen)%PATROL_STOPS.length];
   const spread=Math.floor(i/PATROL_STOPS.length);
   const x=stop.x+(spread?(spread%2?2.2:-2.2):0),z=stop.z+(spread?1.5:0);
   a.patrolStop=stop;
   a.home.set(x,0,z);
   if(a.motion){a.motion.x=x;a.motion.z=z;a.motion.cx=x;a.motion.cz=z;}
   a.group.position.set(x,0,z);
   a.group.updateMatrixWorld(true);
  });
  visitors.forEach((guest,i)=>{
   const stop=PATROL_STOPS[(i*2+chosen)%PATROL_STOPS.length];
   guest.patrolStop=stop;
   guest.group.position.set(stop.x,0,stop.z);
   guest.group.updateMatrixWorld(true);
  });
 }
 function restoreVillageHomes(){
  for(const a of state.animals){
   if(a.villageHome){
    a.home.copy(a.villageHome);
    if(a.motion){a.motion.x=a.home.x;a.motion.z=a.home.z;a.motion.cx=a.home.x;a.motion.cz=a.home.z;}
    a.group.position.set(a.home.x,0,a.home.z);
    a.group.updateMatrixWorld(true);
   }
   a.patrolStop=null;
  }
 }
 function reserveFlight(){
  if(hangar)return hangar.loaded;
  const compact=quality.tier===2;
  const asset=retain(compact?'/models/santa-sleigh-compact.glb':'/models/santa-sleigh.glb',compact?batchSleighPaint:undefined);
  const slot={asset,compact,step:0,sync:null};
  if(compact){host.dataset.sleighReady='false';onPreparation?.(true);}
  hangar=slot;
  slot.loaded=Promise.all([asset.model,import('./sleighPatrol.js')]).then(([model,{createSleighPatrol}])=>{
   if(dead||hangar!==slot)return;
   const flight=createSleighPatrol({scene,compact,vehicle:model.clone(true),aspect:compact?window.innerWidth/window.innerHeight:camera.aspect,
    reducedMotion:()=>state.reducedMotion,residents:()=>[...state.animals.filter(a=>a.group.visible),...visitors],greet,
    onRound:(round,avoidPos,nextFriend)=>{if(state.patrol)assignPatrolStops(round*3,avoidPos,nextFriend);},
    onChange:v=>flightEvents?.onChange(v),onTrack:(...v)=>flightEvents?.onTrack(...v),
    onReward:(...v)=>flightEvents?.onReward(...v),cue:(...v)=>flightEvents?.cue(...v)});
   slot.flight=flight;flight.root.visible=false;slot.camera=flight.camera.clone();
   if(compact)useWinterVertexLight(flight.root);
   return flight;
  }).catch(e=>{if(hangar===slot){releaseFlight();onPreparation?.(false);}throw e;});
  return slot.loaded;
 }
 function endPatrol(){const parked=!dead&&hangar?.compact&&state.patrol;
  ticket++;finishBoarding();input?.deactivate();state.patrol=null;flightEvents=null;
  for(const guest of visitors.splice(0))guest.group.removeFromParent();
  for(const asset of visitorAssets.splice(0))asset.release();
  restoreVillageHomes();
  if(parked)parked.root.visible=false;
  else{releaseFlight();if(!dead&&!preview)onPreparation?.(false);}
  dirty=true;}
 async function startPatrol(onChange,onTrack,cue,onReward){
  if(dead||preview||!state.ready||state.patrol)return false;
  const request=++ticket;
  try{
   const types=new Set(state.animals.filter(a=>a.group.visible).map(a=>a.f.type));
   const guests=patrolGuests.filter(guest=>!types.has(guest.type)).slice(0,Math.max(0,3-types.size));
   const models=guests.map(guest=>{
    const asset=retain('/models/'+guest.type+'.glb');visitorAssets.push(asset);return asset.model;
   });
   const [flight,...sources]=await Promise.all([reserveFlight(),...models]);
   if(dead||request!==ticket||!flight)return false;
   guests.forEach(({type,name,x,z,arm},i)=>{
    const group=sources[i].clone(true);group.name='Visiting '+name.toLowerCase();group.position.set(x,0,z);
    scene.add(group);visitors.push({f:{name,type},group,model:group,wave:group.getObjectByName('Paint_'+type+'_'+arm),happy:-100});
    if(hangar.compact)useWinterVertexLight(group);
   });
   assignPatrolStops(0);
   flightEvents={onChange,onTrack,cue,onReward};state.patrol=flight;
   flight.root.visible=true;flight.depart();
   input.activate();
   await new Promise(resolve=>{boarding={resolve,sync:null,paints:0,started:performance.now()};});
   if(dead||request!==ticket)return false;
   return true;
  }catch(e){if(request===ticket)endPatrol();throw e;}
 }
 function feed(point=new T.Vector3(0,0,2)){target.copy(point);gatherUntil=time+9;state.feedCount++;}
 const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);
 function tap(e){
  if(state.patrol)return;const r=canvas.getBoundingClientRect();
  ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
  const hit=ray.intersectObjects(state.animals.filter(a=>a.group.visible).map(a=>a.model),true)[0];
  if(hit){const a=state.animals.find(a=>a.f.id===hit.object.userData.friend);if(a)greet(a);}
  else{const point=ray.ray.intersectPlane(plane,new T.Vector3());if(point){point.x=T.MathUtils.clamp(point.x,-6,6);point.z=T.MathUtils.clamp(point.z,-3,3);feed(point);}}
  onTap?.();
 }
 if(!preview)canvas.addEventListener('click',tap);
 // Prepare the steering trajectory a pose at a time. After the initial loader
 // clears, restore the village before presenting each frame.
 function warmDeparture(){
  const slot=hangar;
  if(!slot?.flight||!slot.compact)return true;
  const gl=renderer.getContext(),flight=slot.flight;
  if(gl.isContextLost())return true;
  if(!slot.step&&!state.patrol)flight.depart();
  if(slot.step===departureSeconds.length){
   if(host.dataset.sleighReady!=='true'){
    host.dataset.sleighReady='true';onPreparation?.(false);
   }
   return true;
  }
  drawDeparture(slot,departureSeconds[slot.step++]);
  return false;
 }
 function drawDeparture(slot,seconds){
  const flight=slot.flight,probe=slot.camera;
  flight.root.visible=true;
  try{flight.previewDeparture(seconds,probe,()=>{
   backdrop?.paint(probe,false);renderer.render(scene,probe);
  });}
  finally{flight.root.visible=!!state.patrol;}
 }
 function animate(now){
  frame=requestAnimationFrame(animate);const idle=state.paused||suspended,rotated=controls?.update();
  const slot=hangar,gl=renderer.getContext();
  if(preparingPortrait){
   last=now;if(!state.ready||gl.isContextLost())return;
   if(!portraitFence){
    renderer.render(scene,camera);
    portraitFence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
    if(portraitFence)return;
   }else{
    if(gl.clientWaitSync(portraitFence,0,0)===gl.TIMEOUT_EXPIRED)return;
    gl.deleteSync(portraitFence);portraitFence=null;
   }
   preparingPortrait=false;canvas.style.visibility='';dirty=true;onReady?.();
  }
  // Never enqueue extra village or flight frames behind a pending warm-up.
  // Include the restored, visible framebuffer in the same fence as the probe.
  if(slot?.sync){
   if(!gl.isContextLost()&&gl.clientWaitSync(slot.sync,0,0)===gl.TIMEOUT_EXPIRED){last=now;return;}
   gl.deleteSync(slot.sync);slot.sync=null;
  }
  if(boarding){
   const interval=now-last;last=now;
   if(gl.isContextLost()){finishBoarding();return;}
   if(boarding.sync){
    if(gl.clientWaitSync(boarding.sync,0,0)===gl.TIMEOUT_EXPIRED)return;
    gl.deleteSync(boarding.sync);boarding.sync=null;
   }
   if(boarding.paints>=3){
     // Submit a real launch frame on the handoff refresh too. In particular,
     // a direct native launch used to unlock while the compositor was still
     // finishing its first HUD layout and leave this refresh empty.
     const flight=state.patrol;flight.track();backdrop?.paint(flight.camera,false);renderer.render(scene,flight.camera);
     if((interval<22&&performance.now()-now<12)||performance.now()-boarding.started>320)finishBoarding();
     return;
   }
   const prepared=warmDeparture(),flight=state.patrol;
   flight.track();
   // Present the short camera settle itself. Overwriting every moving probe
   // with a stationary image leaves the software compositor's first moving
   // readback until the child steers. The final displayed view is launch.
   if(prepared&&slot.compact&&!state.reducedMotion&&boarding.paints<2)drawDeparture(slot,boarding.paints===0?.36:.18);
   else{backdrop?.paint(flight.camera,false);renderer.render(scene,flight.camera);}
   if(prepared)boarding.paints++;
   const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
   if(prepared){boarding.sync=sync;if(!sync)finishBoarding();}
   else slot.sync=sync;
   return;
  }
  if(!idle&&!document.hidden&&state.ready&&quality.observe(now-last)){
   const {width,height}=host.getBoundingClientRect();
   if(width&&height)sizeView(width,height);
   selectTier();winter?.setQuality(quality.tier);if(quality.tier===2){
    if(!preview)state.animals.forEach(batchRigidPanels);useWinterVertexLight(scene);if(!preview&&!hangar)void reserveFlight().catch(()=>{});
   }
  }
  const dt=idle||last===undefined?0:Math.min(.065,(now-last)/1000);last=now;
  // Pausing freezes the friends, but the parked sleigh can still prepare.
  // A hidden tab or an open portrait gives its rendering budget back.
  const preparing=!preview&&state.ready&&!state.patrol&&!suspended&&!document.hidden&&
   slot?.compact&&slot.flight&&host.dataset.sleighReady!=='true';
  if(idle&&!dirty&&!rotated&&!preparing)return;dirty=false;time+=dt;
  const activeTarget=state.patrol?.activeTarget?.(),sleighPos=state.patrol?.vehicle.position;
  for(const a of state.animals){
   if(a.born!==null){
    a.group.visible=time-a.born>=REVEAL_TIME;
    if(!a.group.visible)continue;
   }
   animateChristmasFriend(a,dt,time,preview,gatherUntil>time?target:null,a===activeTarget?sleighPos:null);
  }
  for(const guest of visitors){
   const near=guest===activeTarget&&sleighPos&&guest.group.position.distanceTo(sleighPos)<15;
   if(near)guest.group.lookAt(sleighPos.x,0,sleighPos.z);
   if(guest.wave)guest.wave.rotation.z=.18+.22*Math.sin(time*(time-guest.happy<2||near?8:3));
  }
  winter?.update(dt,time);if(dt)state.patrol?.update(dt);
  const presentProbe=preparing&&firstVillageFrame&&slot.step<3;
  const warming=preparing&&!warmDeparture();
  const activeCamera=state.patrol?.camera??camera;
  for(const e of effects){const age=time-e.start;if(age>=e.duration){e.effect.dispose();effects.delete(e);}else if(e.animal)e.effect.update(age,e.animal);else e.effect.update(age,activeCamera,1);}
  if(!presentProbe){
   backdrop?.paint(activeCamera,!state.patrol);renderer.render(scene,activeCamera);
   // Start software rasterization before Chrome's compositor asks ANGLE to
   // copy the framebuffer for display. flush submits without waiting for it.
   if(device.software&&state.patrol)gl.flush();
   if(picture){
    const request=picture;picture=null;winterSnapshot(renderer,device.software).then(request.resolve,request.reject);
   }
   if(firstVillageFrame){firstVillageFrame=false;onReady?.();}
  }
  if(warming){slot.sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();}
 }
 resumeAnimation();
 return {state,setFish,startPatrol,endPatrol,feed,setPaused(p){state.paused=p;},setSuspended(value){suspended=value;},
  captureBlob(){
   if(lost||dead||background||picture)return Promise.reject(Error('The village is unavailable.'));
   dirty=true;return new Promise((resolve,reject)=>{picture={resolve,reject};});
  },
  dispose(){dead=true;releasePicture();
   if(portraitFence)renderer.getContext().deleteSync(portraitFence);
   document.removeEventListener('visibilitychange',visibility);motion.removeEventListener('change',updateMotion);
   canvas.removeEventListener('webglcontextlost',contextLost);canvas.removeEventListener('webglcontextrestored',contextRestored);
   cancelAnimationFrame(frame);observer.disconnect();endPatrol();input?.dispose();controls?.removeEventListener('start',rememberOrbit);controls?.dispose();backdrop?.dispose();winter?.dispose();
   state.animals.forEach(disposeAnimal);effects.forEach(e=>e.effect.dispose());shadowMap.dispose();shadowGeo.dispose();shadowMat.dispose();
   canvas.removeEventListener('click',tap);canvas.removeEventListener('keydown',orbitKey);scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();
   if(window.__littleChristmas===state)delete window.__littleChristmas;
  }};
}
