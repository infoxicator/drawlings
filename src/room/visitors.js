import * as T from 'three';
import {ALL_TYPES} from '../artCatalogue.js';
import {disposeOceanDrawing, loadOceanDrawing, poseOceanDrawing} from '../oceanDrawingModel.js';
import {disposeZooDrawing, loadZooDrawing, poseZooWings} from '../zooDrawingModel.js';
import {resizeMeadowCoats} from '../zooMeshes.js';
import {disposeChristmasDrawing, loadChristmasDrawing} from '../christmasDrawingModel.js';
import {christmasWalkProfiles, initChristmasMotion, poseChristmasBiped, poseChristmasOwl} from '../christmasMotion.js';
import {angleDelta, flightPose, stepFeet, walkBodyPose} from '../zooMotion.js';
import {clampAirPoint, findBlockingVisitor, isPointBlockedByRoom, isSegmentClear, visitorBody, visitorsOverlap} from './boundaries.js';
import {airPoint, nearestNode, routeBetween, shadowSurface} from './navigation.js';

const FLYERS = new Set(['butterfly', 'eagle', 'snowyowl']);
const SIZE = {butterfly:.33, eagle:.66, snowyowl:.62, jellyfish:.54, dolphin:.91, penguin:.63, elephant:.87, pangolin:.54};
const _candidate = new T.Vector3(), _safe = new T.Vector3();

export async function loadVisitor(f, retain, anisotropy, isCurrent) {
 const habitat = ALL_TYPES[f.type]?.habitat || 'aquarium';
 let drawing, release;
 if (habitat === 'aquarium') {
  drawing = await loadOceanDrawing(f, retain, anisotropy, isCurrent);
  release = () => disposeOceanDrawing(drawing);
 } else if (habitat === 'zoo') {
  drawing = await loadZooDrawing(f, retain, isCurrent, {prepare:resizeMeadowCoats});
  release = () => disposeZooDrawing(drawing);
 } else {
  drawing = await loadChristmasDrawing(f, retain, anisotropy, isCurrent);
  release = () => disposeChristmasDrawing(drawing);
 }
 if (!drawing) return;
 const air = habitat === 'aquarium' || FLYERS.has(f.type);
 const group = new T.Group(), pose = drawing.group ?? new T.Group(), holder = new T.Group();
 if (!drawing.group) pose.add(drawing.model);
 const bounds = new T.Box3().setFromObject(pose);
 const size = bounds.getSize(new T.Vector3());
 const center = bounds.getCenter(new T.Vector3());
 const scale = (SIZE[f.type] ?? .76) / Math.max(size.x, size.y, size.z);
 holder.scale.setScalar(scale);
 if (air) pose.position.y = -center.y;
 else if (habitat === 'christmas' && !christmasWalkProfiles[f.type]) holder.position.y = -bounds.min.y * scale;
 const bodyRadius = Math.max(.13, Math.min(.30, Math.max(size.x, size.z) * scale * .34));
 const bodyHeight = Math.max(.18, size.y * scale);
 const visitor = {
  f, habitat, drawing, group, pose, holder, air, scale, release, bodyRadius, bodyHeight,
  speed:air ? (f.type === 'jellyfish' ? .45 : .87) : .57,
  happy:-100, bump:-100, route:[], wait:0, heading:0, target:null,
  shadowSize:Math.max(.20, Math.max(size.x, size.z) * scale),
 };
 return visitor;
}

export function initializeVisitor(visitor, slot, start, room) {
 const {drawing, air, f, habitat} = visitor;
 const phase = slot * 2.399;
 Object.assign(visitor, {phase, slot, node:start, heading:slot % 2 ? Math.PI : 0, wait:.8 + (slot % 3) * .4});
 const spawn = air ? clampAirPoint(room, airPoint(room, start, .72 + slot % 3 * .23), visitorBody(visitor)) : start;
 visitor.group.position.copy(spawn);
 visitor.group.rotation.y = visitor.heading;
 drawing.phase = phase;
 if (habitat === 'christmas') {
  drawing.home = new T.Vector3();
  initChristmasMotion(drawing, true);
 } else {
  drawing.fish = f;
  drawing.strokeTime = 0;
  drawing.motion = {type:f.type, cycle:(phase / (2 * Math.PI)) % 1, speed:0, turnRate:0};
 }
 // Four-leg rigs measure their bind pose in the native GLB coordinates.
 // Apply room placement and miniature scale only after those measurements.
 visitor.holder.add(visitor.pose);
 visitor.group.add(visitor.holder);
}

function isOccupiedByOther(visitor, point, visitors, pad = .08) {
 const bodyA = visitorBody(visitor);
 for (const other of visitors) {
  if (other === visitor) continue;
  if (visitorsOverlap(point, bodyA, other.group.position, visitorBody(other), pad)) return true;
 }
 return false;
}

export function sendVisitor(visitor, room, nav, point, approach = null, visitors = []) {
 visitor.wait = 0;
 const body = visitorBody(visitor);
 if (visitor.air) {
  const ground = approach ?? nearestNode(nav.nodes, point);
  const raw = point.y > -room.cameraHeight + .35 && !approach ? point : airPoint(room, ground, .24);
  const flight = clampAirPoint(room, raw, body);
  visitor.target = new T.Vector3(flight.x, flight.y, flight.z);
  return;
 }
 const start = visitor.leg?.node || visitor.node;
 const goal = approach ?? nearestNode(nav.nodes, point);
 const clearRoute = routeBetween(start, goal, (node, _, hop) => {
  if (node === goal) return true;
  if (!hop && isPointBlockedByRoom(room, node, body, {ignoreFloor:true})) return false;
  if (visitors.length && isOccupiedByOther(visitor, node, visitors, .02)) return false;
  return true;
 });
 // If strict clearance couldn't reach a tapped perch (e.g., tight coffee table), keep hopping reachable
 // while still enforcing solid physical stops during walk().
 visitor.route = clearRoute.at(-1)?.node === goal ? clearRoute : routeBetween(start, goal);
}

function roam(visitor, room, nav, visitors, random) {
 const {floor, nodes, perches} = nav;
 const body = visitorBody(visitor);
 const candidates = floor.length ? floor : nodes;
 if (visitor.air) {
  const root = visitor.group.position;
  for (let attempt = 0; attempt < 10; attempt++) {
   const ground = nodes[Math.floor(random() * nodes.length)] ?? candidates[0];
   if (!ground) return;
   const flight = clampAirPoint(room, airPoint(room, ground, .58 + random() * .82), body);
   if (isPointBlockedByRoom(room, flight, body)) continue;
   if (isOccupiedByOther(visitor, flight, visitors, .10)) continue;
   if (!isSegmentClear(room, root, flight, body)) continue;
   visitor.target = new T.Vector3(flight.x, flight.y, flight.z);
   return;
  }
  return;
 }
 const destinations = perches.length && random() < .22 ? perches : candidates;
 for (let attempt = 0; attempt < 10; attempt++) {
  const point = destinations[Math.floor(random() * destinations.length)];
  if (!point || point === visitor.node) continue;
  if (isPointBlockedByRoom(room, point, body, {ignoreFloor:true})) continue;
  if (isOccupiedByOther(visitor, point, visitors, .10)) continue;
  const route = routeBetween(visitor.node, point, (node, _, hop) =>
   (hop || !isPointBlockedByRoom(room, node, body, {ignoreFloor:true})) &&
   !isOccupiedByOther(visitor, node, visitors, .04));
  if (route.length) {visitor.route = route; return;}
 }
}

function stopAtBoundary(visitor, nav, time, other = null) {
 visitor.bump = time;
 if (other) other.bump = time;
 visitor.leg = null;
 visitor.route = [];
 visitor.node = nearestNode(nav.nodes, visitor.group.position) ?? visitor.node;
 visitor.wait = .45 + (visitor.slot % 3) * .22;
}

function walk(visitor, room, nav, visitors, dt, time, speed, interested) {
 const position = visitor.group.position;
 if (!visitor.leg && visitor.route.length) {
  const step = visitor.route.shift();
  const span = Math.hypot(position.x - step.node.x, position.z - step.node.z);
  visitor.leg = {...step, start:position.clone(), progress:0, duration:Math.max(step.hop ? .53 : .09, span / speed)};
 }
 const leg = visitor.leg;
 if (!leg) return 0;
 const body = visitorBody(visitor);
 const nextProgress = Math.min(1, leg.progress + dt / leg.duration);
 const candidate = _candidate.lerpVectors(leg.start, leg.node, nextProgress);
 if (leg.hop) candidate.y += Math.sin(nextProgress * Math.PI) * .22;
 const stepHeading = Math.atan2(leg.start.z - leg.node.z, leg.node.x - leg.start.x);

 // Stop cleanly if another drawing is in the way instead of ghosting through them.
 const hit = findBlockingVisitor(visitor, candidate, visitors);
 if (hit) {
  const finalGoal = visitor.route.at(-1)?.node ?? leg.node;
  const distToGoal = Math.hypot(position.x - finalGoal.x, position.z - finalGoal.z);
  stopAtBoundary(visitor, nav, time, hit.other);
  // If heading toward a tapped object/snack and still far away, try routing around the friend.
  if (interested && distToGoal > .65) {
   const detour = routeBetween(visitor.node, finalGoal, node => !isOccupiedByOther(visitor, node, visitors, .05));
   if (detour.length && detour.at(-1).node !== visitor.node) visitor.route = detour;
  }
  return 0;
 }
 // Stop cleanly at solid walls/furniture when walking on a surface (allow hopping onto furniture tops).
 if (!leg.hop) {
  const upcomingHop = visitor.route.find(step => step.hop)?.node;
  const roomOpts = {
   ignoreFloor:true,
   heading:stepHeading,
   ignoreBelowY:upcomingHop ? upcomingHop.y + .06 : -Infinity,
  };
  const wasBlocked = isPointBlockedByRoom(room, position, body, roomOpts);
  if (!wasBlocked && isPointBlockedByRoom(room, candidate, body, roomOpts)) {
   stopAtBoundary(visitor, nav, time);
   return 0;
  }
 }

 leg.progress = nextProgress;
 position.copy(candidate);
 visitor.heading += T.MathUtils.clamp(angleDelta(stepHeading, visitor.heading), -dt * 5, dt * 5);
 if (leg.progress === 1) {
  visitor.node = leg.node;
  visitor.leg = null;
  if (!visitor.route.length) visitor.wait = 1.1 + visitor.slot % 3 * .56;
 }
 return speed;
}

function fly(visitor, room, visitors, dt, time, speed) {
 const root = visitor.group.position;
 const body = visitorBody(visitor);
 if (isPointBlockedByRoom(room, root, body)) {
  const safe = clampAirPoint(room, root, body);
  root.lerp(_safe.set(safe.x, safe.y, safe.z), Math.min(1, dt * 6));
 }
 if (!visitor.target) {
  visitor.holder.position.y = Math.sin(time * 1.9 + visitor.phase) * .045;
  return;
 }
 const target = visitor.target;
 const dx = target.x - root.x, dz = target.z - root.z, dy = target.y - root.y;
 const distance = Math.hypot(dx, dy, dz);
 if (distance > .05) {
  const amount = Math.min(1, dt * speed * Math.min(1, distance * 4) / distance);
  const candidate = _candidate.copy(root).lerp(target, amount);
  const hit = findBlockingVisitor(visitor, candidate, visitors);
  const roomHit = !isPointBlockedByRoom(room, root, body) && !isSegmentClear(room, root, candidate, body);
  if (hit || roomHit) {
   visitor.bump = time;
   if (hit) hit.other.bump = time;
   visitor.target = null;
   visitor.wait = .35 + (visitor.slot % 3) * .18;
   visitor.heading += (visitor.slot % 2 ? 1 : -1) * .9;
   visitor.holder.position.y = Math.sin(time * 1.9 + visitor.phase) * .045;
   return;
  }
  root.copy(candidate);
  if (Math.hypot(dx, dz) > .05) {
   const turn = angleDelta(Math.atan2(-dz, dx), visitor.heading);
   visitor.heading += T.MathUtils.clamp(turn, -dt * 2.5, dt * 2.5);
   visitor.pose.rotation.x = -.08 * Math.sin(turn);
  }
 } else {
  visitor.target = null;
  visitor.wait = .45 + .45 * (visitor.slot % 3);
 }
 // A quiet hover is applied to the pose only. The flight path stays stable.
 visitor.holder.position.y = Math.sin(time * 1.9 + visitor.phase) * .045;
}

function poseWalker(visitor, room, nav, dt, time, speed, interested) {
 const {drawing:a, group, pose, scale, f} = visitor;
 const w = a.motion;
 Object.assign(w, {x:group.position.x, z:group.position.z, heading:visitor.heading, speed:speed / scale});
 a.happy = visitor.happy;
 if (!a.rig) {
  w.speed = Math.min(w.speed, .58);
  poseChristmasBiped(a, dt, time, interested && !speed);
  group.rotation.y += Math.PI / 2;
  return;
 }
 const surface = group.position.y;
 const footHeight = (x, z) => {
  if (visitor.leg?.hop) return surface;
  const column = shadowSurface(room, nav, {x, y:surface + .10, z});
  return column && Math.abs(column.height - surface) < .16 ? column.height : surface;
 };
 const offsets = stepFeet(w, a.rig.feet, dt, scale, surface, footHeight);
 a.effort = T.MathUtils.damp(a.effort || 0, w.gaitDrive || 0, 6, dt);
 const body = walkBodyPose(w.type, w.cycle, a.effort, a.rig.wheelbase);
 offsets.forEach(offset => {offset.z -= body.sway;});
 const height = Math.min(a.rig.supportHeight(offsets, body.pitch),
  -a.rig.restDrop - a.effort * a.rig.walkCompression + body.height);
 pose.position.y = height;
 offsets.forEach(offset => {offset.y -= height;});
 a.rig.update(offsets, body.pitch);
 if (a.head) {
  const sniff = interested && !speed ? -.20 : 0;
  a.head.rotation.z = body.nod - body.pitch + sniff + .034 * Math.sin(time * 3 + visitor.phase);
  a.head.rotation.y = .08 * Math.sin(time * 1.6 + visitor.phase);
 }
 if (a.tail) a.tail.rotation.y = .17 * Math.sin(w.cycle * 2 * Math.PI + time);
 if (a.trunk) a.trunk.rotation.z = .15 * Math.sin(time * 1.8 + visitor.phase);
}

function poseAir(visitor, dt, time, interested) {
 const {drawing:a, f, phase, habitat, pose} = visitor;
 if (habitat === 'aquarium') {
  a.strokeTime += dt * (interested ? 1.25 : 1);
  poseOceanDrawing(a, time, phase);
  pose.rotation.z = Math.sin(time * 1.2 + phase) * .09;
  if (f.type === 'jellyfish') pose.scale.set(.97 + .035 * Math.sin(time * 1.6 + phase), 1, .97 + .035 * Math.sin(time * 1.6 + phase));
 } else {
  const flight = flightPose(f.type === 'snowyowl' ? 'eagle' : f.type, time, phase);
  if (habitat === 'christmas') poseChristmasOwl(a, flight, 0);
  else {pose.rotation.z = flight.pitch;poseZooWings(a, flight, f.type);}
 }
}

export function updateVisitor(visitor, room, nav, visitors, dt, time, interested, random) {
 if (!visitor.leg && !visitor.route.length && !visitor.target && !interested) {
  visitor.wait -= dt;
  if (visitor.wait <= 0) {roam(visitor, room, nav, visitors, random); visitor.wait = .8;}
 }
 visitor.group.rotation.y = visitor.heading;
 if (visitor.air) {
  fly(visitor, room, visitors, dt, time, visitor.speed * (interested ? 1.38 : 1));
  poseAir(visitor, dt, time, interested);
 } else {
  const speed = walk(visitor, room, nav, visitors, dt, time, visitor.speed * (interested ? 1.34 : 1), interested);
  poseWalker(visitor, room, nav, dt, time, speed, interested);
 }
 const happy = Math.max(0, 1 - (time - visitor.happy) / 1.5);
 const bump = Math.max(0, 1 - (time - visitor.bump) / .42);
 visitor.group.rotation.z = .085 * happy * Math.sin((time - visitor.happy) * 16) +
  .06 * bump * Math.sin((time - visitor.bump) * 26);
}
