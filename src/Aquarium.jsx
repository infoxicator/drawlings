import StageRecovery from './StageRecovery.jsx';
import {startStage} from './stageFallback.js';
import React, {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {seededRandom} from './artCatalogue.js';
import {createPetting,PET_DURATION} from './petting.js';
import {advancePhase,cruisePoint,turnToward,SWIM_SPEED} from './swimming.js';
import {collisionBody,separationVelocities,resolveContacts,worldExtent} from './collisions.js';
import {createArrival,REVEAL_TIME,EFFECT_TIME,SPRINT_TIME} from './arrival.js';
import {medusa} from './medusa.js';
import {reefLife} from './reefLife.js';
import {createPatrol} from './patrol.js';
import {bindPatrolInput} from './patrolInput.js';
import {createModelCache,reconcileResidents,sizeRenderer,observeSceneSize} from './sceneResources.js';

import {disposeOceanDrawing,loadOceanDrawing,oceanModelUrl,poseOceanDrawing} from './oceanDrawingModel.js';

const samePaint=(a,b)=>a.type===b.type&&a.legacyModel===b.legacyModel&&a.artwork===b.artwork&&
 a.templateLines===b.templateLines&&(!!a.artwork||a.palette===b.palette&&a.name===b.name);
const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const TANK_BACK=-16,TANK_FRONT=6;
function prepareReef(scene){
 const removed=[];
 scene.traverse(o=>{if(o.isMesh&&/Bloom|Coral/.test(o.name))removed.push(o);});
 for(const o of removed){o.removeFromParent();o.geometry.dispose();for(const m of [o.material].flat())m.dispose();}
}
function createCollisionSlot(){
 return {position:null,center:new THREE.Vector3(),axes:[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()],half:new THREE.Vector3(),velocity:null,fish:null,radius:0};
}
export function createOcean(host,{preview=false,onTap,onReady,onError,onArrivalStarted}={}){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(preview?38:40,1,.1,100);
 camera.position.set(0,preview?.15:1.1,preview?6.2:18);camera.lookAt(0,preview?0:-.2,0);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:preview,powerPreference:'high-performance'});renderer.setClearColor('#081736',preview?0:1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1.05;host.appendChild(renderer.domElement);
 renderer.domElement.setAttribute('aria-label',preview?'3D preview of your coloured fish':'Interactive 3D aquarium with your hand-coloured fish');
 scene.add(new THREE.HemisphereLight('#c5e5ff','#4c637b',1.8));const sun=new THREE.DirectionalLight('#fff5e5',1.7);sun.position.set(-3,8,10);scene.add(sun);const fill=new THREE.DirectionalLight('#6eb9ff',.75);fill.position.set(8,3,-4);scene.add(fill);
 let alive=true,paused=false,suspended=false,dirty=true,time=0,last=null,fishObjects=[],version=0,frame,feedUntil=0,food=null;
 const retainModel=createModelCache();let reefAsset,diveAssets=[];
 const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2(),noAvoidance=new THREE.Vector3();const owned=new Set(),r=seededRandom(77);let pelletGroup;
 const arrivals=new Map(),seenArrivals=new Set(),pettings=new Map();
 const state={scene,camera,renderer,arrivals,pettings,petCount:0,lastPetFishId:null,ready:false,fishObjects,paused:false,feedCount:0,attraction:null};if(import.meta.env.DEV&&!preview)window.__littleOcean=state;
 let life=null,dive=null;
 if(!preview){
  life=reefLife(scene);
  const surface=new THREE.Mesh(new THREE.PlaneGeometry(82,56),new THREE.ShaderMaterial({
   side:THREE.DoubleSide,transparent:true,depthWrite:false,uniforms:{clock:{value:0}},vertexShader:vertex,
   fragmentShader:`varying vec2 vUv; uniform float clock;
    void main(){vec2 p=vUv*vec2(69.,43.);p+=.55*sin(p.yx*1.25+clock*.26);
    float crease=abs(sin(p.x+.36*p.y+clock*.21)+.8*sin(p.y-.25*p.x-clock*.18));
    float sheen=1.-smoothstep(.04,.36,crease);
    gl_FragColor=vec4(.43,.82,.80,.035+.21*sheen);}`
  }));
  surface.rotation.x=-Math.PI/2;surface.position.set(0,7.8,-5);scene.add(surface);owned.add(surface.material);owned.add(surface.geometry);state.surfaceClock=surface.material.uniforms.clock;
  scene.fog=new THREE.FogExp2('#185466',.036);
  const bg=new THREE.Mesh(new THREE.PlaneGeometry(100,60),new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:`varying vec2 vUv;void main(){vec3 col=mix(vec3(.012,.083,.12),vec3(.075,.42,.49),vUv.y);float glow=exp(-length((vUv-vec2(.37,.83))*vec2(2.,1.))*5.);col+=vec3(.10,.23,.21)*glow;gl_FragColor=vec4(col,1.);}`,depthWrite:false}));bg.position.z=-25;scene.add(bg);owned.add(bg.geometry);owned.add(bg.material);state.backdrop=bg;
  const beamPieces=[];
  for(let i=0;i<8;i++){
   const g=new THREE.PlaneGeometry(.9+r()*1.7,23);
   g.rotateZ(-.23);g.translate(-8+i*2.4,3,-7-r()*5);
   beamPieces.push(g);
  }
  const beams=new THREE.Mesh(mergeGeometries(beamPieces),new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:`varying vec2 vUv;void main(){float a=pow(sin(vUv.x*3.14159),2.)*vUv.y*.055;gl_FragColor=vec4(.48,.7,1.,a);}`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
  beamPieces.forEach(g=>g.dispose());
  scene.add(beams);owned.add(beams.geometry);owned.add(beams.material);
  reefAsset=retainModel(oceanModelUrl('reef'),prepareReef);
  reefAsset.model.then(source=>{if(!alive)return;const reef=source.clone(true);reef.traverse(o=>{if(!o.isMesh)return;o.material=o.material.clone();owned.add(o.material);o.material.emissive=o.material.color.clone();o.material.emissiveIntensity=.08;o.material.side=THREE.DoubleSide;
   if(!o.name.includes('Sand')){
    const porous=/Bloom|Coral|Rock/.test(o.name);
    o.material.color.lerp(new THREE.Color(porous?'#ac937b':'#49765c'),porous?.36:.22);
    o.material.emissiveIntensity=.018;
    if(porous){o.material.onBeforeCompile=s=>{
     s.vertexShader='varying vec3 reefPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nreefPos=(modelMatrix*vec4(position,1.)).xyz;');
     s.fragmentShader='varying vec3 reefPos;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=reefPos*24.; float pit=length(fract(p+.11*sin(p.yzx*1.7))-.5);
      float grain=mix(.72,1.08,smoothstep(.12,.48,pit)); diffuseColor.rgb*=grain*(.94+.06*sin(reefPos.y*15.+sin(reefPos.x*5.)));`);
    };o.material.customProgramCacheKey=()=>'reef-porous';}
   }
   if(o.name.includes('Sand')){o.material.color.set('#c29b62');o.material.emissive.set('#826c4c');o.material.emissiveIntensity=.16;o.material.roughness=1;o.material.onBeforeCompile=s=>{s.uniforms.oceanTime={value:0};state.sandUniform=s.uniforms.oceanTime;s.vertexShader='varying vec3 vSand;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSand=(modelMatrix*vec4(position,1.)).xyz;');s.fragmentShader='uniform float oceanTime;varying vec3 vSand;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nvec2 q=vSand.xz*1.65; q+=.7*sin(q.yx*1.5+oceanTime*.31); float ripple=abs(sin(q.x+.4*q.y+oceanTime*.23)+.76*sin(q.y-.23*q.x-oceanTime*.20));float grain=fract(sin(dot(floor(vSand.xz*90.),vec2(12.9898,78.233)))*43758.5453);diffuseColor.rgb *= .85+.10*grain+.09*sin(vSand.z*6.+sin(vSand.x*1.2))+.37*(1.-smoothstep(.018,.17,ripple));');};o.material.customProgramCacheKey=()=>'reef-sand';}
  });scene.add(reef);state.reefObject=reef;reef.scale.x=Math.min(1,state.bounds/13);state.reefLoaded=true;dirty=true;}).catch(e=>{if(alive)onError?.(e);});
  const bubbleCanvas=document.createElement('canvas');bubbleCanvas.width=bubbleCanvas.height=64;const c=bubbleCanvas.getContext('2d');c.strokeStyle='rgba(180,230,255,.6)';c.lineWidth=2;c.beginPath();c.arc(32,32,23,0,Math.PI*2);c.stroke();c.strokeStyle='rgba(240,255,255,.8)';c.lineWidth=3;c.beginPath();c.arc(32,32,20,3.8,4.9);c.stroke();const bt=new THREE.CanvasTexture(bubbleCanvas);owned.add(bt);
  const bubbleCount=37,bubbleOpacities=new Float32Array(bubbleCount);
  state.bubbles=[];
  for(let i=0;i<bubbleCount;i++){
   bubbleOpacities[i]=.3+r()*.35;
   const scale=.04+r()*.16;
   state.bubbles.push({scale,x:(r()-.5)*25,y:r()*15-6,z:r()*10-6,speed:.14+r()*.25});
  }
  const bubbleGeo=new THREE.PlaneGeometry(1,1);
  bubbleGeo.setAttribute('aOpacity',new THREE.InstancedBufferAttribute(bubbleOpacities,1));
  const bubbleMat=new THREE.ShaderMaterial({
   uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),map:{value:bt}},
   fog:true,transparent:true,depthWrite:false,
   vertexShader:`attribute float aOpacity;varying vec2 vUv;varying float vOpacity;
    #include <fog_pars_vertex>
    void main(){vUv=uv;vOpacity=aOpacity;
     vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
     vec2 scale=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
     mvPosition.xy+=position.xy*scale;
     gl_Position=projectionMatrix*mvPosition;
     #include <fog_vertex>
    }`,
   fragmentShader:`uniform sampler2D map;varying vec2 vUv;varying float vOpacity;
    #include <fog_pars_fragment>
    void main(){vec4 tex=texture2D(map,vUv);gl_FragColor=vec4(tex.rgb,tex.a*vOpacity);
     #include <fog_fragment>
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  });
  const bubbleMesh=new THREE.InstancedMesh(bubbleGeo,bubbleMat,bubbleCount);
  bubbleMesh.frustumCulled=false;bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const bm=bubbleMesh.instanceMatrix.array;
  for(let i=0;i<bubbleCount;i++){
   const b=state.bubbles[i],o=i*16;
   bm[o]=b.scale;bm[o+5]=b.scale;bm[o+10]=b.scale;bm[o+12]=b.x;bm[o+13]=b.y;bm[o+14]=b.z;bm[o+15]=1;
  }
  bubbleMesh.instanceMatrix.needsUpdate=true;
  scene.add(bubbleMesh);owned.add(bubbleGeo);owned.add(bubbleMat);owned.add(bubbleMesh);state.bubbleMesh=bubbleMesh;
  const positions=new Float32Array(220*3);for(let i=0;i<positions.length;i+=3){positions[i]=(r()-.5)*32;positions[i+1]=(r()-.5)*16;positions[i+2]=(r()-.5)*15;}const dust=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(positions,3)),new THREE.PointsMaterial({color:'#9ab6e4',size:.025,transparent:true,opacity:.35,depthWrite:false}));scene.add(dust);owned.add(dust.geometry);owned.add(dust.material);
  state.jellies=[0,1,2].map(i=>{const jelly=medusa(i*2.7);scene.add(jelly.group);return jelly;});
 }
 function resize(){const {width,height}=host.getBoundingClientRect();if(!width||!height)return;sizeRenderer(renderer,width,height);dirty=true;camera.aspect=width/height;camera.updateProjectionMatrix();state.bounds=Math.max(2.3,camera.aspect*6.5);scene.userData.patrolBounds=state.bounds;dive?.resize(camera.aspect);if(state.reefObject)state.reefObject.scale.x=Math.min(1,state.bounds/13);fishObjects.forEach(f=>{if(!f.arrival||time-f.arrival.startedAt>=REVEAL_TIME+SPRINT_TIME)f.started=false;});}
 const observer=observeSceneSize(host,resize);
 async function setFish(fishes,{arrivalId}={}){
  if(!alive)return;
  const token=++version,isCurrent=()=>alive&&token===version;
  try{
   await reconcileResidents(fishes,fishObjects,{
    record:f=>f.fish,matches:samePaint,dispose:disposeOceanDrawing,isCurrent,
    async build(f,i,prior){
     const drawing=await loadOceanDrawing(f,retainModel,renderer.capabilities.getMaxAnisotropy(),isCurrent);
     if(!drawing)return;
     const {model}=drawing;
      const index=prior?.index??(f.id.startsWith('sample-')?Number(f.id.split('-')[1])-1:Math.max(7,...fishObjects.map(p=>p.index))+1+i);const group=new THREE.Group();group.add(model);const phase=prior?.phase??index*2.399,depth=preview?0:prior?.z??-10+(index%3)*5;const size=preview?1:prior?.size??(f.type==='dolphin'?1.75:f.artwork?1.45:index===0?1.65:1.05+(index%4)*.17);group.scale.setScalar(size);group.userData.fishId=f.id;if(prior){group.position.copy(prior.group.position);group.rotation.copy(prior.group.rotation);group.scale.copy(prior.group.scale);group.visible=prior.group.visible;}
      return {...drawing,fish:f,group,arrival:prior?.arrival??null,pettedAt:prior?.pettedAt??-Infinity,phase,swimPhase:prior?.swimPhase??phase+.35,strokeTime:prior?.strokeTime??time,size,velocity:prior?.velocity.clone()??new THREE.Vector3(),avoidance:prior?.avoidance.clone()??new THREE.Vector3(),contactOffset:prior?.contactOffset.clone()??new THREE.Vector3(),visibleStarted:prior?.visibleStarted??false,started:prior?.started??false,cruise:prior?.cruise??null,wasGathering:prior?.wasGathering??false,pitch:prior?.pitch??0,bank:prior?.bank??0,baseY:preview?0:prior?.baseY??[1.45,-.65,2.7,-1.6][Math.floor(index/4)%4]+Math.sin(index*2.8)*.8,z:depth,index};
    },
    commit(loaded){
     fishObjects=loaded;state.fishObjects=loaded;sepMap.clear();dirty=true;
     const ids=new Set(fishes.map(f=>f.id));
     for(const id of seenArrivals)if(!ids.has(id))seenArrivals.delete(id);
     loaded.forEach((f,i)=>{f.fish=fishes[i];if(!f.group.parent)scene.add(f.group);});
     for(const [id,effect] of arrivals)if(!ids.has(id)){effect.dispose();arrivals.delete(id);}
     for(const [id,pet] of pettings)if(!ids.has(id)){pet.effect.dispose();pettings.delete(id);}
     const newcomer=!preview&&arrivalId&&!seenArrivals.has(arrivalId)&&loaded.find(f=>f.fish.id===arrivalId);
     if(newcomer){seenArrivals.add(arrivalId);startArrival(newcomer);}
     state.ready=true;onReady?.();if(newcomer)onArrivalStarted?.(arrivalId);
    }
   });
  }catch(e){if(isCurrent())onError?.(e);}
 }
 function startArrival(f){
  arrivals.get(f.fish.id)?.dispose();
  const direction=new THREE.Vector3(f.index%2?-1:1,0,0);
  f.arrival={startedAt:time,origin:new THREE.Vector3(0,2.6,3),direction,launchPhase:0,revealed:false};
  f.group.position.copy(f.arrival.origin);f.group.rotation.set(0,Math.atan2(-direction.z,direction.x),0);
  f.group.visible=false;f.started=true;f.visibleStarted=false;f.cruise=null;f.wasGathering=false;
  f.velocity.set(0,0,0);f.avoidance.set(0,0,0);f.contactOffset.set(0,0,0);f.model.position.set(0,0,0);f.pitch=0;f.bank=0;
  const effect=createArrival(scene,f.arrival.origin,r);arrivals.set(f.fish.id,effect);
  effect.update(0,camera,Math.min(1,state.bounds/7));
 }
 function clearPellets(){
  if(!pelletGroup)return;
  pelletGroup.removeFromParent();
  pelletGroup.geometry.dispose();pelletGroup.material.dispose();pelletGroup.dispose();pelletGroup=null;
 }
 const pelletPose=new THREE.Object3D(),pelletHeights=new Float32Array(20);
 function feed(x=0,y=1){
  if(preview)return;
  state.attraction=null;feedUntil=time+8;food=new THREE.Vector3(x,y,2);state.feedCount++;dirty=true;
  if(!pelletGroup){
   pelletGroup=new THREE.InstancedMesh(new THREE.SphereGeometry(.035,6,4),new THREE.MeshBasicMaterial({color:'#f4d699'}),pelletHeights.length);
   pelletGroup.frustumCulled=false;pelletGroup.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(pelletGroup);
  }
  for(let i=0;i<pelletHeights.length;i++){
   pelletPose.position.set(x+(r()-.5)*1.4,5+r()*2,2+(r()-.5)*1.5);pelletPose.updateMatrix();
   pelletHeights[i]=pelletPose.position.y;pelletGroup.setMatrixAt(i,pelletPose.matrix);
  }
  pelletGroup.instanceMatrix.needsUpdate=true;
 }
 const swimPlane=new THREE.Plane(new THREE.Vector3(0,0,1),-2);
 const tap=event=>{
  if(preview||dive||!state.ready)return;
  const box=renderer.domElement.getBoundingClientRect();
  mouse.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);
  raycaster.setFromCamera(mouse,camera);
  scene.updateMatrixWorld(true);
  const hit=raycaster.intersectObjects(fishObjects.filter(f=>f.group.visible).map(f=>f.group),true)[0];
  const petFish=hit&&fishObjects.find(f=>f.fish.id===hit.object.userData.fishId);
  if(petFish){
   pettings.get(petFish.fish.id)?.effect.dispose();petFish.pettedAt=time;
   pettings.set(petFish.fish.id,{startedAt:time,effect:createPetting(scene,petFish,r)});
   state.petCount++;state.lastPetFishId=petFish.fish.id;paused=false;state.paused=false;onTap?.();return;
  }
  const point=raycaster.ray.intersectPlane(swimPlane,new THREE.Vector3());
  if(!point)return;
  point.y=THREE.MathUtils.clamp(point.y,-2.9,4.4);
  state.attraction={point,startedAt:time,until:time+8};feedUntil=time;paused=false;state.paused=false;onTap?.();
 };
 if(!preview)renderer.domElement.style.cursor='pointer';
 renderer.domElement.addEventListener('click',tap);

 const canvas=renderer.domElement,input=bindPatrolInput(canvas,()=>dive);
 let diveRequest=0;
 function endDive(){
  diveRequest++;input.deactivate();dive?.dispose();dive=null;state.dive=null;state.patrol=null;
  diveAssets.forEach(a=>a.release());diveAssets=[];dirty=true;
  if(state.backdrop)state.backdrop.visible=true;
 }
 async function startDive(onChange,onTrack,cue,onReward){
  if(!alive||preview||!state.ready)return false;
  endDive();const token=diveRequest;
  diveAssets=['pelagic-07','tropical'].map(name=>retainModel(oceanModelUrl(name)));
  try{
   const [model,hatchling]=await Promise.all(diveAssets.map(a=>a.model));
   if(!alive||diveRequest!==token)return false;
   dive=createPatrol({scene,renderer,aspect:camera.aspect,model,hatchling,residents:()=>fishObjects,onChange,onTrack,cue,onReward,
    celebrate(f){
     pettings.get(f.fish.id)?.effect.dispose();f.pettedAt=time;
     pettings.set(f.fish.id,{startedAt:time,effect:createPetting(scene,f,r)});
    }});
   if(state.backdrop)state.backdrop.visible=false;state.dive=state.patrol=dive;input.activate();return true;
  }catch(e){if(!alive||diveRequest!==token)return false;endDive();throw e;}
 }
 function confine(body){
  const {position}=body,ex=worldExtent(body,'x'),ey=worldExtent(body,'y'),ez=worldExtent(body,'z');
  position.z=THREE.MathUtils.clamp(position.z,TANK_BACK+ez,TANK_FRONT-ez);
  const visible=(camera.position.z-position.z-ez)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
  const edge=Math.max(.1,visible-ex-.25);
  position.x=THREE.MathUtils.clamp(position.x,-edge,edge);
  position.y=THREE.MathUtils.clamp(position.y,-3.5+ey,5-ey);
 }
 const target=new THREE.Vector3(),before=new THREE.Vector3(),desired=new THREE.Vector3(),avoidance=new THREE.Vector3(),heading=new THREE.Vector3(),deltaVec=new THREE.Vector3(),invQuat=new THREE.Quaternion();
 const singleBody=createCollisionSlot(),bodyPool=[],sepBodies=[],contactBodies=[],beforePositions=[],sepMap=new Map(),shrinkGroups=[],shrinkScales=[];
 function acquireBody(poolIndex,fish){
  let slot=bodyPool[poolIndex];
  if(!slot){slot=createCollisionSlot();bodyPool[poolIndex]=slot;}
  return collisionBody(fish,slot);
 }
 function animate(now){if(!alive)return;frame=requestAnimationFrame(animate);
  const idle=paused||suspended;
  if(idle&&!dirty){last=null;return;}
  const delta=idle?0:last===null?1/60:THREE.MathUtils.clamp((now-last)/1000,0,.25);last=idle?null:now;dirty=false;
  // Small simulation steps prevent tunnelling. Allow 0.1 ms of display-clock rounding.
  const steps=Math.max(1,Math.ceil((delta-.0001)/(1/60))),dt=delta/steps;
  const tanHalfFov=Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
  for(let step=0;step<steps;step++){
  time+=dt;
  const feeding=time<feedUntil&&food,attraction=time<state.attraction?.until?state.attraction:null,gathering=feeding||attraction;
  let separation=null;
  if(!preview&&dt){
   sepBodies.length=0;
   for(let i=0;i<fishObjects.length;i++){
    const f=fishObjects[i];
    if(f.started&&f.group.visible)sepBodies.push(acquireBody(sepBodies.length,f));
   }
   separation=separationVelocities(sepBodies,sepMap);
  }
  for(const f of fishObjects){
   const phase=f.phase,isJelly=f.fish.type==='jellyfish',isDolphin=f.fish.type==='dolphin';
   const happyAge=Number.isFinite(f.pettedAt)?time-f.pettedAt:PET_DURATION,happiness=1-THREE.MathUtils.smoothstep(happyAge,1,PET_DURATION);
   const arrivalAge=f.arrival?time-f.arrival.startedAt:Infinity;
   const effect=arrivals.get(f.fish.id);
   if(effect){
    if(arrivalAge>=EFFECT_TIME){effect.dispose();arrivals.delete(f.fish.id);}
    else effect.update(arrivalAge,camera,Math.min(1,state.bounds/7));
   }
   if(f.arrival&&arrivalAge<REVEAL_TIME)continue;
   if(f.arrival&&!f.arrival.revealed){
    f.arrival.revealed=true;f.group.visible=true;
    f.velocity.copy(f.arrival.direction).multiplyScalar(4.8);
   }
   const launching=!!f.arrival&&arrivalAge<REVEAL_TIME+SPRINT_TIME;
   const launchBoost=launching?1-THREE.MathUtils.smoothstep(arrivalAge-REVEAL_TIME,5,SPRINT_TIME):0;
   const reactionDelay=.08+(f.index*.618034%1)*1.1;
   const responding=gathering&&time>=(feeding?feedUntil-8:attraction.startedAt)+reactionDelay;
   const gatherSpeed=Math.sqrt(SWIM_SPEED[f.fish.type])*2.8*(.85+(f.index*.381966%1)*.3);
   const scale=f.size*(preview?1:Math.min(1,state.bounds/7));
   const defaultDepth=isJelly?.8:isDolphin?4.2:3.3+(f.index%3)*.3;
   const farZ=f.z+defaultDepth,projectedBound=(camera.position.z-farZ)*tanHalfFov*camera.aspect;
   const fullSpan=Math.max(.3,projectedBound*.94-scale*1.65-.3);
   const cruiseSpeed=SWIM_SPEED[f.fish.type]*(.92+(f.index%3)*.09);
   const swimSpeed=THREE.MathUtils.lerp(cruiseSpeed,Math.max(4.8,cruiseSpeed*5),launchBoost);
   if(!preview&&f.wasGathering&&!responding&&!launching){
    // Start a small cruising loop at this fish's current position and heading.
    const span=Math.min(fullSpan,1.4+(f.index%3)*.2),depth=.65+(f.index%3)*.1;
    const headingAngle=f.group.rotation.y,loopPhase=Math.atan2(Math.sin(headingAngle)/depth,Math.cos(headingAngle)/span);
    f.swimPhase=loopPhase;
    f.cruise={span,depth,centerX:f.group.position.x-span*Math.sin(loopPhase),baseY:f.group.position.y-.17*Math.sin(loopPhase*2),z:f.group.position.z-depth*Math.cos(loopPhase)};
   }
   f.wasGathering=!!responding||launching;
   // Gradually return to the deeper route after visiting the front glass.
   if(f.cruise&&!responding){
    const blend=1-Math.exp(-dt*.08);
    f.cruise.span=THREE.MathUtils.lerp(f.cruise.span,fullSpan,blend);
    f.cruise.depth=THREE.MathUtils.lerp(f.cruise.depth,defaultDepth,blend);
    f.cruise.centerX=THREE.MathUtils.lerp(f.cruise.centerX,0,blend);
    f.cruise.baseY=THREE.MathUtils.lerp(f.cruise.baseY,f.baseY,blend);
    // Residents of the rear lane return to the reef wall after visiting the glass.
    const homeDepth=f.z===-10?TANK_BACK+defaultDepth*.7:f.z;
    f.cruise.z=THREE.MathUtils.lerp(f.cruise.z,homeDepth,blend);
   }
   const span=Math.min(fullSpan,f.cruise?.span??fullSpan),depthRadius=f.cruise?.depth??defaultDepth;
   f.swimPhase=advancePhase(f.swimPhase,dt,span,depthRadius,swimSpeed);
   const point=cruisePoint(f.swimPhase,span,depthRadius,f.cruise?.baseY??f.baseY,f.cruise?.z??f.z);
   point.x+=f.cruise?.centerX??0;
   if(isJelly&&!f.cruise){point.x=span*.65*Math.sin(f.swimPhase);point.y=f.baseY+.24*Math.sin(time*.65+phase);}
   target.set(point.x,point.y,point.z);
   if(responding){
    const destination=feeding?food:attraction.point;
    const spread=feeding?1:Math.min(1,state.bounds/7)*.6;
    target.set(destination.x+((f.index%3)-1)*2.5*spread,destination.y+((Math.floor(f.index/3)%3)-1)*1.55*spread,destination.z+Math.sin(phase)*.8);
   }
   if(launching){
    const launchSpan=Math.max(.5,Math.min(4.5,(camera.position.z-f.arrival.origin.z)*tanHalfFov*camera.aspect-scale*1.65-.4));
    f.arrival.launchPhase=advancePhase(f.arrival.launchPhase,dt,launchSpan,2.8,swimSpeed);
    // Lead a looping path through the water, with a joyful rise and dip.
    const lap=f.arrival.launchPhase+.25;
    target.set(f.arrival.direction.x*launchSpan*Math.sin(lap),f.arrival.origin.y-.65*(1-Math.cos(lap*.5))+.3*Math.sin(lap*2),f.arrival.origin.z-2.8*(1-Math.cos(lap)));
   }
   const snack=dive?.baitFor(f);if(snack&&!launching)target.copy(snack);
   if(preview)target.set(0,0,0);
   if(!preview){
    f.avoidance.lerp(separation?.get(f)||noAvoidance,1-Math.exp(-dt*3));
    // Pursue a reachable point so the walls do not fight a target outside them.
    const body=collisionBody(f,singleBody);body.position=target;confine(body);
   }
   let yaw=preview?.12:Math.atan2(-point.dz,point.dx),pitch=f.pitch||0;
   if(!f.started){f.group.position.copy(target);f.group.rotation.y=yaw;f.started=true;}
   else if(dt){
    before.copy(f.group.position);
    if(preview)f.group.position.lerp(target,1-Math.exp(-dt*3.2));
    else {
     const remaining=responding?(feeding?feedUntil:attraction.until)-time:0;
     const speed=responding&&!launching?THREE.MathUtils.lerp(cruiseSpeed,gatherSpeed,THREE.MathUtils.smoothstep(remaining,0,1.2)):swimSpeed;
     desired.copy(target).sub(f.group.position);const distance=desired.length();
     // Ease into a destination and carry momentum through avoidance turns.
     if(distance>0)desired.multiplyScalar(Math.min(speed,distance*2)/distance);
     avoidance.copy(f.avoidance);
     if(responding&&attraction&&distance>2){
      // Briefly favour a sideways pass as the fish turns toward the tap.
      heading.copy(desired).normalize();
      const lift=1-THREE.MathUtils.smoothstep(time-attraction.startedAt,1.4,2.4);
      avoidance.addScaledVector(heading,-Math.min(0,avoidance.dot(heading))*.85*lift);
     }
     desired.add(avoidance).clampLength(0,speed);
     const response=launching?5:responding&&!isJelly?4.5:2.5;
     f.velocity.lerp(desired,1-Math.exp(-dt*response)).clampLength(0,speed);
     f.group.position.addScaledVector(f.velocity,dt);
    }
    if(preview){deltaVec.subVectors(f.group.position,before).divideScalar(dt);f.velocity.lerp(deltaVec,1-Math.exp(-dt*3));}
    if(!preview&&f.velocity.length()>.045){yaw=Math.atan2(-f.velocity.z,f.velocity.x);pitch=Math.atan2(f.velocity.y,Math.hypot(f.velocity.x,f.velocity.z));}
    const previousYaw=f.group.rotation.y;f.group.rotation.y=turnToward(previousYaw,yaw,dt,launching?2.8:responding?1.25:1.0);
    f.pitch=THREE.MathUtils.lerp(f.pitch,THREE.MathUtils.clamp(pitch,-.12,.12),1-Math.exp(-dt*2.5));f.bank=THREE.MathUtils.lerp(f.bank||0,THREE.MathUtils.clamp((f.group.rotation.y-previousYaw)/dt*.10,-.12,.12),1-Math.exp(-dt*2));
   }
   if(preview)f.group.rotation.y=.12+Math.sin(time*.25)*.10;
   if(isJelly){f.group.rotation.y=Math.sin(time*.22+phase)*.12;f.group.rotation.z=Math.sin(time*.6+phase)*.025;}
   else {f.group.rotation.z=f.pitch+Math.sin(happyAge*12)*happiness*.07;f.group.rotation.x=(f.bank||0)+Math.sin(happyAge*9)*happiness*.06;}
   const effort=launching?1+launchBoost*1.7:responding?1.2:1+happiness*.6;f.strokeTime+=dt*effort;
   poseOceanDrawing(f,time,phase);
   f.group.scale.setScalar(scale*(f.arrival?THREE.MathUtils.lerp(.65,1,THREE.MathUtils.smoothstep(arrivalAge,REVEAL_TIME,REVEAL_TIME+.3)):1));
   if(isJelly){const pulse=.965+Math.sin(time*1.5+phase)*.035;f.group.scale.x*=pulse;f.group.scale.z*=pulse;}
  }
  if(!preview&&dt){
   contactBodies.length=0;
   for(let i=0;i<fishObjects.length;i++){
    const f=fishObjects[i];
    if(!f.group.visible)continue;
    const idx=contactBodies.length;
    const b=acquireBody(idx,f);
    contactBodies.push(b);
    let bp=beforePositions[idx];
    if(!bp){bp=new THREE.Vector3();beforePositions[idx]=bp;}
    bp.copy(b.position);
   }
   state.contactCorrection=resolveContacts(contactBodies,confine);
   for(let i=0;i<contactBodies.length;i++){
    const b=contactBodies[i],f=b.fish;
    // Ease small safety corrections into the visible model. The offset stays
    // inside the collision padding, and never feeds back into swim steering.
    f.contactOffset.multiplyScalar(Math.exp(-dt*8));
    if(f.visibleStarted)f.contactOffset.sub(deltaVec.subVectors(b.position,beforePositions[i])).clampLength(0,.04*Math.min(f.group.scale.x,f.group.scale.y,f.group.scale.z));
    f.model.position.copy(f.contactOffset).applyQuaternion(invQuat.copy(f.group.quaternion).invert()).divide(f.group.scale);
    f.visibleStarted=true;
   }
  }
  }
  for(const [id,pet] of pettings){
   const age=time-pet.startedAt;pet.effect.update(age,fishObjects.find(f=>f.fish.id===id));
   if(age>=PET_DURATION){pet.effect.dispose();pettings.delete(id);}
  }
  if(state.bubbleMesh&&state.bubbles){
   const bm=state.bubbleMesh.instanceMatrix.array;
   for(let i=0;i<state.bubbles.length;i++){
    const d=state.bubbles[i],o=i*16;
    bm[o+12]=d.x+Math.sin(time*.3+i)*.2;
    bm[o+13]=((d.y+time*d.speed+6)%15)-6;
   }
   state.bubbleMesh.instanceMatrix.needsUpdate=true;
  }
  state.jellies?.forEach((j,i)=>{const a=i*2.5+time*.083;j.group.position.set([-7.2,7.6,-2.4][i]+Math.sin(a)*1.3,1.5+i*.52+.31*Math.sin(time*.61+i),[-6,-8,-12][i]+Math.cos(a)*.72);j.group.rotation.z=.1*Math.sin(a);j.update(time);});if(state.sandUniform)state.sandUniform.value=time;if(state.surfaceClock)state.surfaceClock.value=time;
  if(pelletGroup&&time>=feedUntil)clearPellets();
  if(pelletGroup&&delta){
   const matrix=pelletGroup.instanceMatrix.array;
   for(let i=0;i<pelletHeights.length;i++){
    pelletHeights[i]-=delta*(.5+i*.015);
    matrix[i*16+13]=pelletHeights[i]>-.8?pelletHeights[i]:-100;
   }
   pelletGroup.instanceMatrix.needsUpdate=true;
  }
  life?.update(time,state.bounds);scene.userData.oceanTime=time;if(delta)dive?.update(delta);if(dive){
   let shrinkCount=0;
   for(const f of fishObjects){
    if(!f.group.visible)continue;
    const near=THREE.MathUtils.smoothstep(f.group.position.distanceTo(dive.camera.position),.85,3.15);
    let saved=shrinkScales[shrinkCount];
    if(!saved){saved=new THREE.Vector3();shrinkScales[shrinkCount]=saved;}
    shrinkGroups[shrinkCount]=f.group;saved.copy(f.group.scale);shrinkCount++;
    f.group.scale.multiplyScalar(.79*Math.max(.001,near));
   }
   renderer.render(scene,dive.camera);for(let i=0;i<shrinkCount;i++)shrinkGroups[i].scale.copy(shrinkScales[i]);
  }else renderer.render(scene,camera);state.time=time;
 }
 frame=requestAnimationFrame(animate);
 return {
  setFish,feed,startPatrol:startDive,endPatrol:endDive,state,
  capture(){renderer.render(scene,camera);return canvas.toDataURL('image/png');},
  setPaused(value){paused=value;state.paused=value;last=null;},
  setSuspended(value){suspended=value;last=null;},
  dispose(){
   if(!alive)return;
   alive=false;version++;cancelAnimationFrame(frame);observer.disconnect();
   if(import.meta.env.DEV&&window.__littleOcean===state)delete window.__littleOcean;
   canvas.removeEventListener('click',tap);
   endDive();input.dispose();clearPellets();life?.dispose();state.jellies?.forEach(j=>j.dispose());
   fishObjects.forEach(disposeOceanDrawing);fishObjects=[];state.fishObjects=fishObjects;sepMap.clear();bodyPool.length=0;sepBodies.length=0;contactBodies.length=0;shrinkGroups.length=0;
   arrivals.forEach(effect=>effect.dispose());arrivals.clear();
   pettings.forEach(pet=>pet.effect.dispose());pettings.clear();
   owned.forEach(resource=>resource.dispose());reefAsset?.release();
   scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();
  }
 };
}
export default function Aquarium(props){return <StageRecovery Scene={Ocean} {...props}/>;}
function Ocean({onRefused,onGraphicsLost,fish,paused=false,suspended=false,feedSignal=0,preview=false,onTap,onReady,controlRef,arrivalId,onArrivalStarted}){
 const host=useRef(null),engine=useRef(null),callbacks=useRef({onTap,onReady,onArrivalStarted}),[error,setError]=useState(''),[ready,setReady]=useState(false);callbacks.current={onTap,onReady,onArrivalStarted};
 useEffect(()=>{try{engine.current=startStage(createOcean,host.current,{preview,onRefused,onGraphicsLost,onTap:()=>callbacks.current.onTap?.(),onArrivalStarted:id=>callbacks.current.onArrivalStarted?.(id),onReady:()=>{setReady(true);callbacks.current.onReady?.();},onError:e=>{console.error(e);setError('The ocean could not load. Please refresh and try again.');}},'aquarium');if(controlRef)controlRef.current=engine.current;}catch(e){console.error(e);setError('Your browser could not start 3D. Try a browser with WebGL enabled.');}return()=>{engine.current?.dispose();if(controlRef?.current===engine.current)controlRef.current=null;engine.current=null;};},[preview]);
 useEffect(()=>{engine.current?.setFish(fish,{arrivalId});},[fish,arrivalId,preview]);useEffect(()=>engine.current?.setPaused(paused),[paused,preview]);useEffect(()=>engine.current?.setSuspended(suspended),[suspended,preview]);useEffect(()=>{if(feedSignal)engine.current?.feed();},[feedSignal,preview]);
 return <div ref={host} className={`ocean-canvas ${preview?'fish-preview':''}`} data-ready={ready} data-fish-count={fish.length}>{!ready&&!error&&<div className="ocean-loading"><span className="loading-bubble"/>Waking up the ocean…</div>}{error&&<div className="ocean-loading error">{error}</div>}</div>;
}
