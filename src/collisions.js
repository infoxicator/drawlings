import {Vector3} from 'three';

const _delta=new Vector3(),_bestNormal=new Vector3(),_cross=new Vector3(),_sepNormal=new Vector3(),_sepRel=new Vector3(),_sepSide=new Vector3();
const _offset=new Vector3(),_negOffset=new Vector3(),_resNormal=new Vector3(),_resRel=new Vector3(),_beforePos=new Vector3(),_wallCorr=new Vector3();

// Model-sized, oriented boxes include fins and tails, with a little animation room.
// These collide in 3D: a fish swimming behind another can still occlude it on screen.
export function collisionBody(fish,out){
 const {group,collision}=fish;
 const q=group.quaternion,s=group.scale;
 if(out&&out.axes){
  out.axes[0].set(1,0,0).applyQuaternion(q);
  out.axes[1].set(0,1,0).applyQuaternion(q);
  out.axes[2].set(0,0,1).applyQuaternion(q);
  out.half.copy(collision.half).multiply(s);
  out.center.copy(collision.center).multiply(s).applyQuaternion(q).add(group.position);
  out.position=group.position;out.velocity=fish.velocity;out.fish=fish;out.radius=out.half.length();
  return out;
 }
 const axes=[new Vector3(1,0,0).applyQuaternion(q),new Vector3(0,1,0).applyQuaternion(q),new Vector3(0,0,1).applyQuaternion(q)];
 const half=collision.half.clone().multiply(s);
 return {position:group.position,center:collision.center.clone().multiply(s).applyQuaternion(q).add(group.position),axes,half,velocity:fish.velocity,fish,radius:half.length()};
}
function projectHalf(body,axis){
 const a=body.axes,h=body.half;
 return Math.abs(axis.dot(a[0]))*h.x+Math.abs(axis.dot(a[1]))*h.y+Math.abs(axis.dot(a[2]))*h.z;
}
function testContact(a,b,padding,normalOut){
 if(a.center.distanceToSquared(b.center)>(a.radius+b.radius+padding)**2)return 0;
 _delta.subVectors(b.center,a.center);
 let depth=Infinity;
 function testAxis(axis){
  const distance=_delta.dot(axis);
  const overlap=projectHalf(a,axis)+projectHalf(b,axis)+padding-Math.abs(distance);
  if(overlap<=0)return false;
  if(overlap<depth){depth=overlap;normalOut.copy(axis);if(distance<0)normalOut.negate();}
  return true;
 }
 for(let i=0;i<3;i++)if(!testAxis(a.axes[i]))return 0;
 for(let i=0;i<3;i++)if(!testAxis(b.axes[i]))return 0;
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  _cross.crossVectors(a.axes[i],b.axes[j]);
  const lenSq=_cross.lengthSq();
  if(lenSq>1e-8){_cross.multiplyScalar(1/Math.sqrt(lenSq));if(!testAxis(_cross))return 0;}
 }
 return depth;
}
export function boxContact(a,b,padding=0){
 const depth=testContact(a,b,padding,_bestNormal);
 return depth>0?{depth,normal:_bestNormal.clone()}:null;
}
export function separationVelocities(bodies,result=new Map()){
 for(let i=0;i<bodies.length;i++){
  const fish=bodies[i].fish,vec=result.get(fish);
  if(vec)vec.set(0,0,0);else result.set(fish,new Vector3());
 }
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const a=bodies[i],b=bodies[j];
  const distance=_sepNormal.subVectors(b.center,a.center).length();
  if(distance>1e-6)_sepNormal.divideScalar(distance);else _sepNormal.set(0,0,1);
  // The centre direction stays continuous when the thinnest contact face changes.
  // Start turning before contact, using projected closing speed rather than a
  // future normal that can reverse when the fish pass one another.
  const closing=Math.max(0,_sepRel.subVectors(a.velocity,b.velocity).dot(_sepNormal));
  const space=.7+Math.min(a.radius,b.radius)*.3;
  const clearance=distance-projectHalf(a,_sepNormal)-projectHalf(b,_sepNormal);
  const urgency=Math.max(0,Math.min(1,(space+closing*.8-clearance)/(space+closing*.8)));
  if(!urgency)continue;
  const strength=urgency*urgency*(2+closing*.65);
  const ra=result.get(a.fish),rb=result.get(b.fish);
  ra.addScaledVector(_sepNormal,-strength);
  rb.addScaledVector(_sepNormal,strength);
  // A shared passing side lets approaching fish arc around one another instead
  // of continually braking nose to nose. Pair order makes it deterministic.
  if(closing>.1){
   _sepSide.set(-_sepNormal.z,0,_sepNormal.x);
   if(_sepSide.lengthSq()<.01)_sepSide.set(0,0,1);else _sepSide.normalize();
   ra.addScaledVector(_sepSide,-strength*.65);
   rb.addScaledVector(_sepSide,strength*.65);
  }
 }
 return result;
}
function move(body,offset){body.position.add(offset);body.center.add(offset);}
export function resolveContacts(bodies,confine=()=>{},iterations=32){
 let maxCorrection=0;
 for(let pass=0;pass<iterations;pass++){
  let deepest=0;
  for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
   const a=bodies[i],b=bodies[j],depth=testContact(a,b,.035,_bestNormal);
   if(depth<=0)continue;
   deepest=Math.max(deepest,depth);
   _offset.copy(_bestNormal).multiplyScalar((depth+.0001)*.5);
   _negOffset.copy(_offset).negate();
   move(a,_negOffset);move(b,_offset);
   const offLen=_offset.length();maxCorrection=Math.max(maxCorrection,offLen);
   // Remove motion into the contact; positional correction is not swim velocity.
   _resNormal.copy(_offset).multiplyScalar(1/offLen);
   const closing=_resRel.subVectors(a.velocity,b.velocity).dot(_resNormal);
   if(closing>1e-8){
    const inwardA=Math.max(0,a.velocity.dot(_resNormal)),inwardB=Math.max(0,-b.velocity.dot(_resNormal)),total=inwardA+inwardB;
    a.velocity.addScaledVector(_resNormal,-closing*inwardA/total);
    b.velocity.addScaledVector(_resNormal,closing*inwardB/total);
   }
  }
  for(const body of bodies){
   _beforePos.copy(body.position);confine(body);
   _wallCorr.subVectors(body.position,_beforePos);
   body.center.add(_wallCorr);
   // A wall can push an otherwise separated pair together. Recheck that pair
   // before ending the solve, even when there were no initial fish contacts.
   deepest=Math.max(deepest,_wallCorr.length());
  }
  if(deepest<.0005)break;
 }
 return maxCorrection;
}
export function worldExtent(body,axis){
 const a=body.axes,h=body.half;
 return Math.abs(a[0][axis])*h.x+Math.abs(a[1][axis])*h.y+Math.abs(a[2][axis])*h.z;
}
