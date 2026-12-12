import {InstancedMesh, MathUtils, Object3D} from 'three';
import {angleDelta, flightPose, stepFeet, WALK, walkBodyPose} from './zooMotion.js';
import {createLandRig} from './zooRig.js';

export const christmasWalkProfiles = {reindeer:'zebra', polarbear:'lion'};
const floor = () => 0;
const solePose = new Object3D();
solePose.rotation.x = -Math.PI/2;

export function initChristmasMotion(a, preview) {
 const type = a.f.type, profile = christmasWalkProfiles[type];
 if (profile) {
  a.rig = createLandRig(a.model,type,WALK[profile]);
  if (a.shadow) {
   a.soleShadows = new InstancedMesh(a.shadow.geometry,a.shadow.material,4);
   a.soleShadows.frustumCulled = false;
   a.group.add(a.soleShadows);
  }
 }
 a.motion = {
  type:profile, cycle:(a.phase / (2*Math.PI)) % 1, heading:preview ? 0 : -a.phase,
  x:preview ? 0 : a.home.x, z:preview ? 0 : a.home.z,
  speed:0, turnRate:0, effort:0, orbit:a.phase, cx:a.home.x, cz:a.home.z
 };
}

// Steering and translation share a forward axis. Taking shorter steps into a
// tight turn lets each foot stay planted until its own toe-off.
function advanceGround(a, dt, time, preview, treat, encounter) {
 const w = a.motion, type = a.f.type;
 const speed = a.rig ? WALK[w.type].speed : type==='snowman' ? .36 : .48;
 let excited = false;
 if (preview) {
  w.speed = speed;
 } else {
  const roam = a.patrolStop ? 2.6 : 1.6, roamZ = a.patrolStop ? 2.1 : 1.05;
  const angle = time*(a.patrolStop ? .36 : .27) + a.phase;
  let x = treat ? treat.x + 2.6*Math.sin(a.phase) : a.home.x + roam*Math.cos(angle);
  let z = treat ? treat.z + 1.7*Math.cos(a.phase) : a.home.z + roamZ*Math.sin(angle);
  if (encounter) {
   const ex = encounter.x - a.home.x, ez = encounter.z - a.home.z, dist = Math.hypot(ex, ez);
   if (dist < 16) {
    excited = true;
    const reach = Math.min(3.5, Math.max(0, dist - 2.4));
    if (dist > .1) { x = a.home.x + ex/dist*reach; z = a.home.z + ez/dist*reach; }
   }
  }
  const dx = x-w.x, dz = z-w.z, distance = Math.hypot(dx,dz);
  let desiredHeading = distance>.03 ? Math.atan2(-dz,dx) : w.heading;
  if (excited && distance < .5) desiredHeading = Math.atan2(-(encounter.z - w.z), encounter.x - w.x);
  const delta = angleDelta(desiredHeading, w.heading);
  const rate = (a.rig ? WALK[w.type].turn : 1.55) * (excited ? 1.5 : 1);
  w.turnRate = MathUtils.clamp(delta*2.6, -rate, rate);
  w.heading += w.turnRate*dt;
  const desired = speed*(treat || excited ? 1.65 : a.patrolStop ? 1.25 : 1)*Math.min(1,distance*2)*Math.max(0,Math.cos(delta));
  w.speed = MathUtils.damp(w.speed,desired,4,dt);
 }
 w.x += Math.cos(w.heading)*w.speed*dt;
 w.z -= Math.sin(w.heading)*w.speed*dt;
 a.group.position.set(preview ? 0 : w.x,0,preview ? 0 : w.z);
 a.group.rotation.y = preview ? 0 : w.heading + (a.rig ? 0 : Math.PI/2);
 return excited;
}

function walkOnFourFeet(a, dt) {
 const w = a.motion, rig = a.rig;
 const offsets = stepFeet(w,rig.feet,dt,1,0,floor);
 w.effort = MathUtils.damp(w.effort,w.gaitDrive || 0,6,dt);
 const body = walkBodyPose(w.type,w.cycle,w.effort,rig.wheelbase);
 offsets.forEach(v => v.z -= body.sway);
 const height = Math.min(rig.supportHeight(offsets,body.pitch),
  -rig.restDrop-w.effort*rig.walkCompression+body.height);
 a.group.position.x += Math.sin(w.heading)*body.sway;
 a.group.position.z += Math.cos(w.heading)*body.sway;
 a.group.position.y = height;
 offsets.forEach(v => v.y -= height);
 rig.update(offsets,body.pitch);
 a.shadow.position.y = .009-height;
 offsets.forEach((offset,i) => {
  const foot = rig.feet[i], lift = foot.lift || 0;
  const size = (a.f.type==='reindeer' ? .23 : .36)*Math.max(.4,1-5*lift);
  solePose.position.set(foot.x+offset.x+.035, .012-height, foot.z+offset.z);
  solePose.scale.set(size*1.24,size,1);
  solePose.updateMatrix();
  a.soleShadows.setMatrixAt(i,solePose.matrix);
 });
 a.soleShadows.instanceMatrix.needsUpdate = true;
}

function flyOwl(a, dt, time, preview, treat) {
 const w = a.motion, pose = flightPose('eagle',time,a.phase);
 if (!preview) {
  // Advance by arc length so the owl carries its speed around either end.
  const rx = 2.35, rz = 1.45;
  const x = treat ? treat.x : a.home.x, z = treat ? treat.z : a.home.z;
  const oldX = w.cx + rx*Math.cos(w.orbit), oldZ = w.cz + rz*Math.sin(w.orbit);
  w.cx = MathUtils.damp(w.cx,x,.42,dt);
  w.cz = MathUtils.damp(w.cz,z,.42,dt);
  w.orbit += 1.12*dt / Math.hypot(rx*Math.sin(w.orbit),rz*Math.cos(w.orbit));
  w.x = w.cx + rx*Math.cos(w.orbit);
  w.z = w.cz + rz*Math.sin(w.orbit);
  const heading = dt ? Math.atan2(oldZ-w.z,w.x-oldX) : Math.atan2(-rz*Math.cos(w.orbit),-rx*Math.sin(w.orbit));
  const rate = w.flying && dt ? angleDelta(heading,w.heading)/dt : 0;
  w.turnRate = MathUtils.damp(w.turnRate,MathUtils.clamp(rate,-1.2,1.2),3.5,dt);
  w.flying = true;
  w.heading = heading;
  a.group.position.set(w.x,0,w.z);
  a.group.rotation.y = heading;
 }
 poseChristmasOwl(a,pose,w.turnRate,preview ? 0 : 2.35);
 a.shadow.visible = !preview;
 a.shadow.position.y = .009;
}

export function poseChristmasOwl(a,pose,turnRate,height=0) {
 a.model.position.y = height + pose.height;
 a.model.rotation.x = -.38*turnRate;
 a.model.rotation.z = pose.pitch;
 for (const joint of a.joints) {
  const side = joint.userData.joint==='Wing_Near' ? 1 : -1;
  joint.rotation.x = -side*pose.shoulder;
  joint.rotation.y = side*pose.sweep;
 }
}

export function animateChristmasFriend(a,dt,time,preview,treat,encounter) {
 const type = a.f.type;
 if (type==='snowyowl') return flyOwl(a,dt,time,preview,treat);
 const excited = advanceGround(a,dt,time,preview,treat,encounter);
 if (a.rig) return walkOnFourFeet(a,dt);
 poseChristmasBiped(a,dt,time,excited);
 a.shadow.position.y = .009;
}

export function poseChristmasBiped(a,dt,time,excited = false) {
 const type = a.f.type;
 const w = a.motion;
 const stride = type==='penguin' ? .38 : type==='elf' ? .52 : .62;
 w.cycle += w.speed*dt/stride;
 const wave = Math.sin(w.cycle*2*Math.PI), effort = Math.min(1,w.speed/.42);
 const happy = Math.max(excited ? .75 : 0, 1-(time-a.happy)/2.4);
 const snow = type==='snowman';
 a.model.position.y = -.045 + (snow ? 0 : .017*wave*wave*effort) + (excited ? Math.abs(Math.sin(time*7))*.07 : 0);
 a.model.rotation.z = snow ? -.065*w.turnRate : wave*effort*(type==='penguin' ? .12 : .034);
 a.model.rotation.x = snow ? .035*effort : .022*effort*Math.cos(w.cycle*4*Math.PI);
 for (const joint of a.joints) {
  const name = joint.userData.joint, side = name.includes('Left') ? -1 : 1;
  if (/Leg|Foot|Boot/.test(name)) {
   joint.rotation.x = side*wave*effort*(type==='elf' && name.endsWith('Boot') ? -.16 : .42);
  } else {
   joint.rotation.x = -side*wave*effort*(snow ? .08 : .27);
   joint.rotation.z = side*(.045*wave*effort+happy*(.24+.17*Math.sin(time*8)));
  }
 }
 for (const body of a.bodies) {
  body.morphTargetInfluences[0] = Math.max(0,wave)*effort;
  body.morphTargetInfluences[1] = Math.max(0,-wave)*effort;
 }
}
