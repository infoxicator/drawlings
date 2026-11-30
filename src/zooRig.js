import * as THREE from 'three';
import {clamp,WALK} from './zooMotion.js';

// Analytic sagittal IK keeps bone lengths constant and the sole level.
export function solveLeg(dx,down,upper,lower,bend=1){
 const distance=clamp(Math.hypot(dx,down),Math.abs(upper-lower)+.0001,upper+lower-.0001);
 const direction=Math.atan2(dx,down);
 const hip=direction+bend*Math.acos(clamp((upper*upper+distance*distance-lower*lower)/(2*upper*distance),-1,1));
 const knee=-bend*(Math.PI-Math.acos(clamp((upper*upper+lower*lower-distance*distance)/(2*upper*lower),-1,1)));
 return {hip,knee,ankle:-hip-knee};
}
export function createLandRig(model,type,profile=WALK[type]){
 model.updateMatrixWorld(true);
 const limbs=Array.from({length:4},(_,i)=>{
  const hip=model.getObjectByName(`WalkHip_${type}_${i}`),knee=model.getObjectByName(`WalkKnee_${type}_${i}`),ankle=model.getObjectByName(`WalkAnkle_${type}_${i}`);
  if(!hip||!knee||!ankle)throw new Error('Animal model is missing its four-leg rig');
  const point=hip.getWorldPosition(new THREE.Vector3());
  const fore=i%2===1;
  const distal=model.getObjectByName(`Walk${fore?'Carpus':'Hock'}_${type}_${i}`);
  const bindAngle=bone=>Math.atan2(bone.position.x,-bone.position.y);
  return {hip,knee,distal,fore,ankle,thighBind:bindAngle(knee),shinBind:bindAngle(distal||ankle),pawBind:bindAngle(ankle),upper:hip.userData.upperLength,lower:hip.userData.lowerLength,sole:hip.userData.footHeight,x:point.x,y:point.y,z:point.z};
 });
 // The paper contour and the underside of a rounded, sculpted hoof can
 // differ. Measure the contact surface in the exported bind geometry once.
 const bottoms=limbs.map(()=>Infinity);
 model.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
  const stance=mesh.morphTargetDictionary?.WalkingStance;
  const unfolded=stance===undefined?null:mesh.geometry.morphAttributes.position[stance];
  if(unfolded)mesh.morphTargetInfluences[stance]=1;
  const slots=mesh.skeleton.bones.map(b=>limbs.findIndex(l=>l.ankle===b));
  if(!slots.some(i=>i>=0))return;
  const m=mesh.matrixWorld.elements;
  for(let v=0;v<position.count;v++){
   let y=m[1]*position.getX(v)+m[5]*position.getY(v)+m[9]*position.getZ(v)+m[13];
   if(unfolded)y+=m[1]*unfolded.getX(v)+m[5]*unfolded.getY(v)+m[9]*unfolded.getZ(v);
   if(y>.22)continue;
   for(let j=0;j<4;j++){
    const i=slots[skinIndex.getComponent(v,j)];
    if(i>=0&&skinWeight.getComponent(v,j)>.87)bottoms[i]=Math.min(bottoms[i],y);
   }
  }
 });
 limbs.forEach((l,i)=>{if(Number.isFinite(bottoms[i]))l.sole=l.y-l.upper-l.lower-bottoms[i];});
 // The drawing exposes four legs by placing both far feet ahead of the
 // near pair. For walking, put each pair under the same shoulder or pelvis.
 // Skinning retains the printed rest pose and all of its drawing coordinates.
 for(let i=0;i<2;i++){
  const near=limbs[i],far=limbs[i+2];
  near.station=far.station=near.x+.14*(far.x-near.x);
  // The printed far leg is foreshortened. Retarget both sides to the same
  // segment lengths so the same foot arc gives the same joint excursion.
  // Move the joints only when posing; the skin's bind pose still fits the paper.
  far.upper=near.upper;far.lower=near.lower;
  near.shape=far.shape=near.hip.userData;
 }
 const feet=limbs.map(l=>({x:l.station,y:0,z:l.z}));
 // On separate far limbs the shoulder seam has stationary chest weights.
 // Carry that seam into the walking stance with its leg, including during turns.
 const farMeshes=[];
 model.traverse(o=>{if(o.isSkinnedMesh&&/^Paint_Far(Hind|Front)Leg/.test(o.name))farMeshes.push(o);});
 for(const mesh of farMeshes){
  const l=limbs[mesh.name.includes('Hind')?2:3];
  const bones=[...mesh.skeleton.bones],index=bones.findIndex(b=>b.name==='Rest');
  if(index<0)continue;
  const anchor=new THREE.Bone();anchor.name='GaitRoot_'+mesh.name;
  bones[index].add(anchor);bones[index]=anchor;
  mesh.skeleton=new THREE.Skeleton(bones,mesh.skeleton.boneInverses);
  l.anchor=anchor;
 }
 // Paper feet are staggered vertically to show the far side. Set the limb
 // mounts to a common standing sole so the longer legs needn't crouch.
 const soleLevel=Math.min(...limbs.map(l=>l.y-l.upper-l.lower-l.sole));
 const restDrop=soleLevel+profile.settle;
 for(const l of limbs)l.mountShift=soleLevel-(l.y-l.upper-l.lower-l.sole);
 // A little scapular travel carries the front limb forward through the
 // shoulder; the pelvis permits a smaller excursion of the hind limb.
 const p=profile;
 function shoulderTravel(i,dx){
  const fraction=i%2?p.shoulderTravel:.16;
  const limit=p.stride*fraction*.52;
  return clamp(dx*fraction,-limit,limit);
 }
 const ankleOrientation=new THREE.Quaternion(),footRotation=new THREE.Quaternion();
 const pitchAxis=new THREE.Vector3(0,0,1),verticalAxis=new THREE.Vector3(0,1,0);
 const rear=(feet[0].x+feet[2].x)*.5,front=(feet[1].x+feet[3].x)*.5;
 const pivotX=(front+rear)*.5,pivotY=limbs.reduce((sum,l)=>sum+l.y,0)/4;
 // Leave joint flexion for the longest support pose on either side. This
 // keeps the shorter leg from pulling the whole torso down once per stride.
 const endReach=p.stride*(p.duty*.5+.045);
 const walkCompression=Math.max(0,...limbs.map((l,i)=>{
  const span=l.upper+l.lower,dx=endReach-shoulderTravel(i,endReach);
  return span-Math.sqrt(Math.max(0,span*span-dx*dx))+.15*p.lift;
 }));
 return {feet,restDrop,walkCompression,wheelbase:front-rear,supportHeight(values,tilt=0){
  const c=Math.cos(tilt),s=Math.sin(tilt);
  let height=Infinity;
  for(const [i,v] of values.entries()){
   const l=limbs[i],span=l.upper+l.lower-.001;
   const pitch=v.pitch||0,travel=shoulderTravel(i,v.x);
   const hx=l.station+travel-pivotX,hy=l.y+l.mountShift-pivotY;
   const dx=l.station+v.x-l.sole*Math.sin(pitch)-(pivotX+c*hx-s*hy);
   const reach=Math.sqrt(Math.max(0,span*span-dx*dx-v.z*v.z));
   height=Math.min(height,v.y+l.sole*Math.cos(pitch)+reach-(pivotY+s*hx+c*hy));
  }
  return height;
 },update(values,tilt=0){
  // Tilt the torso about its middle. Solve each ankle in that tilted frame
  // so a shoulder dipping into contact cannot move a planted hoof.
  const c=Math.cos(tilt),s=Math.sin(tilt);
  model.rotation.z=tilt;
  model.position.x=pivotX*(1-c)+pivotY*s;
  model.position.y=pivotY*(1-c)-pivotX*s;
  values.forEach((v,i)=>{
   const l=limbs[i],pitch=v.pitch||0,travel=shoulderTravel(i,v.x);
   const ax=l.station+v.x-l.sole*Math.sin(pitch)-pivotX;
   const ay=v.y+l.sole*Math.cos(pitch)-pivotY;
   const dx=pivotX+c*ax+s*ay-l.station-travel;
   const down=l.y+l.mountShift-(pivotY-s*ax+c*ay);
   // The outside foot traces a wider arc in turns. Keep each foot on its
   // own side of the centreline while allowing the thigh to tip laterally.
   const side=clamp(v.z||0,-Math.abs(l.z)*.94,Math.abs(l.z)*.94);
   const lateral=-Math.atan2(side,down);
   const reach=Math.hypot(down,side);
   let upper=l.upper,lower=l.lower,goalX=dx,goalDown=reach,distalPitch=0,distalLength=0;
   // In the animal's local frame +X points toward its nose. The elbow
   // trails the shoulder-to-wrist line; the stifle leads the hip-to-hock line.
   const bend=l.fore?-1:1;
   if(l.distal){
    // Older lion assets contain a hind hock with the original length names.
    upper=l.shape.proximalLength??l.shape.thighLength;
    lower=l.shape.middleLength??l.shape.shinLength;
    distalLength=l.shape.distalLength??l.shape.pasternLength;
    const distance=Math.hypot(dx,reach);
    const maxAngle=Math.acos(clamp((distance**2+distalLength**2-(upper+lower-.0001)**2)/
     (2*Math.max(distance,.0001)*distalLength),-1,1));
    const restAngle=Math.abs(l.pawBind);
    const fold=feet[i].swing?Math.sin(Math.PI*feet[i].progress)**2:0;
    // At mid-swing the lower foreleg tucks back and the heel lifts.
    // Rotate about the actual hip-to-foot direction so neither joint
    // reverses as the hoof passes from behind the body to in front of it.
    distalPitch=Math.atan2(dx,reach)+bend*Math.min(maxAngle,restAngle+fold*(l.fore?p.wristFold:p.hockFold));
    goalX-=distalLength*Math.sin(distalPitch);
    goalDown-=distalLength*Math.cos(distalPitch);
   }
   const angles=solveLeg(goalX,goalDown,upper,lower,bend);
   l.hip.position.set(l.station+travel,l.y+l.mountShift,l.z);
   l.knee.position.set(upper*Math.sin(l.thighBind),-upper*Math.cos(l.thighBind),0);
   const shinEnd=l.distal||l.ankle;
   shinEnd.position.set(lower*Math.sin(l.shinBind),-lower*Math.cos(l.shinBind),0);
   if(l.anchor)l.anchor.position.set(l.station-l.x,l.mountShift,0);
   l.hip.rotation.set(lateral,0,angles.hip-l.thighBind,'XZY');
   l.knee.rotation.z=angles.knee+l.thighBind-l.shinBind;
   if(l.distal){
    l.ankle.position.set(distalLength*Math.sin(l.pawBind),-distalLength*Math.cos(l.pawBind),0);
    l.distal.rotation.z=distalPitch-l.pawBind-(angles.hip+angles.knee-l.shinBind);
   }
   ankleOrientation.setFromAxisAngle(pitchAxis,-tilt)
    .multiply(footRotation.setFromAxisAngle(verticalAxis,v.yaw||0))
    .multiply(footRotation.setFromAxisAngle(pitchAxis,pitch));
   l.ankle.quaternion.copy(l.hip.quaternion).multiply(l.knee.quaternion);
   if(l.distal)l.ankle.quaternion.multiply(l.distal.quaternion);
   l.ankle.quaternion.invert().multiply(ankleOrientation);
  });
 }};
}

// Early saved drawings have rigid leg meshes. Give them bendable joints in
// their existing rest coordinates, keeping their original texture and UVs.
export function rigLegacyLegs(model,type,meshes){
 model.updateMatrixWorld(true);
 const legs=meshes.map(mesh=>{
  const geometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geometry.computeBoundingBox();
  const center=geometry.boundingBox.getCenter(new THREE.Vector3());
  return {mesh,geometry,x:center.x,z:center.z};
 }).sort((a,b)=>Math.sign(b.z)-Math.sign(a.z)||a.x-b.x);
 for(const [i,{mesh,geometry,x,z}] of legs.entries()){
  const {min,max}=geometry.boundingBox,sole=.065,hipY=max.y-.035;
  const upper=(hipY-min.y-sole)*.52,lower=hipY-min.y-sole-upper;
  const hip=new THREE.Bone(),knee=new THREE.Bone(),ankle=new THREE.Bone();
  hip.name=`WalkHip_${type}_${i}`;knee.name=`WalkKnee_${type}_${i}`;ankle.name=`WalkAnkle_${type}_${i}`;
  hip.position.set(x,hipY,z);knee.position.y=-upper;ankle.position.y=-lower;
  Object.assign(hip.userData,{upperLength:upper,lowerLength:lower,footHeight:sole});
  hip.add(knee);knee.add(ankle);model.add(hip);
  const points=geometry.attributes.position,indices=[],weights=[];
  for(let j=0;j<points.count;j++){
   const y=points.getY(j);
   const shin=1-THREE.MathUtils.smoothstep(y,hipY-upper-.08,hipY-upper+.08);
   const foot=1-THREE.MathUtils.smoothstep(y,min.y+sole-.03,min.y+sole+.05);
   indices.push(0,1,2,0);weights.push(1-shin,shin*(1-foot),shin*foot,0);
  }
  geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  const skin=new THREE.SkinnedMesh(geometry,mesh.material);
  skin.name=mesh.name;skin.userData={...mesh.userData,generatedLeg:true};skin.receiveShadow=mesh.receiveShadow;
  mesh.removeFromParent();model.add(skin);model.updateMatrixWorld(true);
  skin.bind(new THREE.Skeleton([hip,knee,ankle]));
 }
}
