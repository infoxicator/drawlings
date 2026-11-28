import {Vector3} from 'three';

// Model-sized, oriented boxes include fins and tails, with a little animation room.
// These collide in 3D: a fish swimming behind another can still occlude it on screen.
export function collisionBody(fish){
 const {group,collision}=fish;
 const axes=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)].map(v=>v.applyQuaternion(group.quaternion));
 const half=collision.half.clone().multiply(group.scale);
 return {position:group.position,center:collision.center.clone().multiply(group.scale).applyQuaternion(group.quaternion).add(group.position),axes,half,velocity:fish.velocity,fish,radius:half.length()};
}
export function boxContact(a,b,padding=0){
 if(a.center.distanceToSquared(b.center)>(a.radius+b.radius+padding)**2)return null;
 const delta=new Vector3().subVectors(b.center,a.center);
 let depth=Infinity,normal;
 const axes=[...a.axes,...b.axes];
 for(const u of a.axes)for(const v of b.axes){const cross=new Vector3().crossVectors(u,v);if(cross.lengthSq()>1e-8)axes.push(cross.normalize());}
 for(const axis of axes){
  const ra=a.axes.reduce((r,v,i)=>r+Math.abs(axis.dot(v))*a.half.getComponent(i),0);
  const rb=b.axes.reduce((r,v,i)=>r+Math.abs(axis.dot(v))*b.half.getComponent(i),0);
  const distance=delta.dot(axis),overlap=ra+rb+padding-Math.abs(distance);
  if(overlap<=0)return null;
  if(overlap<depth){depth=overlap;normal=axis.clone().multiplyScalar(distance<0?-1:1);}
 }
 return {depth,normal};
}
export function separationVelocities(bodies){
 const result=new Map(bodies.map(b=>[b.fish,new Vector3()]));
 const normal=new Vector3(),relative=new Vector3(),side=new Vector3();
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const a=bodies[i],b=bodies[j];
  const distance=normal.subVectors(b.center,a.center).length();
  if(distance>1e-6)normal.divideScalar(distance);else normal.set(0,0,1);
  // The centre direction stays continuous when the thinnest contact face changes.
  // Start turning before contact, using projected closing speed rather than a
  // future normal that can reverse when the fish pass one another.
  const extent=body=>body.axes.reduce((sum,axis,k)=>sum+Math.abs(axis.dot(normal))*body.half.getComponent(k),0);
  const closing=Math.max(0,relative.subVectors(a.velocity,b.velocity).dot(normal));
  const space=.7+Math.min(a.radius,b.radius)*.3;
  const clearance=distance-extent(a)-extent(b);
  const urgency=Math.max(0,Math.min(1,(space+closing*.8-clearance)/(space+closing*.8)));
  if(!urgency)continue;
  const strength=urgency*urgency*(2+closing*.65);
  result.get(a.fish).addScaledVector(normal,-strength);
  result.get(b.fish).addScaledVector(normal,strength);
  // A shared passing side lets approaching fish arc around one another instead
  // of continually braking nose to nose. Pair order makes it deterministic.
  if(closing>.1){
   side.set(-normal.z,0,normal.x);
   if(side.lengthSq()<.01)side.set(0,0,1);else side.normalize();
   result.get(a.fish).addScaledVector(side,-strength*.65);
   result.get(b.fish).addScaledVector(side,strength*.65);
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
   const a=bodies[i],b=bodies[j],contact=boxContact(a,b,.035);
   if(!contact)continue;
   deepest=Math.max(deepest,contact.depth);
   const offset=contact.normal.multiplyScalar((contact.depth+.0001)*.5);
   move(a,offset.clone().negate());move(b,offset);maxCorrection=Math.max(maxCorrection,offset.length());
   // Remove motion into the contact; positional correction is not swim velocity.
   const normal=offset.clone().normalize(),closing=a.velocity.clone().sub(b.velocity).dot(normal);
   if(closing>1e-8){
    const inwardA=Math.max(0,a.velocity.dot(normal)),inwardB=Math.max(0,-b.velocity.dot(normal)),total=inwardA+inwardB;
    a.velocity.addScaledVector(normal,-closing*inwardA/total);
    b.velocity.addScaledVector(normal,closing*inwardB/total);
   }
  }
  for(const body of bodies){
   const before=body.position.clone();confine(body);
   const correction=body.position.clone().sub(before);
   body.center.add(correction);
   // A wall can push an otherwise separated pair together. Recheck that pair
   // before ending the solve, even when there were no initial fish contacts.
   deepest=Math.max(deepest,correction.length());
  }
  if(deepest<.0005)break;
 }
 return maxCorrection;
}
export function worldExtent(body,axis){return body.axes.reduce((sum,v,i)=>sum+Math.abs(v[axis])*body.half.getComponent(i),0);}
