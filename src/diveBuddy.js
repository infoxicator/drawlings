import * as THREE from 'three';
import {demoCanvas} from './artCatalogue.js';

// The hatchling uses the same printable-model UVs as the aquarium's resident fish.
export function createBuddy(template){
  const group=template.getObjectByName('Fish_tropical').clone(true);
  const texture=new THREE.CanvasTexture(demoCanvas('tropical',4,''));
  texture.flipY=false;texture.colorSpace=THREE.SRGBColorSpace;
  const paint=new THREE.MeshStandardMaterial({map:texture,roughness:.55,side:THREE.DoubleSide});
  let tail;
  group.traverse(o=>{if(o.isMesh&&o.name.startsWith('Paint_'))o.material=paint;if(o.name.startsWith('Paint_Tail_'))tail=o;});
  group.name='Reef helper';group.scale.setScalar(.31);group.visible=false;
  const goal=new THREE.Vector3(),travel=new THREE.Vector3();
  return {group,update(sub,shells,t,dt){
    let nearest=null,best=3.8;
    for(const s of shells){
      const d=s.m.position.distanceTo(sub.position);
      if(s.m.visible&&d<best){nearest=s;best=d;}
    }
    if(nearest)goal.copy(nearest.m.position);
    else goal.set(1.25,.38+.18*Math.sin(t*2.1),-.66).applyQuaternion(sub.quaternion).add(sub.position);
    travel.copy(goal).sub(group.position);
    if(travel.length()>.03){
      const want=Math.atan2(-travel.z,travel.x);
      group.rotation.y+=Math.atan2(Math.sin(want-group.rotation.y),Math.cos(want-group.rotation.y))*(1-Math.exp(-dt*5));
      group.position.addScaledVector(travel,Math.min(1,dt*5/Math.max(.65,travel.length())));
    }
    if(tail)tail.rotation.y=.35*Math.sin(t*11);
    return nearest&&nearest.m.position.distanceTo(group.position)<.45?nearest:null;
  },dispose(){group.removeFromParent();texture.dispose();paint.dispose();}};
}
