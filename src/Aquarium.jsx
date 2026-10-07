import React, {useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {demoCanvas,seededRandom} from './fish.js';
import {advancePhase,cruisePoint,turnToward,SWIM_SPEED} from './swimming.js';
const loader=new GLTFLoader(),assets=new Map();
function asset(name){if(!assets.has(name))assets.set(name,loader.loadAsync(`/models/${name}.glb?v=4`).catch(e=>{assets.delete(name);throw e;}));return assets.get(name);}
function imageCanvas(fish){if(!fish.artwork)return Promise.resolve(demoCanvas(fish.type,fish.palette||0,fish.name));return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=fish.artwork;});}
const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
export function createOcean(host,{preview=false,onSelect,onReady,onError}={}){
 const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(preview?38:40,1,.1,100);
 camera.position.set(0,preview?.15:1.1,preview?6.2:18);camera.lookAt(0,preview?0:-.2,0);
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:preview,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.setClearColor('#081736',preview?0:1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NeutralToneMapping;renderer.toneMappingExposure=1.05;host.appendChild(renderer.domElement);
 renderer.domElement.setAttribute('aria-label',preview?'3D preview of your coloured fish':'Interactive 3D aquarium with your hand-coloured fish');
 scene.add(new THREE.HemisphereLight('#c5e5ff','#4c637b',1.8));const sun=new THREE.DirectionalLight('#fff5e5',1.7);sun.position.set(-3,8,10);scene.add(sun);const fill=new THREE.DirectionalLight('#6eb9ff',.75);fill.position.set(8,3,-4);scene.add(fill);
 let alive=true,paused=false,time=0,last=performance.now(),fishObjects=[],version=0,frame,feedUntil=0,food=null,hovered=null;
 const raycaster=new THREE.Raycaster(),mouse=new THREE.Vector2();const owned=new Set(),r=seededRandom(77);let pelletGroup;
 const state={scene,camera,renderer,ready:false,fishObjects,paused:false,feedCount:0};if(import.meta.env.DEV&&!preview)window.__littleOcean=state;
 if(!preview){
  scene.fog=new THREE.FogExp2('#112147',.026);
  const bg=new THREE.Mesh(new THREE.PlaneGeometry(100,60),new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:`varying vec2 vUv;void main(){vec3 col=mix(vec3(.018,.025,.11),vec3(.055,.13,.28),vUv.y);float glow=exp(-length((vUv-vec2(.37,.83))*vec2(2.,1.))*5.);col+=vec3(.025,.06,.09)*glow;gl_FragColor=vec4(col,1.);}`,depthWrite:false}));bg.position.z=-25;scene.add(bg);
  for(let i=0;i<8;i++){
   const beam=new THREE.Mesh(new THREE.PlaneGeometry(.9+r()*1.7,23),new THREE.ShaderMaterial({vertexShader:vertex,fragmentShader:`varying vec2 vUv;void main(){float a=pow(sin(vUv.x*3.14159),2.)*vUv.y*.055;gl_FragColor=vec4(.48,.7,1.,a);}`,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));beam.position.set(-8+i*2.4,3,-7-r()*5);beam.rotation.z=-.23;scene.add(beam);
  }
  asset('reef').then(g=>{if(!alive)return;const reef=g.scene.clone(true);reef.traverse(o=>{if(!o.isMesh)return;o.material=o.material.clone();owned.add(o.material);o.material.emissive=o.material.color.clone();o.material.emissiveIntensity=.08;o.material.side=THREE.DoubleSide;
   if(o.name.includes('Sand')){o.material.color.set('#c29b62');o.material.emissive.set('#826c4c');o.material.emissiveIntensity=.16;o.material.roughness=1;o.material.onBeforeCompile=s=>{s.uniforms.oceanTime={value:0};state.sandUniform=s.uniforms.oceanTime;s.vertexShader='varying vec3 vSand;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSand=position;');s.fragmentShader='uniform float oceanTime;varying vec3 vSand;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat ripple=sin(vSand.x*7.+sin(vSand.z*2.)+oceanTime*.6)*sin(vSand.z*5.+sin(vSand.x*2.)-oceanTime*.4);diffuseColor.rgb *= .92 + .16*pow(abs(ripple),8.);');};}
  });scene.add(reef);state.reefObject=reef;reef.scale.x=Math.min(1,state.bounds/13);state.reefLoaded=true;}).catch(onError);
  const bubbleCanvas=document.createElement('canvas');bubbleCanvas.width=bubbleCanvas.height=64;const c=bubbleCanvas.getContext('2d');c.strokeStyle='rgba(180,230,255,.6)';c.lineWidth=2;c.beginPath();c.arc(32,32,23,0,Math.PI*2);c.stroke();c.strokeStyle='rgba(240,255,255,.8)';c.lineWidth=3;c.beginPath();c.arc(32,32,20,3.8,4.9);c.stroke();const bt=new THREE.CanvasTexture(bubbleCanvas);owned.add(bt);
  state.bubbles=[];for(let i=0;i<37;i++){const b=new THREE.Sprite(new THREE.SpriteMaterial({map:bt,transparent:true,opacity:.3+r()*.35,depthWrite:false}));owned.add(b.material);const scale=.04+r()*.16;b.scale.setScalar(scale);b.userData={x:(r()-.5)*25,y:r()*15-6,z:r()*10-6,speed:.14+r()*.25};scene.add(b);state.bubbles.push(b);}
  const positions=new Float32Array(220*3);for(let i=0;i<positions.length;i+=3){positions[i]=(r()-.5)*32;positions[i+1]=(r()-.5)*16;positions[i+2]=(r()-.5)*15;}const dust=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(positions,3)),new THREE.PointsMaterial({color:'#9ab6e4',size:.025,transparent:true,opacity:.35,depthWrite:false}));scene.add(dust);
  // Small translucent jellyfish add depth behind the children's fish.
  for(let j=0;j<2;j++){const jelly=new THREE.Group();jelly.position.set(j?9:-10,2+j,-7);const material=new THREE.MeshPhysicalMaterial({color:j?'#f3adc9':'#96e3e0',transparent:true,opacity:.24,roughness:.35,side:THREE.DoubleSide,depthWrite:false});owned.add(material);const dome=new THREE.Mesh(new THREE.SphereGeometry(.5,24,16,0,Math.PI*2,0,Math.PI*.58),material);jelly.add(dome);
   for(let k=0;k<7;k++){const points=[];for(let l=0;l<12;l++)points.push(new THREE.Vector3((k-3)*.09+Math.sin(l*.6+k)*.06,-l*.15,Math.cos(k)*.1));jelly.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),24,.012,4,false),material));}scene.add(jelly);(state.jellies??=[]).push(jelly);}
 }
 function resize(){const {width,height}=host.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();state.bounds=Math.max(2.3,camera.aspect*6.5);if(state.reefObject)state.reefObject.scale.x=Math.min(1,state.bounds/13);fishObjects.forEach(f=>f.started=false);}
 const observer=new ResizeObserver(resize);observer.observe(host);resize();
 async function setFish(fishes){const token=++version;try{
  const loaded=await Promise.all(fishes.map(async(f,i)=>{const [g,img]=await Promise.all([asset(f.legacyModel?`legacy-${f.legacyModel}`:f.type),imageCanvas(f)]);const source=g.scene.getObjectByName(`Fish_${f.legacyModel||f.type}`);if(!source)throw new Error('A fish model could not be loaded.');const model=source.clone(true);model.position.set(0,0,0);const texture=new THREE.CanvasTexture(img);texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());let tail;const tentacles=[],materials=[],pectoral=[],swimUniforms=[];
   model.traverse(o=>{if(!o.isMesh)return;o.userData.fishId=f.id;if(o.name.startsWith('Paint_')||o.name.startsWith('Mouth_')){const mat=new THREE.MeshStandardMaterial({map:texture,color:'white',roughness:.9,metalness:0,emissiveMap:texture,emissive:'#ffffff',emissiveIntensity:.16,side:THREE.DoubleSide});const clock={value:0},amplitude={value:0},origin={value:o.position.x};swimUniforms.push({clock,amplitude});
    mat.onBeforeCompile=shader=>{shader.uniforms.swimClock=clock;shader.uniforms.swimAmplitude=amplitude;shader.uniforms.swimOrigin=origin;shader.vertexShader='uniform float swimClock;uniform float swimAmplitude;uniform float swimOrigin;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nfloat bodyX=position.x+swimOrigin;float tailWeight=1.-smoothstep(-1.5,.65,bodyX);float bend=sin(swimClock-bodyX*3.1)*swimAmplitude*tailWeight*tailWeight;transformed.${f.type==='dolphin'?'y':'z'}+=bend;`);};mat.customProgramCacheKey=()=>f.type==='dolphin'?'dolphin-bend':'fish-bend';
    o.material=mat;materials.push(mat);}if(o.name.startsWith('Paint_Tail_'))tail=o;if(o.name.startsWith('Paint_Tentacle_'))tentacles.push(o);if(o.name.startsWith('Paint_Pectoral_'))pectoral.push(o);});
   const prior=fishObjects.find(p=>p.fish.id===f.id);const index=prior?.index??(f.id.startsWith('sample-')?Number(f.id.split('-')[1])-1:Math.max(7,...fishObjects.map(p=>p.index))+1+i);const group=new THREE.Group();group.add(model);const phase=prior?.phase??index*2.399,depth=preview?0:prior?.z??(index%3-1)*2.1;const size=preview?1:prior?.size??(f.type==='dolphin'?1.75:f.artwork?1.45:index===0?1.65:1.05+(index%4)*.17);group.scale.setScalar(size);group.userData.fishId=f.id;if(prior){group.position.copy(prior.group.position);group.rotation.copy(prior.group.rotation);group.scale.copy(prior.group.scale);}
   return {fish:f,group,model,tail,tentacles,pectoral,swimUniforms,texture,materials,phase,swimPhase:prior?.swimPhase??phase+.35,size,velocity:prior?.velocity.clone()??new THREE.Vector3(),avoidance:prior?.avoidance.clone()??new THREE.Vector3(),started:prior?.started??false,pitch:prior?.pitch??0,bank:prior?.bank??0,baseY:preview?0:prior?.baseY??[1.45,-.65,2.7,-1.6][Math.floor(index/4)%4]+Math.sin(index*2.8)*.8,z:depth,index};
  }));
  if(!alive||token!==version){loaded.forEach(disposeFish);return;}
  fishObjects.forEach(f=>{scene.remove(f.group);disposeFish(f);});fishObjects=loaded;state.fishObjects=loaded;loaded.forEach(f=>scene.add(f.group));state.ready=true;onReady?.();
 }catch(e){onError?.(e);}}
 function disposeFish(f){f.texture.dispose();f.materials.forEach(m=>m.dispose());}
 function feed(x=0,y=1){if(preview)return;feedUntil=time+8;food=new THREE.Vector3(x,y,2);state.feedCount++;if(pelletGroup){scene.remove(pelletGroup);pelletGroup.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});}pelletGroup=new THREE.Group();for(let i=0;i<20;i++){const p=new THREE.Mesh(new THREE.SphereGeometry(.035,6,4),new THREE.MeshBasicMaterial({color:'#f4d699'}));p.position.set(x+(r()-.5)*1.4,5+r()*2,2+(r()-.5)*1.5);pelletGroup.add(p);}scene.add(pelletGroup);}
 function hit(event){const box=renderer.domElement.getBoundingClientRect();mouse.set((event.clientX-box.left)/box.width*2-1,-(event.clientY-box.top)/box.height*2+1);raycaster.setFromCamera(mouse,camera);return raycaster.intersectObjects(fishObjects.map(f=>f.group),true)[0];}
 const pointermove=e=>{if(preview)return;const obj=hit(e);hovered=obj?.object.userData.fishId;host.style.cursor=hovered?'pointer':'default';};const click=e=>{if(preview)return;const obj=hit(e);if(obj)onSelect?.(obj.object.userData.fishId);};host.addEventListener('pointermove',pointermove);host.addEventListener('click',click);
 function animate(now){if(!alive)return;frame=requestAnimationFrame(animate);const delta=Math.min((now-last)/1000,.25);last=now;if(!paused)time+=delta;
  // Cruise through the tank, with gentle separation and gradual changes in heading.
  const dt=paused?0:delta,feeding=time<feedUntil&&food;
  for(const f of fishObjects){
   const phase=f.phase,isJelly=f.fish.type==='jellyfish',isDolphin=f.fish.type==='dolphin';
   const scale=f.size*(preview?1:Math.min(1,state.bounds/7));
   const depthRadius=isJelly?.3:isDolphin?2.8:2.15+(f.index%3)*.2;
   const farZ=f.z+depthRadius,projectedBound=(camera.position.z-farZ)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
   const span=Math.max(.3,Math.min(state.bounds,projectedBound)-scale*1.65-.2);
   f.swimPhase=advancePhase(f.swimPhase,dt,span,depthRadius,SWIM_SPEED[f.fish.type]*(.92+(f.index%3)*.09));
   const point=cruisePoint(f.swimPhase,span,depthRadius,f.baseY,f.z);
   if(isJelly){point.x=span*.65*Math.sin(f.swimPhase);point.y=f.baseY+.24*Math.sin(time*.65+phase);}
   let target=new THREE.Vector3(point.x,point.y,point.z);
   if(feeding){const blend=Math.min(1,(feedUntil-time)/2);target.lerp(new THREE.Vector3(food.x+((f.index%3)-1)*2.5,food.y+((Math.floor(f.index/3)%3)-1)*1.55,food.z+Math.sin(phase)*.8),blend);}
   if(preview)target.set(0,0,0);
   if(!preview&&!feeding){
    const separate=new THREE.Vector3();
    for(const other of fishObjects){if(other===f||!other.started)continue;const away=f.group.position.clone().sub(other.group.position),distance=away.length(),room=(scale+other.group.scale.x)*.80;if(distance>.01&&distance<room){away.normalize().multiplyScalar((room-distance)*.55);separate.add(away);}}
    f.avoidance.lerp(separate,1-Math.exp(-dt*1.2));target.add(f.avoidance);
   }
   const maxX=Math.max(.25,Math.min(state.bounds,(camera.position.z-target.z)*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect)-scale*1.62);
   target.x=THREE.MathUtils.clamp(target.x,-maxX,maxX);
   let yaw=preview?.12:Math.atan2(-point.dz,point.dx),pitch=f.pitch||0;
   if(!f.started){f.group.position.copy(target);f.group.rotation.y=yaw;f.started=true;}
   else if(dt){
    const before=f.group.position.clone();f.group.position.lerp(target,1-Math.exp(-dt*(feeding?1.15:3.2)));
    const velocity=f.group.position.clone().sub(before).divideScalar(dt);f.velocity.lerp(velocity,1-Math.exp(-dt*3));
    if(!preview&&f.velocity.length()>.045){yaw=Math.atan2(-f.velocity.z,f.velocity.x);pitch=Math.atan2(f.velocity.y,Math.hypot(f.velocity.x,f.velocity.z));}
    const previousYaw=f.group.rotation.y;f.group.rotation.y=turnToward(previousYaw,yaw,dt,feeding?1.25:1.0);
    f.pitch=pitch;f.bank=THREE.MathUtils.lerp(f.bank||0,THREE.MathUtils.clamp((f.group.rotation.y-previousYaw)/dt*.10,-.12,.12),1-Math.exp(-dt*2));
   }
   if(preview)f.group.rotation.y=.12+Math.sin(time*.25)*.10;
   if(isJelly){f.group.rotation.y=Math.sin(time*.22+phase)*.12;f.group.rotation.z=Math.sin(time*.6+phase)*.025;}
   else {f.group.rotation.z=THREE.MathUtils.clamp(pitch,-.12,.12);f.group.rotation.x=f.bank||0;}
   const effort=feeding?1.2:1,beat=time*(isDolphin?3.0:f.fish.type==='puffer'?5.2:4.0)*effort+phase;
   f.swimUniforms.forEach(u=>{u.clock.value=beat;u.amplitude.value=isJelly?0:(isDolphin?.06:.065);});
   if(f.tail){if(isDolphin){f.tail.rotation.z=Math.sin(beat+3.6)*.13;f.tail.rotation.y=0;}else f.tail.rotation.y=Math.sin(beat+3.0)*.18;}
   f.pectoral.forEach((o,i)=>{o.rotation.x=Math.sin(beat*.65+i*Math.PI)*.055;o.rotation.y=Math.sin(beat*.5+i)*.025;});
   f.tentacles.forEach((o,i)=>{o.rotation.z=Math.sin(time*1.1+i)*.02;o.rotation.x=Math.sin(time*.7+i)*.04;});
   f.group.scale.setScalar(scale*(hovered===f.fish.id?1.025:1));
   if(isJelly){const pulse=.965+Math.sin(time*1.5+phase)*.035;f.group.scale.x*=pulse;f.group.scale.z*=pulse;}
  }
  state.bubbles?.forEach((b,i)=>{const d=b.userData;b.position.set(d.x+Math.sin(time*.3+i)*.2,((d.y+time*d.speed+6)%15)-6,d.z);});state.jellies?.forEach((j,i)=>{j.position.y=2+i+Math.sin(time*.45+i)*.4;j.scale.setScalar(.9+Math.sin(time*1.5+i)*.08);});if(state.sandUniform)state.sandUniform.value=time;
  if(pelletGroup&&!paused){pelletGroup.children.forEach((p,i)=>{p.position.y-=delta*(.5+i*.015);p.visible=p.position.y>-.8&&time<feedUntil;});}renderer.render(scene,camera);state.time=time;
 }
 frame=requestAnimationFrame(animate);
 return {setFish,feed,capture(){renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');},setPaused(value){paused=value;state.paused=value;},state,dispose(){alive=false;version++;cancelAnimationFrame(frame);observer.disconnect();host.removeEventListener('click',click);host.removeEventListener('pointermove',pointermove);fishObjects.forEach(disposeFish);owned.forEach(o=>o.dispose?.());scene.traverse(o=>{if(!o.isMesh||o.userData.fishId)return;if(!o.name.startsWith('Environment_'))o.geometry?.dispose();});renderer.dispose();renderer.domElement.remove();}};
}
export default function Aquarium({fish,paused=false,feedSignal=0,preview=false,onSelect,onReady,controlRef}){
 const host=useRef(null),engine=useRef(null),callbacks=useRef({onSelect,onReady}),[error,setError]=useState(''),[ready,setReady]=useState(false);callbacks.current={onSelect,onReady};
 useEffect(()=>{try{engine.current=createOcean(host.current,{preview,onSelect:id=>callbacks.current.onSelect?.(id),onReady:()=>{setReady(true);callbacks.current.onReady?.();},onError:e=>{console.error(e);setError('The ocean could not load. Please refresh and try again.');}});if(controlRef)controlRef.current=engine.current;engine.current.setFish(fish);}catch(e){console.error(e);setError('Your browser could not start 3D. Try a browser with WebGL enabled.');}return()=>{engine.current?.dispose();engine.current=null;};},[preview]);
 useEffect(()=>{engine.current?.setFish(fish);},[fish]);useEffect(()=>engine.current?.setPaused(paused),[paused]);useEffect(()=>{if(feedSignal)engine.current?.feed();},[feedSignal]);
 return <div ref={host} className={`ocean-canvas ${preview?'fish-preview':''}`} data-ready={ready} data-fish-count={fish.length}>{!ready&&!error&&<div className="ocean-loading"><span className="loading-bubble"/>Waking up the ocean…</div>}{error&&<div className="ocean-loading error">{error}</div>}</div>;
}
