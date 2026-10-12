import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {collisionBody,boxContact,resolveContacts,separationVelocities} from '../src/collisions.js';
function fish(x,y,z,yaw=0,half=[1.5,.7,.35]){
 const group=new Group();group.position.set(x,y,z);group.rotation.y=yaw;
 return {group,velocity:new Vector3(),collision:{center:new Vector3(),half:new Vector3(...half)}};
}
test('model-sized contact respects heading, scale and true depth',()=>{
 const a=fish(0,0,0),b=fish(2,0,0);
 assert.ok(boxContact(collisionBody(a),collisionBody(b)));
 b.group.rotation.y=Math.PI/2;assert.equal(boxContact(collisionBody(a),collisionBody(b)),null);
 b.group.scale.setScalar(2);assert.ok(boxContact(collisionBody(a),collisionBody(b)));
 b.group.position.set(0,0,4);assert.equal(boxContact(collisionBody(a),collisionBody(b)),null,'fish behind one another can overlap on screen without colliding');
});
test('coincident, rotated and crowded fish separate without invalid coordinates',()=>{
 for(const count of [2,8,20]){
  const bodies=Array.from({length:count},(_,i)=>collisionBody(fish(0,0,0,i*.7)));
  resolveContacts(bodies,undefined,80);
  bodies.forEach(b=>assert.ok(b.position.toArray().every(Number.isFinite)));
  for(let i=0;i<count;i++)for(let j=i+1;j<count;j++){const contact=boxContact(bodies[i],bodies[j]);assert.ok(!contact||contact.depth<.001,`pair ${i}/${j} overlaps`);}
 }
});
test('predicted collision steers neighbours apart before touching',()=>{
 const a=fish(-2,0,0),b=fish(2,0,0);a.velocity.x=2;b.velocity.x=-2;
 const avoidance=separationVelocities([collisionBody(a),collisionBody(b)]);
 assert.ok(avoidance.get(a).length()>0);assert.ok(avoidance.get(a).clone().add(avoidance.get(b)).length()<1e-10);
});
test('fast converging fish cannot pass through one another over successive substeps',()=>{
 const a=fish(-4,0,0),b=fish(4,0,0);
 for(let step=0;step<360;step++){
  a.group.position.x+=3/60;b.group.position.x-=3/60;
  const bodies=[collisionBody(a),collisionBody(b)];resolveContacts(bodies);
  assert.equal(boxContact(...bodies),null);
 }
});
test('the aquarium wall cannot push a separated fish into a neighbour',()=>{
 const a=fish(0,0,0),b=fish(4,0,0),bodies=[collisionBody(a),collisionBody(b)];
 assert.equal(boxContact(...bodies),null);
 resolveContacts(bodies,body=>{body.position.x=Math.min(2,body.position.x);});
 assert.equal(boxContact(...bodies),null);
 assert.ok(b.group.position.x<=2);
});
test('avoidance stays continuous as neighbouring contact faces change',()=>{
 const a=fish(0,0,0,0,[1,1,.5]),b=fish(1.8,1.8,0,0,[1,1,.5]);
 const before=separationVelocities([collisionBody(a),collisionBody(b)]).get(a);
 b.group.position.set(1.801,1.799,0);
 const after=separationVelocities([collisionBody(a),collisionBody(b)]).get(a);
 assert.ok(before.length()>.1);
 assert.ok(after.distanceTo(before)<.01,'a different nearest face must not flip steering');
});
test('contacts stop inward motion without launching a stationary neighbour',()=>{
 const a=fish(0,0,0),b=fish(2.9,0,0);a.velocity.set(2,.3,0);
 const bodies=[collisionBody(a),collisionBody(b)];resolveContacts(bodies);
 assert.equal(boxContact(...bodies),null);
 assert.equal(a.velocity.x,0);assert.equal(a.velocity.y,.3);
 assert.equal(b.velocity.length(),0);
});
