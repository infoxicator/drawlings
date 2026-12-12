import {pixelIndex, project, surfaceAt, unproject} from './geometry.js';
import {shadowSurface} from './navigation.js';

const SOLID_THICKNESS = .42;
const WALL_MARGIN = .55;
const PAIR_GAP = .05;

export function visitorBody(visitor) {
 return {
  radius:visitor.bodyRadius ?? .24,
  height:visitor.bodyHeight ?? .36,
  air:!!visitor.air,
 };
}

export function verticalSpan(position, body) {
 if (body.air) {
  const half = body.height * .48;
  return [position.y - half, position.y + half];
 }
 return [position.y, position.y + body.height];
}

export function visitorsOverlap(posA, bodyA, posB, bodyB, gap = PAIR_GAP) {
 const [minA, maxA] = verticalSpan(posA, bodyA);
 const [minB, maxB] = verticalSpan(posB, bodyB);
 if (maxA + .03 < minB || maxB + .03 < minA) return null;
 const dx = posB.x - posA.x, dz = posB.z - posA.z;
 const minDist = bodyA.radius + bodyB.radius + gap;
 const distSq = dx * dx + dz * dz;
 if (distSq >= minDist * minDist) return null;
 const dist = Math.sqrt(distSq);
 return {
  overlap:minDist - dist,
  nx:dist > 1e-5 ? dx / dist : 1,
  nz:dist > 1e-5 ? dz / dist : 0,
  dist,
  minDist,
 };
}

// Check whether a single 3D probe point penetrates a solid room boundary
// (walls, furniture surfaces, floor/ceiling, or frame edges) while still
// allowing open-space movement behind foreground furniture.
function probeBlocked(room, x, y, z, {checkFloor = true, surfaceMargin = .07, ignoreBelowY = -Infinity} = {}) {
 const depth = -z;
 if (!Number.isFinite(depth) || depth < .88 || depth > room.backDepth - .08) return true;
 const {u, v} = project(room, {x, y, z});
 if (u < .03 || u > .97 || v < .05 || v > .965) return true;
 const idx = pixelIndex(room, u, v);
 const surfaceDepth = room.depth[idx];
 const ny = room.normals[idx * 3 + 1];
 const isHorizontal = ny >= .68;
 const isBackWall = surfaceDepth >= room.backDepth - WALL_MARGIN;

 if (isHorizontal) {
  if (!checkFloor) return false;
  const surfaceY = unproject(room, u, v, surfaceDepth).y;
  if (Math.abs(depth - surfaceDepth) < .46 && y < surfaceY + .05) return true;
  return false;
 }

 // When walking up to hop onto a piece of furniture, ignore that furniture's own lower vertical apron
 // while still stopping at taller walls/obstacles behind or beside it.
 if (ignoreBelowY > -Infinity && !isBackWall) {
  const surfaceY = unproject(room, u, v, surfaceDepth).y;
  if (surfaceY <= ignoreBelowY) return false;
 }

 // Vertical or sloped surface (wall, sofa, chair, lamp, cabinet, bed frame, table edge):
 // - Back walls block everything behind them.
 // - Mid-room furniture blocks a physical solid shell [surfaceDepth - surfaceMargin, surfaceDepth + SOLID_THICKNESS],
 //   leaving open room space behind foreground objects clear for valid depth occlusion.
 if (isBackWall) {
  return depth >= surfaceDepth - surfaceMargin;
 }
 return depth >= surfaceDepth - surfaceMargin && depth <= surfaceDepth + SOLID_THICKNESS;
}

export function isPointBlockedByRoom(room, point, body, options = {}) {
 const {radius, height, air} = body;
 const depth = -point.z;
 const backLimit = room.backDepth - Math.max(.14, radius * .85);
 if (!Number.isFinite(depth) || depth < .90 + radius * .25 || depth > backLimit) return true;

 const centerY = air ? point.y : point.y + Math.max(.14, height * .46);
 const centerProj = project(room, {x:point.x, y:centerY, z:point.z});
 if (centerProj.u < .05 || centerProj.u > .95 || centerProj.v < .07 || centerProj.v > .94) return true;

 const forward = Math.max(.10, radius * .85);
 const side = Math.max(.08, radius * (air ? .72 : .55));
 const heading = options.heading;
 const fx = heading !== undefined ? Math.cos(heading) : 1;
 const fz = heading !== undefined ? -Math.sin(heading) : 0;
 const sx = -fz, sz = fx;
 const checkFloor = options.ignoreFloor ? false : air;
 const ignoreBelowY = options.ignoreBelowY ?? -Infinity;
 const probes = [
  [0, 0, 0],
  [fx * forward, 0, fz * forward],
  [-fx * forward * .7, 0, -fz * forward * .7],
  [sx * side, 0, sz * side],
  [-sx * side, 0, -sz * side],
 ];
 if (air) {
  const halfH = Math.max(.08, height * .40);
  probes.push([0, -halfH, 0], [0, halfH, 0]);
 } else {
  const upperY = Math.max(.10, height * .32);
  probes.push([fx * forward * .8, upperY, fz * forward * .8]);
 }

 for (const [dx, dy, dz] of probes) {
  if (probeBlocked(room, point.x + dx, centerY + dy, point.z + dz, {
   checkFloor,
   surfaceMargin:air ? .08 : .06,
   ignoreBelowY,
  })) return true;
 }
 return false;
}

export function isSegmentClear(room, from, to, body, options = {}) {
 const dist = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
 const steps = Math.max(1, Math.min(12, Math.ceil(dist / .14)));
 for (let i = 1; i <= steps; i++) {
  const t = i / steps;
  const sample = {
   x:from.x + (to.x - from.x) * t,
   y:from.y + (to.y - from.y) * t,
   z:from.z + (to.z - from.z) * t,
  };
  if (isPointBlockedByRoom(room, sample, body, options)) return false;
 }
 return true;
}

export function clampAirPoint(room, point, body) {
 const probe = {
  x:point.x,
  y:point.y,
  z:Math.max(-(room.backDepth - body.radius - .10), Math.min(-1.1, point.z)),
 };
 if (!isPointBlockedByRoom(room, probe, body)) return probe;
 // Pull forward toward open room air or lift slightly above furniture before giving up.
 for (const [dx, dy, dz] of [
  [0, .18, .22], [0, .32, .36], [0, .12, .48], [-.28, .15, .28], [.28, .15, .28],
  [0, .45, .55], [-.42, .25, .42], [.42, .25, .42], [0, .35, .85],
 ]) {
  const candidate = {x:probe.x + dx, y:probe.y + dy, z:Math.min(-1.05, probe.z + dz)};
  if (!isPointBlockedByRoom(room, candidate, body)) return candidate;
 }
 // Fallback: step back in front of the surface at the projected pixel.
 const {u, v} = project(room, probe);
 const cu = Math.max(.12, Math.min(.88, u)), cv = Math.max(.15, Math.min(.75, v));
 const {point:surface} = surfaceAt(room, cu, cv);
 const safeDepth = Math.max(1.15, Math.min(room.backDepth - body.radius - .15, -surface.z - body.radius - .18));
 return unproject(room, cu, cv, safeDepth);
}

export function findBlockingVisitor(visitor, candidatePos, visitors, gap = PAIR_GAP) {
 const bodyA = visitorBody(visitor);
 const currentPos = visitor.group.position;
 for (const other of visitors) {
  if (other === visitor) continue;
  const bodyB = visitorBody(other);
  const hit = visitorsOverlap(candidatePos, bodyA, other.group.position, bodyB, gap);
  if (!hit) continue;
  const currentDist = Math.hypot(other.group.position.x - currentPos.x, other.group.position.z - currentPos.z);
  // Allow moving strictly away if already slightly overlapping, block moving closer or staying embedded.
  if (hit.dist <= currentDist + 1e-4) return {other, ...hit};
 }
 return null;
}

function canStepTo(room, nav, point, body) {
 if (isPointBlockedByRoom(room, point, body, {ignoreFloor:!body.air})) return false;
 if (!body.air && nav) {
  const support = shadowSurface(room, nav, {x:point.x, y:point.y + .12, z:point.z});
  if (!support || Math.abs(support.height - point.y) > .16) return false;
 }
 return true;
}

export function resolveVisitorCollisions(visitors, room, nav, time, iterations = 8) {
 const bumped = new Set();
 for (let pass = 0; pass < iterations; pass++) {
  let moved = false;
  for (let i = 0; i < visitors.length; i++) {
   for (let j = i + 1; j < visitors.length; j++) {
    const a = visitors[i], b = visitors[j];
    const bodyA = visitorBody(a), bodyB = visitorBody(b);
    const hit = visitorsOverlap(a.group.position, bodyA, b.group.position, bodyB, PAIR_GAP);
    if (!hit) continue;
    bumped.add(a);bumped.add(b);
    const push = (hit.overlap + .004) * .5;
    const stepX = hit.nx * push, stepZ = hit.nz * push;
    const nextA = {x:a.group.position.x - stepX, y:a.group.position.y, z:a.group.position.z - stepZ};
    const nextB = {x:b.group.position.x + stepX, y:b.group.position.y, z:b.group.position.z + stepZ};
    const canA = canStepTo(room, nav, nextA, bodyA);
    const canB = canStepTo(room, nav, nextB, bodyB);
    if (canA && canB) {
     a.group.position.set(nextA.x, nextA.y, nextA.z);
     b.group.position.set(nextB.x, nextB.y, nextB.z);
     moved = true;
    } else if (canA) {
     const fullA = {x:a.group.position.x - stepX * 2, y:a.group.position.y, z:a.group.position.z - stepZ * 2};
     if (canStepTo(room, nav, fullA, bodyA)) {
      a.group.position.set(fullA.x, fullA.y, fullA.z);
      moved = true;
     } else {
      a.group.position.set(nextA.x, nextA.y, nextA.z);
      moved = true;
     }
    } else if (canB) {
     const fullB = {x:b.group.position.x + stepX * 2, y:b.group.position.y, z:b.group.position.z + stepZ * 2};
     if (canStepTo(room, nav, fullB, bodyB)) {
      b.group.position.set(fullB.x, fullB.y, fullB.z);
      moved = true;
     } else {
      b.group.position.set(nextB.x, nextB.y, nextB.z);
      moved = true;
     }
    } else if (a.air || b.air) {
     // If both horizontal directions hit a wall and at least one is airborne, lift the airborne visitor cleanly.
     const flyer = a.air ? a : b;
     const lifted = {x:flyer.group.position.x, y:flyer.group.position.y + .14, z:flyer.group.position.z};
     if (!isPointBlockedByRoom(room, lifted, visitorBody(flyer))) {
      flyer.group.position.y = lifted.y;
      moved = true;
     }
    }
   }
  }
  if (!moved) break;
 }
 if (time !== undefined) {
  for (const visitor of bumped) {
   if (time - (visitor.bump ?? -10) > .35) visitor.bump = time;
  }
 }
 return bumped.size;
}
