import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const habitatCache=new WeakMap();

// The meadow has many small, stationary rocks and tufts. Draw matching
// materials together while the animal skeletons keep their own draw calls.
export function zooMeshes(scene){
 if(habitatCache.has(scene))return habitatCache.get(scene);
 const model=scene.clone(true),parents=[];
 model.traverse(o=>{if(o.children.some(c=>c.isMesh))parents.push(o);});
 for(const parent of parents){
  const groups=new Map();
  for(const mesh of parent.children){
   if(!mesh.isMesh||mesh.children.length||mesh.material.transparent)continue;
   if(!groups.has(mesh.material))groups.set(mesh.material,[]);
   groups.get(mesh.material).push(mesh);
  }
  for(const [material,meshes] of groups){
   if(meshes.length<2)continue;
   const pieces=meshes.map(mesh=>{
    mesh.updateMatrix();
    return mesh.geometry.clone().applyMatrix4(mesh.matrix);
   });
   const geometry=mergeGeometries(pieces);
   pieces.forEach(g=>g.dispose());
   if(geometry){parent.remove(...meshes);parent.add(new THREE.Mesh(geometry,material));}
  }
 }
 habitatCache.set(scene,model);
 return model;
}
