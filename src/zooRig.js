import * as THREE from 'three';
import {clamp} from './zooMotion.js';

// Analytic sagittal IK keeps bone lengths constant and the sole level.
export function solveLeg(dx,down,upper,lower,bend=1){
 const distance=clamp(Math.hypot(dx,down),Math.abs(upper-lower)+.0001,upper+lower-.0001);
 const direction=Math.atan2(dx,down);
 const hip=direction+bend*Math.acos(clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1));
 const knee=-bend*(Math.PI-Math.acos(clamp((upper*upper+lower*lower-distance*distance)/(2*upper*lower),-1,1)));
 return {hip,knee,ankle:-hip-knee};
}
export function createLandRig(model,type){
 model.updateMatrixWorld(true);
 const limbs=Array.from({length:4},(_,i)=>{
  const hip=model.getObjectByName(`WalkHip_${type}_${i}`),knee=model.getObjectByName(`WalkKnee_${type}_${i}`),ankle=model.getObjectByName(`WalkAnkle_${type}_${i}`);
  if(!hip||!knee||!ankle)throw new Error('Animal model is missing its four-leg rig');
  const point=hip.getWorldPosition(new THREE.Vector3());
  return {hip,knee,ankle,upper:hip.userData.upperLength,lower:hip.userData.lowerLength,sole:hip.userData.footHeight,x:point.x,y:point.y,z:point.z};
 });
 const feet=limbs.map(l=>({x:l.x,y:0,z:l.z}));
 const restDrop=Math.max(...limbs.map(l=>l.y-l.upper-l.lower-l.sole))+.014;
 return {feet,restDrop,update(values){
  values.forEach((v,i)=>{
   const l=limbs[i],reach=(l.upper+l.lower)*.32;
   const angles=solveLeg(clamp(v.x,-reach,reach),l.y-l.sole-v.y,l.upper,l.lower,i%2===0?1:-1);
   l.hip.rotation.z=angles.hip;l.knee.rotation.z=angles.knee;l.ankle.rotation.z=angles.ankle;
  });
 }};
}
