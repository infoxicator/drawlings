import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const habitatCache=new WeakMap();

// The meadow has many small, stationary rocks and tufts. Draw matching
// materials together while the animal skeletons keep their own draw calls.
export function zooMeshes(scene){
 if(habitatCache.has(scene))return habitatCache.get(scene);
 const model=scene.clone(true),parents=[];
 model.traverse(o=>{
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
    parent.remove(...meshes);parent.add(batch);
   }
  }
 }
 habitatCache.set(scene,model);
 return model;
}
