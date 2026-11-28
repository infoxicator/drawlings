import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {isOnSafariRoad} from './safariRoad.js';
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
    if(geometry.index){
     let start=0;
     const foliage=[];
     for(const mesh of meshes){
      const end=start+mesh.geometry.index.count;
      if(/^(Grasses_and_sedges|Flower_stems|Meadow_flowers)$/.test(mesh.name))foliage.push([start,end]);
      start=end;
     }
     if(foliage.length)batch.userData.roadFoliage=foliage;
    }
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
export function resizeMeadowCoats(scene){
 const images=new Map();
 scene.traverse(o=>{
  const map=o.material?.map,image=map?.image;
  if(map?.name!=='coat'||!image||image.width<=500)return;
  if(!images.has(image)){
   const canvas=document.createElement('canvas');canvas.width=500;canvas.height=image.height/2;
   const ctx=canvas.getContext('2d');ctx.imageSmoothingQuality='high';
   ctx.drawImage(image,0,0,canvas.width,canvas.height);images.set(image,canvas);
  }
  map.image=images.get(image);map.needsUpdate=true;
 });
 for(const image of images.keys())image.close?.();
}

function clearRoadFoliage(mesh){
 const {geometry}=mesh,{roadFoliage:ranges}=mesh.userData;
 if(mesh.userData.roadDrawCount===undefined){
  const indices=geometry.index.array,points=geometry.attributes.position;
  const removed=[],center=new THREE.Vector3();
  let kept=0,range=0;
  mesh.updateWorldMatrix(true,false);
  for(let i=0;i<indices.length;i+=3){
   const a=indices[i],b=indices[i+1],c=indices[i+2];
   while(range<ranges.length&&i>=ranges[range][1])range++;
   if(range<ranges.length&&i>=ranges[range][0]){
    center.set((points.getX(a)+points.getX(b)+points.getX(c))/3,
     (points.getY(a)+points.getY(b)+points.getY(c))/3,
     (points.getZ(a)+points.getZ(b)+points.getZ(c))/3).applyMatrix4(mesh.matrixWorld);
    if(isOnSafariRoad(center.x,center.z)){removed.push(a,b,c);continue;}
   }
   indices[kept++]=a;indices[kept++]=b;indices[kept++]=c;
  }
  // Keep the original triangles at the end for the regular zoo and reuse its GPU buffers.
  indices.set(removed,kept);
  geometry.index.needsUpdate=true;
  mesh.userData.roadDrawCount=kept;
 }
 const {start,count}=geometry.drawRange;
 geometry.setDrawRange(0,mesh.userData.roadDrawCount);
 return ()=>geometry.setDrawRange(start,count);
}

export function startSafariHabitat(model){
 const scale=model.scale.clone(),restore=[()=>model.scale.copy(scale)],clock={value:0};
 model.scale.set(scale.x*COURSE_SCALE_X,scale.y,scale.z*COURSE_SCALE_Z);
 model.traverse(mesh=>{
  if(mesh.userData.roadFoliage)restore.push(clearRoadFoliage(mesh));
  if(!mesh.isMesh||mesh.name!=='Water')return;
  const original=mesh.material,water=original.clone();
  water.roughness=.72;
  water.onBeforeCompile=shader=>{
   shader.uniforms.safariTime=clock;
   shader.vertexShader='varying vec2 safariWater;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nsafariWater=(modelMatrix*vec4(position,1.0)).xz;');
   shader.fragmentShader='uniform float safariTime;varying vec2 safariWater;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 ripples=safariWater/vec2(${COURSE_SCALE_X},${COURSE_SCALE_Z})-vec2(5.0,0.8);
    float slow=sin(ripples.x*6.1+ripples.y*12.0-safariTime*1.5);
    float crossWave=sin(ripples.x*12.8-ripples.y*16.4+safariTime*1.78);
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
