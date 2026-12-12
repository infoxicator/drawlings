import * as T from 'three';
import {seededRandom} from '../artCatalogue.js';
import {observeSceneSize, createModelCache, reconcileResidents, sizeRenderer} from '../sceneResources.js';
import {createPetting, PET_DURATION} from '../petting.js';
import {coversPoint} from './roomData.js';
import {simpleMaps, surfaceAt} from './geometry.js';
import {clampAirPoint, isPointBlockedByRoom, resolveVisitorCollisions, visitorBody, visitorsOverlap} from './boundaries.js';
import {extractNavigation, nearestNode, shadowSurface} from './navigation.js';
import {initializeVisitor, loadVisitor, sendVisitor, updateVisitor} from './visitors.js';

function photoSurface(room, camera) {
 const color = new T.Texture(room.photo);
 color.colorSpace = T.SRGBColorSpace;
 color.needsUpdate = true;
 const depth = new T.DataTexture(room.depth, room.width, room.height, T.RedFormat, T.FloatType);
 depth.needsUpdate = true;
 const geometry = new T.PlaneGeometry(2, 2);
 const material = new T.ShaderMaterial({
  uniforms:{
   photo:{value:color}, roomDepth:{value:depth},
   depthScale:{value:camera.far / (camera.far - camera.near)},
   depthOffset:{value:camera.far * camera.near / (camera.far - camera.near)},
  },
  vertexShader:`
   varying vec2 photoUV;
   void main() {
    photoUV = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
   }`,
  fragmentShader:`
   varying vec2 photoUV;
   uniform sampler2D photo;
   uniform sampler2D roomDepth;
   uniform float depthScale;
   uniform float depthOffset;
   void main() {
    float metres = texture2D(roomDepth, vec2(photoUV.x, 1.0 - photoUV.y)).r;
    gl_FragDepth = depthScale - depthOffset / (metres + 0.012);
    gl_FragColor = texture2D(photo, photoUV);
    #include <colorspace_fragment>
   }`,
  depthFunc:T.AlwaysDepth,
  toneMapped:false,
 });
 const mesh = new T.Mesh(geometry, material);
 mesh.frustumCulled = false;mesh.renderOrder = -100;
 return {mesh, dispose(){geometry.dispose();material.dispose();color.dispose();depth.dispose();}};
}

function shadowMap() {
 const canvas = document.createElement('canvas');
 canvas.width = canvas.height = 64;
 const ctx = canvas.getContext('2d'), shade = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
 shade.addColorStop(0, '#2d1d15c4');shade.addColorStop(.48, '#2d1d1574');shade.addColorStop(1, '#2d1d1500');
 ctx.fillStyle = shade;ctx.fillRect(0, 0, 64, 64);
 return new T.CanvasTexture(canvas);
}

const matches = (a, b) => ['type','modelVersion','legacyModel','templateLines','artwork','name','palette'].every(key => a[key] === b[key]);

export function createRoomScene(host, room, {onError, onNotice, onReaction, onVisitors}) {
 let nav = extractNavigation(room);
 if (nav.floor.length < 12) {
  // A bad normal pass should not strand walkers. The measured depth still occludes them.
  nav = extractNavigation({...room, ...simpleMaps(room, room.width, room.height)});
  onNotice?.('This photo has a simple walking floor.');
 }
 const scene = new T.Scene();
 const camera = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(.5 / room.focal)), room.ratio, .10, 25);
 camera.projectionMatrix.elements[9] = room.horizon * 2 - 1;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
 const renderer = new T.WebGLRenderer({antialias:true});
 renderer.outputColorSpace = T.SRGBColorSpace;
 renderer.toneMapping = T.NeutralToneMapping;
 const canvas = renderer.domElement;
 canvas.setAttribute('aria-label','3D drawings playing in the room photo');
 host.appendChild(canvas);

 const background = photoSurface(room, camera);
 scene.add(background.mesh);
 const bounce = new T.HemisphereLight('#ffecd7', '#bda8ac', 2.1);
 const windowLight = new T.DirectionalLight('#fff0d5', 2.0);
 windowLight.position.set(-3, 5, 3);
 scene.add(bounce, windowLight);
 const probe = document.createElement('canvas');
 const lightContext = probe.getContext('2d', {willReadFrequently:true});
 probe.width = 24;probe.height = 16;
 lightContext.drawImage(room.photo, 0, 0, 24, 16);
 const lightValues = lightContext.getImageData(0, 0, 24, 16).data;
 // Match the brighter side of the photo and let the floor softly tint the fill.
 let left = 0, right = 0, red = 0, green = 0, blue = 0;
 for (let i = 0; i < lightValues.length; i += 4) {
  const [r, g, b] = lightValues.subarray(i, i + 3);
  const luma = .21 * r + .72 * g + .07 * b;
  if ((i / 4) % 24 < 12) left += luma;else right += luma;
  if (i >= 24 * 11 * 4) {red += r;green += g;blue += b;}
 }
 windowLight.position.x = left > right ? -3 : 3;
 const floorRange = 24 * 5 * 255;
 const floorColor = new T.Color().setRGB(red / floorRange, green / floorRange, blue / floorRange, T.SRGBColorSpace);
 bounce.groundColor.lerp(floorColor, .24);
 const ground = surfaceAt(room, .5, .84).normal;
 if (ground.y > .72) bounce.position.set(ground.x, ground.y, ground.z);

 const retain = createModelCache(), random = seededRandom(618);
 const shadowTexture = shadowMap(), shadowGeometry = new T.PlaneGeometry(1, 1);
 const treatGeometry = new T.SphereGeometry(.044, 12, 8);
 const treatMaterial = new T.MeshStandardMaterial({color:'#f7aa58', roughness:.76, emissive:'#8a3510', emissiveIntensity:.14});
 const treats = Array.from({length:5}, () => {
  const nibble = new T.Mesh(treatGeometry, treatMaterial);nibble.visible = false;scene.add(nibble);return nibble;
 });
 const normal = new T.Vector3(), up = new T.Vector3(0, 0, 1);
 const ray = new T.Raycaster(), pointer = new T.Vector2();
 const pets = new Map();
 let visitors = [], attraction, snack, time = 0, last = null, paused = false, dead = false, lost = false, dirty = true;
 let revision = 0, frame;
 const state = {room, nav, renderer, camera, scene, visitors, time:0, feedCount:0, petCount:0, bumpCount:0, attraction:null, snack:null};
 if (import.meta.env.DEV) window.__drawlingsRoom = state;

 const observer = observeSceneSize(host, () => {
  const {width, height} = host.getBoundingClientRect();
  if (width && height) sizeRenderer(renderer, width, height, 1250000);
  dirty = true;
 });
 function hideTreats() {for (const treat of treats) treat.visible = false;}
 function disposeVisitor(visitor) {
  visitor.group.removeFromParent();visitor.shadow?.removeFromParent();visitor.shadow?.material.dispose();
  pets.get(visitor.f.id)?.effect.dispose();pets.delete(visitor.f.id);
  visitor.release();
 }
 function placeShadow(visitor) {
  const {group, shadow, air} = visitor;
  const point = group.position;
  const support = shadowSurface(room, nav, point);
  shadow.visible = !!support;
  if (!support) return;
  const height = Math.max(0, point.y - support.height);
  shadow.position.set(point.x, support.height + .014, point.z);
  normal.set(support.normal.x, Math.max(.8, support.normal.y), support.normal.z).normalize();
  shadow.quaternion.setFromUnitVectors(up, normal);
  const size = visitor.shadowSize * (1 + height * .41);
  shadow.scale.set(size * 1.3, size * .69, 1);
  shadow.material.opacity = (air ? .30 : .70) / (1 + height * 2.2);
 }
 function render() {
  renderer.render(scene, camera);
  dirty = false;
 }
 function animate(now) {
  if (dead || lost) return;
  frame = requestAnimationFrame(animate);
  if (document.hidden) {last = null;return;}
  if (paused && !dirty) return;
  const dt = paused || last === null ? 0 : Math.min(.04, (now - last) / 1000);
  last = now;time += dt;state.time = time;
  if (attraction && time >= attraction.until) {attraction = null;state.attraction = null;}
  for (const visitor of visitors) {
   const interested = attraction?.ids.has(visitor.f.id);
   const beforeBump = visitor.bump;
   updateVisitor(visitor, room, nav, visitors, dt, time, interested, random);
   if (visitor.bump !== beforeBump) state.bumpCount++;
  }
  if (!paused && dt > 0 && visitors.length > 1) {
   const resolved = resolveVisitorCollisions(visitors, room, nav, time);
   if (resolved) state.bumpCount += resolved;
  }
  for (const visitor of visitors) placeShadow(visitor);
  if (snack) {
   const age = time - snack.time;
   const fall = Math.min(1, age / .52);
   for (let i = 0; i < treats.length; i++) {
    const spread = (i - 2) * .039;
    treats[i].position.lerpVectors(snack.release, snack.point, fall * fall);
    treats[i].position.x += spread;
    treats[i].position.z += Math.sin(i * 4) * .035;
    treats[i].position.addScaledVector(snack.normal, .055);
   }
   const eater = age > .52 && visitors.find(visitor => attraction?.ids.has(visitor.f.id) &&
    visitor.group.position.distanceTo(snack.point) < (visitor.air ? Math.max(.44, visitor.bodyRadius + .16) : Math.max(.40, visitor.bodyRadius + .14)));
   if (age > 9 || eater) {
    hideTreats();snack = null;state.snack = null;
    if (eater) {
     eater.happy = time;
     onReaction?.('eat', eater.f.name);
    }
   }
  }
  for (const [id, pet] of pets) {
   if (time - pet.time > PET_DURATION) {pet.effect.dispose();pets.delete(id);}
   else pet.effect.update(time - pet.time);
  }
  render();
 }
 frame = requestAnimationFrame(animate);

 function attract(point, kind, approach, label) {
  const best = [...visitors].sort((a, b) => a.group.position.distanceTo(point) - b.group.position.distanceTo(point)).slice(0, 4);
  const ids = new Set(best.map(visitor => visitor.f.id));
  attraction = {ids, kind, label, point, until:time + 9};
  state.attraction = attraction;
  const walkers = best.filter(v => !v.air), flyers = best.filter(v => v.air);
  const sameLevel = approach ? nav.nodes.filter(n => Math.abs(n.y - approach.y) < .16) : null;
  walkers.forEach((visitor, rank) => {
   const spread = walkers.length > 1 ? (rank - (walkers.length - 1) / 2) * .36 : 0;
   const target = {...point, x:point.x + spread};
   const pool = sameLevel?.length ? sameLevel : nav.nodes;
   const stop = approach && nearestNode(pool, {...approach, x:approach.x + spread});
   sendVisitor(visitor, room, nav, target, stop, visitors);
  });
  flyers.forEach((visitor, rank) => {
   const spread = flyers.length > 1 ? (rank - (flyers.length - 1) / 2) * .46 : 0;
   const target = {...point, x:point.x + spread};
   if (kind !== 'snack') {
    const safe = clampAirPoint(room, {x:target.x, y:target.y + .18, z:target.z + .34}, visitorBody(visitor));
    visitor.target = new T.Vector3(safe.x, safe.y, safe.z);
   } else sendVisitor(visitor, room, nav, target, null, visitors);
  });
  dirty = true;
 }
 function pet(visitor) {
  if (!visitor) return;
  const id = visitor.f.id;
  visitor.happy = time;
  pets.get(id)?.effect.dispose();
  const effect = createPetting(scene, {group:{position:visitor.group.position, scale:{x:.45}}}, random);
  pets.set(id, {effect, time});
  state.petCount++;
  onReaction?.('pet', visitor.f.name);dirty = true;
 }
 function pickVisitor(u, v) {
  const {clientWidth,clientHeight} = canvas;
  const dx = 4 / clientWidth, dy = 4 / clientHeight;
  const roots = visitors.map(visitor => visitor.group);
  // Keep touch targets forgiving at silhouette edges without picking through furniture.
  for (const [x,y] of [[u,v],[u-dx,v],[u+dx,v],[u,v-dy],[u,v+dy]]) {
   pointer.set(x * 2 - 1, 1 - y * 2);
   ray.setFromCamera(pointer, camera);
   const {point} = surfaceAt(room, x, y);
   for (const hit of ray.intersectObjects(roots, true)) {
    if (hit.point.z < point.z - .012) break;
    let object = hit.object;
    while (object.parent && object.parent !== scene) object = object.parent;
    const visitor = visitors.find(visitor => visitor.group === object);
    if (visitor) return visitor;
   }
  }
 }

 function contextLost(event) {
  event.preventDefault();lost = true;cancelAnimationFrame(frame);onNotice?.('The room is taking a graphics break.');
 }
 function contextRestored() {
  lost = false;last = null;dirty = true;onNotice?.('');frame = requestAnimationFrame(animate);
 }
 canvas.addEventListener('webglcontextlost', contextLost);
 canvas.addEventListener('webglcontextrestored', contextRestored);
 return {
  state, pickVisitor, pet,
  focusObject(object, tap) {
   const [x,y,w,h] = object.rect;
   const probes = [...(tap ? [tap] : []), ...(object.stops ?? [])];
   // A lampshade or the gap between chair legs can have an empty bounding-box centre.
   // Sample the visible cutout for a supported approach when opened from the list.
   for (let row = 0; row < object.height; row += 2) {
    for (let col = 0; col < object.width; col += 2) {
     probes.push([x+(col+.5)*w/object.width, y+(row+.5)*h/object.height]);
    }
   }
   const surfaces = probes.filter(([u,v]) => coversPoint(object,u,v)).map(([u,v]) => surfaceAt(room,u,v));
   if (!surfaces.length) return;
   const top = surfaces.find(surface => surface.normal.y > .72 && surface.point.y + room.cameraHeight > .18);
   const point = new T.Vector3().copy((tap ? surfaces[0] : top ?? surfaces[0]).point);
   const approach = nearestNode(nav.nodes, top?.point ?? {...point, y:-room.cameraHeight, z:point.z + .38});
   attract(point, 'object', approach, object.label);
  },
  exploreAt(u, v) {
   const {point, normal} = surfaceAt(room, u, v);
   const target = new T.Vector3().copy(point);
   const approach = normal.y > .72 ? nearestNode(nav.nodes, point) :
    nearestNode(nav.floor, {...point, y:-room.cameraHeight, z:point.z + .25});
   attract(target, 'spot', approach, 'Room surface');
  },
  feed(u, v) {
   const {point, normal:direction} = surfaceAt(room, u, v);
   const wall = direction.y < .65;
   const approach = wall ? nearestNode(nav.floor, {...point, z:point.z + .18}) : null;
   const landing = new T.Vector3().copy(approach ?? point);
   const release = new T.Vector3().copy(point);
   if (wall) release.z += .06;
   else release.y += .64;
   const perpendicular = wall && approach ? new T.Vector3(0, 1, 0) :
    new T.Vector3(direction.x, direction.y, Math.max(-.1, direction.z)).normalize();
   snack = {point:landing, release, normal:perpendicular, time};
   state.snack = snack;state.feedCount++;
   for (const treat of treats) treat.visible = true;
   attract(landing, 'snack', approach, 'Snack');
  },
  setPaused(value) {paused = value;state.paused = value;last = null;dirty = true;},
  async setVisitors(records) {
   const version = ++revision, isCurrent = () => !dead && version === revision;
   const failed = [];
   try {
    await reconcileResidents(records, visitors, {
     record:visitor => visitor.f, matches, isCurrent, dispose:disposeVisitor,
     async build(f) {
      try {return await loadVisitor(f, retain, renderer.capabilities.getMaxAnisotropy(), isCurrent);}
      catch (error) {failed.push({error, f});return null;}
     },
     commit(next) {
      visitors = next.filter(Boolean);state.visitors = visitors;
      const used = new Set(visitors.map(visitor => visitor.slot).filter(slot => slot !== undefined));
      const placed = visitors.filter(visitor => visitor.group.parent);
      const floor = nav.floor.length ? nav.floor : nav.nodes;
      for (const visitor of visitors) {
       if (visitor.group.parent) continue;
       let slot = 0;
       while (used.has(slot)) slot++;
       used.add(slot);
       const body = visitorBody(visitor);
       const u = [.24,.72,.55,.39,.83,.16,.62,.46][slot % 8];
       const v = visitor.air ? .72 : [.72,.64,.81,.68][slot % 4];
       const preferred = nearestNode(floor, surfaceAt(room, u, v).point) ?? floor[Math.floor(random() * floor.length)];
       const clearOf = candidate =>
        (visitor.air || !isPointBlockedByRoom(room, candidate, body, {ignoreFloor:true})) &&
        placed.every(other => !visitorsOverlap(candidate, body, other.group.position, visitorBody(other), .12));
       let start = preferred;
       if (start && !clearOf(start)) {
        const alt = floor.find(node => clearOf(node));
        if (alt) start = alt;
       }
       initializeVisitor(visitor, slot, start, room);
       placed.push(visitor);
       visitor.shadow = new T.Mesh(shadowGeometry, new T.MeshBasicMaterial({
        map:shadowTexture, transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
       }));
       scene.add(visitor.shadow, visitor.group);
      }
      if (visitors.length > 1) resolveVisitorCollisions(visitors, room, nav, time);
      onVisitors?.(visitors.length);dirty = true;
      for (const {error, f} of failed) onError?.(error, f);
     },
    });
   } catch (error) {if (isCurrent()) onError?.(error);}
  },
  picture() {
   if (lost || dead) return Promise.reject(new Error('The room is still opening.'));
   render();
   return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Couldn’t save this picture.')), 'image/png'));
  },
  dispose() {
   if (dead) return;
   dead = true;revision++;cancelAnimationFrame(frame);observer.disconnect();
   canvas.removeEventListener('webglcontextlost', contextLost);canvas.removeEventListener('webglcontextrestored', contextRestored);
   visitors.forEach(disposeVisitor);
   background.dispose();shadowTexture.dispose();shadowGeometry.dispose();treatGeometry.dispose();treatMaterial.dispose();
   scene.clear();renderer.dispose();renderer.forceContextLoss();canvas.remove();
   if (import.meta.env.DEV && window.__drawlingsRoom === state) delete window.__drawlingsRoom;
  },
 };
}
