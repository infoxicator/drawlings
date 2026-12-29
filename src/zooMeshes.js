import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {COURSE_SCALE_X,COURSE_SCALE_Z} from './safariCourse.js';

// The meadow has many small, stationary rocks and tufts. Draw matching
// materials together while the animal skeletons keep their own draw calls.
export function batchHabitat(scene){
 const parents=[],replaced=new Set();
 scene.traverse(o=>{
  if(o.children.some(c=>c.isMesh))parents.push(o);
  if(o.isMesh){
   o.castShadow=/^(Oak|Bark|Outcrops|Birch|Pine)/.test(o.name);
   o.receiveShadow=!o.name.startsWith('Wooded_hills');
  }
 });
 for(const parent of parents){
  const groups=new Map();
  for(const mesh of parent.children){
   if(!mesh.isMesh||mesh.children.length||mesh.material.transparent)continue;
   const key=[mesh.material.uuid,mesh.castShadow,mesh.receiveShadow].join('/');
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(mesh);
  }
  for(const meshes of groups.values()){
   if(meshes.length<2)continue;
   const pieces=meshes.map(mesh=>{
    mesh.updateMatrix();
    return mesh.geometry.clone().applyMatrix4(mesh.matrix);
   });
   const geometry=mergeGeometries(pieces);
   pieces.forEach(g=>g.dispose());
   if(geometry){
    const first=meshes[0],batch=new THREE.Mesh(geometry,first.material);
    batch.name=first.name;batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;
    for(const mesh of meshes)replaced.add(mesh.geometry);
    parent.remove(...meshes);parent.add(batch);
   }
  }
 }
 scene.traverse(o=>{if(o.geometry)replaced.delete(o.geometry);});
 for(const geometry of replaced)geometry.dispose();
}

// These baked coats are used on small animals in the meadow. Full-size coats
// in portraits and every player drawing keep their original resolution.
// Near-uniform parts (nostrils, tails, beaks, horns, antennae) shrink further
// without visible change.
export function resizeMeadowCoats(scene){
 const images=new Map();
 scene.traverse(o=>{
  const map=o.material?.map,image=map?.image;
  if(map?.name!=='coat'||!image||image.width<=500)return;
  if(!images.has(image)){
   const canvas=document.createElement('canvas');canvas.width=500;canvas.height=Math.round(image.height*500/image.width);
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   let minR=255,maxR=0,minG=255,maxG=0,minB=255,maxB=0;
   for(let i=0;i<data.length;i+=16){
    const r=data[i],g=data[i+1],b=data[i+2];
    if(r<minR)minR=r;if(r>maxR)maxR=r;
    if(g<minG)minG=g;if(g>maxG)maxG=g;
    if(b<minB)minB=b;if(b>maxB)maxB=b;
   }
   let result=canvas;
   if(Math.max(maxR-minR,maxG-minG,maxB-minB)<=30){
    result=document.createElement('canvas');result.width=64;result.height=Math.round(image.height*64/image.width);
    const small=result.getContext('2d');small.imageSmoothingQuality='high';
    small.drawImage(canvas,0,0,result.width,result.height);
   }
   images.set(image,result);
  }
  map.image=images.get(image);map.needsUpdate=true;
 });
 for(const image of images.keys())image.close?.();
}

const UV_NAMES=['uv','uv1','uv2'];

// Prepare cached animal models for the meadow: downscale baked coats, replace
// the physical specular shader on matte coats with MeshStandardMaterial, drop
// unused UV attributes, and (in compact/console mode) bake the static
// WalkingStance morph target into the mesh to avoid RGBA32F array textures.
export function prepareMeadowAnimal(scene,{compact=false}={}){
 resizeMeadowCoats(scene);
 let hasLayout=false;
 scene.traverse(o=>{if(o.userData?.drawingPanels)hasLayout=true;});
 const neededUvs=new Map(),replacedMaterials=new Map(),normal=new THREE.Vector3();
 scene.traverse(o=>{
  if(!o.isMesh)return;
  const geometry=o.geometry;
  if(compact&&o.morphTargetDictionary?.WalkingStance!==undefined){
   const index=o.morphTargetDictionary.WalkingStance;
   const position=geometry.attributes.position,morphPosition=geometry.morphAttributes.position?.[index];
   if(morphPosition){
    for(let i=0;i<position.count;i++)
     position.setXYZ(i,position.getX(i)+morphPosition.getX(i),position.getY(i)+morphPosition.getY(i),position.getZ(i)+morphPosition.getZ(i));
    position.needsUpdate=true;
   }
   const normals=geometry.attributes.normal,morphNormal=geometry.morphAttributes.normal?.[index];
   if(normals&&morphNormal){
    for(let i=0;i<normals.count;i++){
     normal.set(normals.getX(i)+morphNormal.getX(i),normals.getY(i)+morphNormal.getY(i),normals.getZ(i)+morphNormal.getZ(i)).normalize();
     normals.setXYZ(i,normal.x,normal.y,normal.z);
    }
    normals.needsUpdate=true;
   }
   geometry.morphAttributes={};
   delete o.morphTargetDictionary;
   delete o.morphTargetInfluences;
  }
  if(o.material?.isMeshPhysicalMaterial&&!o.material.transparent&&!o.material.clearcoat&&!o.material.transmission){
   const original=o.material;
   if(!replacedMaterials.has(original)){
    replacedMaterials.set(original,new THREE.MeshStandardMaterial({
     name:original.name,color:original.color,map:original.map,
     roughness:Math.min(1,original.roughness+.04),metalness:original.metalness,
     side:original.side,vertexColors:original.vertexColors,
    }));
   }
   o.material=replacedMaterials.get(original);
  }
  let keep=neededUvs.get(geometry);
  if(!keep){keep=new Set();neededUvs.set(geometry,keep);}
  if(!compact)keep.add('uv');
  const channel=o.material?.map?.channel;
  if(channel!==undefined&&UV_NAMES[channel])keep.add(UV_NAMES[channel]);
  if(/^(Paint|Mapped)_/.test(o.name)){
   if(hasLayout)keep.add('uv2');else{keep.add('uv');keep.add('uv1');}
  }
 });
 for(const [geometry,keep] of neededUvs){
  for(const name of UV_NAMES)if(geometry.attributes[name]&&!keep.has(name))geometry.deleteAttribute(name);
 }
 for(const original of replacedMaterials.keys())original.dispose();
}

export function startSafariHabitat(model,fog,sun){
 const scale=model.scale.clone(),restore=[()=>model.scale.copy(scale)],clock={value:0};
 model.scale.set(scale.x*COURSE_SCALE_X,scale.y,scale.z*COURSE_SCALE_Z);
 const {near,far}=fog;
 fog.near=42;fog.far=112;
 restore.push(()=>Object.assign(fog,{near,far}));
 const camera=sun.shadow.camera,position=sun.position.clone();
 const shadow={left:camera.left,right:camera.right,top:camera.top,bottom:camera.bottom,far:camera.far};
 Object.assign(camera,{left:-72,right:72,top:60,bottom:-60,far:158});
 sun.position.multiplyScalar(4);
 camera.updateProjectionMatrix();
 restore.push(()=>{sun.position.copy(position);Object.assign(camera,shadow);camera.updateProjectionMatrix();});
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  if(mesh.name==='Meadow_and_animal_trails'){
   const original=mesh.material,meadow=original.clone();
   meadow.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
     '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv *= 3.45;\n#endif');
   };
   mesh.material=meadow;
   restore.push(()=>{mesh.material=original;meadow.dispose();});
   return;
  }
  if(mesh.name!=='Water'){
   const visible=mesh.visible;
   mesh.visible=false;restore.push(()=>{mesh.visible=visible;});
   return;
  }
  const original=mesh.material,water=original.clone();
  water.roughness=.72;
  water.onBeforeCompile=shader=>{
   shader.uniforms.safariTime=clock;
   shader.vertexShader='varying vec2 safariWater;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nsafariWater=(modelMatrix*vec4(position,1.0)).xz;');
   shader.fragmentShader='uniform float safariTime;varying vec2 safariWater;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 ripples=safariWater/vec2(${COURSE_SCALE_X},${COURSE_SCALE_Z})-vec2(5.0,0.8);
    float slow=sin(ripples.x*19.1+ripples.y*39.0-safariTime*1.5);
    float crossWave=sin(ripples.x*37.8-ripples.y*49.4+safariTime*1.78);
    float highlights=smoothstep(1.25,1.91,slow+crossWave);
    float edge=length(ripples/vec2(2.64,1.37));
    float rings=sin(edge*126.0-safariTime*1.4+0.7*slow);
    float bank=smoothstep(.83,1.0,edge)*smoothstep(.71,.99,rings);
    diffuseColor.rgb *= .93 + .07*slow;
    diffuseColor.rgb += vec3(.22,.31,.25)*(highlights*.19+bank*.095);
   `);
  };
  mesh.material=water;
  restore.push(()=>{mesh.material=original;water.dispose();});
 });
 return {update(time){clock.value=time;},dispose(){for(const undo of restore)undo();}};
}
