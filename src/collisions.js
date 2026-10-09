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
 const delta=b.center.clone().sub(a.center);
 if(delta.lengthSq()>(a.radius+b.radius+padding)**2)return null;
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
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const a=bodies[i],b=bodies[j],space=.18+Math.min(a.radius,b.radius)*.18;
  const futureA={...a,center:a.center.clone().addScaledVector(a.velocity,.55)},futureB={...b,center:b.center.clone().addScaledVector(b.velocity,.55)};
  const contact=boxContact(a,b,space)||boxContact(futureA,futureB,space);
  if(!contact)continue;
  const strength=Math.min(1.6,contact.depth/space)*.9;
  result.get(a.fish).addScaledVector(contact.normal,-strength);
  result.get(b.fish).addScaledVector(contact.normal,strength);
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
