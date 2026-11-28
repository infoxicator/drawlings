import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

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
