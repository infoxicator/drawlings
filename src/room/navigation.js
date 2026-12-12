import {project, surfaceAt, unproject} from './geometry.js';

const CELL = .20;
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const key = (x, z) => x + ':' + z;
const index = value => Math.round(value / CELL);

export function extractNavigation(room) {
 const grid = new Map();
 const stride = Math.max(1, Math.floor(room.width / 285));
 for (let y = stride; y < room.height - stride; y += stride) {
  for (let x = stride; x < room.width - stride; x += stride) {
   const i = y * room.width + x, depth = room.depth[i];
   if (room.normals[i * 3 + 1] < .72 || depth < .85 || depth > room.backDepth + .25) continue;
   const point = unproject(room, (x + .5) / room.width, (y + .5) / room.height, depth);
   const height = point.y + room.cameraHeight;
   if (height < -.24 || height > 2.1) continue;
   const ix = index(point.x), iz = index(point.z), id = key(ix, iz);
   const stack = grid.get(id) ?? [];
   let node = stack.find(node => Math.abs(node.y - point.y) < .20);
   if (!node) {
    node = {...point, ix, iz, support:0, links:[]};
    stack.push(node);
    grid.set(id, stack);
   }
   node.support++;
  }
 }

 const nodes = [];
 for (const [id, stack] of grid) {
  const supported = stack.filter(node => node.support >= 4);
  if (supported.length) {
   grid.set(id, supported);
   supported.forEach(node => {node.id = nodes.length; nodes.push(node);});
  } else grid.delete(id);
 }
 const at = (x, z) => grid.get(key(x, z)) ?? [];
 for (const node of nodes) {
  for (let dz = -1; dz <= 1; dz++) {
   for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dz) continue;
    for (const next of at(node.ix + dx, node.iz + dz)) {
     const dy = Math.abs(next.y - node.y);
     if (dy <= .17 && (dx === 0 || dz === 0 ||
         [at(node.ix + dx, node.iz), at(node.ix, node.iz + dz)].every(stack =>
          stack.some(side => Math.abs(side.y - node.y) < .18)))) node.links.push({node:next, hop:false});
     else if (dy > .17 && dy < .88) node.links.push({node:next, hop:true});
    }
   }
  }
  // Short hops across a narrow photo seam between furniture and the floor.
  for (const [dx, dz] of [[0, -2], [0, 2], [-2, 0], [2, 0], [0, -3], [0, 3], [-3, 0], [3, 0]]) {
   if (at(node.ix + Math.sign(dx), node.iz + Math.sign(dz)).some(side => Math.abs(side.y - node.y) < .17)) continue;
   for (const next of at(node.ix + dx, node.iz + dz)) {
    const dy = Math.abs(next.y - node.y);
    if (dy > .18 && dy < .88) node.links.push({node:next, hop:true});
   }
  }
 }
 const floor = nodes.filter(node => Math.abs(node.y + room.cameraHeight) < .24 && node.links.length > 1);
 const perches = nodes.filter(node => node.y + room.cameraHeight > .24 && node.links.length > 1);
 return {nodes, floor, perches, at};
}

export function nearestNode(nodes, point, verticalWeight = 1.8) {
 let nearest, best = Infinity;
 for (const node of nodes) {
  const score = distance(point, node) + verticalWeight * Math.abs(point.y - node.y);
  if (score < best) {nearest = node; best = score;}
 }
 return nearest;
}

export function routeBetween(start, goal, isAllowed = null) {
 if (!start || !goal || start === goal) return [];
 const open = new Set([start]);
 const cameFrom = new Map(), costs = new Map([[start, 0]]);
 let closest = start, closestDistance = distance(start, goal) + Math.abs(start.y - goal.y);
 while (open.size) {
  let current, score = Infinity;
  for (const node of open) {
   const remaining = distance(node, goal) + Math.abs(node.y - goal.y);
   const estimate = costs.get(node) + remaining;
   if (estimate < score) {current = node; score = estimate;}
  }
  const remaining = distance(current, goal) + Math.abs(current.y - goal.y);
  if (remaining < closestDistance) {closest = current; closestDistance = remaining;}
  if (current === goal) {closest = goal; break;}
  open.delete(current);
  for (const step of current.links) {
   const {node, hop} = step;
   if (isAllowed && !isAllowed(node, current, hop)) continue;
   const cost = costs.get(current) + distance(current, node) + Math.abs(current.y - node.y) + (hop ? .65 : 0);
   if (!costs.has(node) || cost < costs.get(node)) {
    costs.set(node, cost);
    cameFrom.set(node, {from:current, hop});
    open.add(node);
   }
  }
 }
 const route = [];
 for (let node = closest; node !== start;) {
  const {from, hop} = cameFrom.get(node);
  route.push({node, hop});
  node = from;
 }
 return route.reverse();
}

export function airPoint(room, ground, height) {
 const point = {x:ground.x, y:ground.y + height, z:Math.max(ground.z, -room.backDepth + .16)};
 const {u, v} = project(room, point);
 if (u >= .07 && u <= .93 && v >= .11 && v <= .84) return point;
 const depth = -point.z;
 return unproject(room, Math.max(.07, Math.min(.93, u)), Math.max(.11, Math.min(.84, v)), depth);
}

export function shadowSurface(room, nav, point) {
 const nodes = nav.at(index(point.x), index(point.z));
 const ground = nodes.filter(node => node.y <= point.y + .035).sort((a, b) => b.y - a.y)[0];
 if (!ground) return null;
 const {u, v} = project(room, ground);
 return {height:ground.y, normal:surfaceAt(room, u, v).normal};
}
