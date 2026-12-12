import {calibrateFloor, decodeDepth, decodeNormals, ROOM_FAR, ROOM_NEAR, simpleMaps} from './geometry.js';
import {generateRoomPass, MAP_FAR, MAP_NEAR, ROOM_ASPECTS} from './gemini.js';

export const PRESETS = [
 {id:'living', name:'Cozy Living Room', image:'/rooms/living.webp', ratio:1.5},
 {id:'bedroom', name:'Kids’ Bedroom', image:'/rooms/bedroom.webp', ratio:1.5},
];

const KEY = 'drawlings-room-gemini-key';
export const roomKey = () => {try {return localStorage.getItem(KEY) ?? '';} catch {return '';}};
export function saveRoomKey(key) {
 if (key) localStorage.setItem(KEY, key);
 else localStorage.removeItem(KEY);
}

function canvas(width, height) {
 const result = document.createElement('canvas');
 result.width = width;
 result.height = height;
 return result;
}

async function decode(imageURL) {
 const image = new Image();
 image.src = imageURL;
 await image.decode();
 return image;
}

function raster(image, width, height, crop) {
 const context = canvas(width, height).getContext('2d', {willReadFrequently:true});
 context.imageSmoothingEnabled = false;
 if (crop) {
  const [x, y, w, h] = crop;
  context.drawImage(image, x * image.width, y * image.height, w * image.width, h * image.height, 0, 0, width, height);
 } else context.drawImage(image, 0, 0, width, height);
 return context.getImageData(0, 0, width, height).data;
}

export async function preparePhoto(file) {
 if (file.size > 30_000_000) throw new Error('Choose a photo smaller than 30 MB.');
 const url = URL.createObjectURL(file);
 let photo;
 try {photo = await decode(url);} catch {throw new Error('This photo couldn’t be opened. Try a JPEG, PNG or WebP.');}
 finally {URL.revokeObjectURL(url);}
 if (Math.min(photo.width, photo.height) < 120) throw new Error('Choose a room photo at least 120 pixels wide and tall.');
 const ratio = photo.width / photo.height;
 const choices = ROOM_ASPECTS.map(label => {const [w, h] = label.split(':').map(Number); return {label, ratio:w/h};});
 const aspect = choices.reduce((best, next) => Math.abs(Math.log(next.ratio / ratio)) < Math.abs(Math.log(best.ratio / ratio)) ? next : best);
 const factor = Math.min(1, 1200 / Math.max(photo.width, photo.height));
 const width = Math.round(photo.width * factor), height = Math.round(photo.height * factor);
 const original = canvas(width, height);
 original.getContext('2d').drawImage(photo, 0, 0, width, height);
 const framed = canvas(Math.max(width, Math.round(height * aspect.ratio)), Math.max(height, Math.round(width / aspect.ratio)));
 const x = Math.floor((framed.width - width) / 2), y = Math.floor((framed.height - height) / 2);
 const context = framed.getContext('2d');
 // Extend the photo at the margins. The same margins are cropped from the maps.
 context.drawImage(original, 0, 0, framed.width, framed.height);
 context.drawImage(original, x, y);
 return {
  name:file.name.replace(/\.[^.]*$/, '').replace(/[-_]+/g, ' ').slice(0, 45) || 'My photo',
  ratio:width / height, image:original.toDataURL('image/jpeg', .88),
  framed:{image:framed.toDataURL('image/jpeg', .86), aspectRatio:aspect.label},
  crop:[x / framed.width, y / framed.height, width / framed.width, height / framed.height],
 };
}

const href = node => node.getAttribute('href') || node.getAttribute('xlink:href');
const validRaster = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z\d+/=\s]+$/i;
const SVG_NS = 'http://www.w3.org/2000/svg';
const paintTags = new Set(['image','path','rect','circle','ellipse','polygon','polyline']);
const attributes = ['x','y','width','height','rx','ry','cx','cy','r','d','points','preserveAspectRatio'];
const paintAttrs = ['transform','fill','stroke','fill-rule','stroke-width','opacity','fill-opacity','stroke-opacity'];
const ignoredLayer = /(?:^|[-_ ])(?:bg|background|inpainted|shadow[s]?|typography|title|subtitle|logo)(?:$|[-_ ])/i;

// Walk the painted tree, resolving local references in place. Keep only inert
// geometry and embedded raster images when building each object's hit mask.
export function readObjectLayers(source, crop, photoRatio) {
 if (source.length > 30_000_000) return [];
 const binary = atob(source.slice(source.indexOf(',') + 1));
 const bytes = new Uint8Array(binary.length);
 for (let i=0; i<binary.length; i++) bytes[i] = binary.charCodeAt(i);
 const xml = new TextDecoder().decode(bytes);
 const svg = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
 if (svg.localName !== 'svg') return [];
 const viewBox = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
 const [left, top, width, height] = viewBox?.length === 4 ? viewBox :
  [0, 0, parseFloat(svg.getAttribute('width')), parseFloat(svg.getAttribute('height'))];
 const [x, y, w, h] = crop;
 if (!(width > 0 && height > 0) || Math.abs(Math.log(width*w/(height*h*photoRatio))) > .035) return [];
 const ids = new Map(Array.from(svg.querySelectorAll('[id]'), node => [node.id, node]));
 const layers = [];
 const element = tag => document.createElementNS(SVG_NS, tag);
 let remaining = 4096;
 function visit(node, ancestors, subject, references) {
  if (--remaining < 0 || ancestors.length > 48 || ignoredLayer.test(node.id) ||
      node.getAttribute('pointer-events') === 'none' || node.getAttribute('display') === 'none') return;
  const tag = node.localName;
  if (tag === 'g' || tag === 'use') {
   const group = element('g');
   for (const name of paintAttrs) {
    const value = node.getAttribute(name);
    if (value && !/url\s*\(/i.test(value)) group.setAttribute(name, value);
   }
   const chain = [...ancestors, group];
   if (tag === 'use') {
    const ref = href(node);
    const target = ref?.startsWith('#') && ids.get(ref.slice(1));
    if (!target || references.includes(target)) return;
    const dx = parseFloat(node.getAttribute('x')) || 0, dy = parseFloat(node.getAttribute('y')) || 0;
    if (dx || dy) group.setAttribute('transform', (group.getAttribute('transform') || '') + ` translate(${dx} ${dy})`);
    visit(target, chain, {id:target.id}, [...references, target]);
   } else {
    for (const child of node.children) visit(child, chain, subject ?? (node.id ? node : null), references);
   }
   return;
  }
  if (!paintTags.has(tag)) return;
  const shape = element(tag);
  if (tag === 'image') {
   const url = href(node);
   if (!validRaster.test(url || '')) return;
   shape.setAttribute('href', url);
  }
  for (const name of [...attributes, ...paintAttrs]) {
   const value = node.getAttribute(name);
   if (value && !/url\s*\(/i.test(value)) shape.setAttribute(name, value);
  }
  const owner = references.length ? subject : node.id ? node : node.closest('g[id]') ?? node;
  let layer = layers.at(-1);
  if (layer?.owner !== owner) {
   if (layers.length >= 12) return;
   const root = element('svg');
   const ratio = width*w/(height*h);
   root.setAttribute('width', Math.max(1, Math.round(720*Math.min(1, ratio))));
   root.setAttribute('height', Math.max(1, Math.round(720*Math.min(1, 1/ratio))));
   root.setAttribute('viewBox', [left+x*width,top+y*height,w*width,h*height].join(' '));
   root.setAttribute('preserveAspectRatio','none');
   layer = {root,owner};layers.push(layer);
  }
  let parent = layer.root;
  for (const group of ancestors) parent = parent.appendChild(group.cloneNode(false));
  parent.appendChild(shape);
 }
 for (const node of svg.children) visit(node, [], null, []);
 return layers.map(({owner,root}) => {
  const label = owner.id.replace(/^(?:(?:layer|subject|object)[-_])+/i, '').replace(/[-_]+/g, ' ').trim().slice(0,36);
  const svg = new XMLSerializer().serializeToString(root);
  return {label:label ? label[0].toUpperCase() + label.slice(1) : 'Room object', rect:[0,0,1,1],
   blob:new Blob([svg], {type:'image/svg+xml'})};
 });
}

// An SVG subject can be full-frame even when its visible pixels form a small cutout.
async function trimLayer(object) {
 try {
  const url = URL.createObjectURL(object.blob);
  let image;
  try {image = await decode(url);} finally {URL.revokeObjectURL(url);}
  const scale = Math.min(1, 512 / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const pixels = raster(image, width, height);
  let left = width, right = 0, top = height, bottom = 0, visible = 0;
  for (let y = 0; y < height; y++) {
   for (let x = 0; x < width; x++) {
    if (pixels[(y * width + x) * 4 + 3] < 32) continue;
    left = Math.min(left, x);right = Math.max(right, x + 1);
    top = Math.min(top, y);bottom = Math.max(bottom, y + 1);
    visible++;
   }
  }
  const [x, y, w, h] = object.rect;
  if (!visible || visible / (width * height) * w * h > .8) return null;
  const cropped = canvas(right - left, bottom - top);
  cropped.getContext('2d').drawImage(image, left / width * image.width, top / height * image.height,
   cropped.width / width * image.width, cropped.height / height * image.height, 0, 0, cropped.width, cropped.height);
  return {label:object.label, rect:[x + left / width * w, y + top / height * h, cropped.width / width * w, cropped.height / height * h],
   image:cropped.toDataURL('image/webp', .92)};
 } catch {return null;}
}

export async function analyzePhoto(photo, key, onProgress, signal) {
 let complete = 0;
 signal.throwIfAborted();
 const timeout = AbortSignal.timeout(225_000);
 const controller = AbortSignal.any ? null : new AbortController();
 const upstream = controller?.signal ?? AbortSignal.any([signal, timeout]);
 const cancel = event => controller.abort(event.target.reason);
 if (controller) {
  signal.addEventListener('abort', cancel, {once:true});
  timeout.addEventListener('abort', cancel, {once:true});
 }
 async function pass(name) {
  try {
   if (key) return await generateRoomPass(name, photo.framed, key, upstream);
   if (import.meta.env.DEV) {
    const response = await fetch('/api/room-map', {
     method:'POST', headers:{'Content-Type':'application/json'}, signal:upstream,
     body:JSON.stringify({pass:name, ...photo.framed}),
    });
    const result = await response.json();
    if (response.ok) return result.map;
    throw new Error(result.error);
   }
   throw new Error('Add a Gemini API key to map your photo, or play with a simple floor.');
  } finally {
   if (!signal.aborted) onProgress(++complete);
  }
 }
 const [depth, normals, layers] = await Promise.allSettled(['depth','normals','objects'].map(pass)).finally(() => {
  if (controller) {
   signal.removeEventListener('abort', cancel);
   timeout.removeEventListener('abort', cancel);
  }
 });
 signal.throwIfAborted();
 if (timeout.aborted && (depth.status === 'rejected' || normals.status === 'rejected')) {
  throw new Error('Mapping took too long. Try again or play with a simple floor.');
 }
 if (depth.status === 'rejected') throw depth.reason;
 if (normals.status === 'rejected') throw normals.reason;
 let objects = [];
 if (layers.status === 'fulfilled') {
  try {
   objects = (await Promise.all(readObjectLayers(layers.value, photo.crop, photo.ratio).map(trimLayer))).filter(Boolean);
  } catch { /* Keep usable depth and normals. */ }
 }
 signal.throwIfAborted();
 return {
  depth:depth.value, normals:normals.value, objects, crop:photo.crop,
  near:MAP_NEAR, far:MAP_FAR, depthEncoding:'white-near', simplifiedObjects:!objects.length,
 };
}

export function localPhoto(photo, analysis = null) {
 return {
  id:crypto.randomUUID(), name:photo.name, image:photo.image, ratio:photo.ratio, createdAt:Date.now(),
  horizon:.34, focal:1.025, backDepth:7.5, cameraHeight:1.18, ...analysis,
 };
}

export async function loadRoom(entry, signal) {
 let metadata = entry;
 if (!entry.createdAt) {
  const response = await fetch(`/rooms/${entry.id}/room.json`, {signal});
  if (!response.ok) throw new Error('The starter room couldn’t be loaded.');
  metadata = await response.json();
 }
 const room = {...entry, ...metadata};
 const height = Math.min(480, Math.max(10, Math.round(720 / room.ratio)));
 const width = Math.min(720, Math.max(10, Math.round(height * room.ratio)));
 const photo = await decode(room.image);
 signal.throwIfAborted();
 if (entry.createdAt && !room.depth) return {...room, photo, objects:[], ...simpleMaps(room, width, height)};
 const preset = !entry.createdAt;
 const [depth, normals] = await Promise.all([
  decode(preset ? `/rooms/${entry.id}/depth.png` : room.depth),
  decode(preset ? `/rooms/${entry.id}/normals.png` : room.normals),
 ]);
 signal.throwIfAborted();
 if (!preset) {
  const [, , cropW, cropH] = room.crop ?? [0, 0, 1, 1];
  const framedRatio = room.ratio * cropH / cropW;
  if ([depth, normals].some(map => Math.abs(Math.log(map.width / map.height / framedRatio)) > .035)) {
   throw new Error('The maps didn’t match your photo’s shape. Try mapping again or play with a simple floor.');
  }
 }
 const maps = {
  ...room, photo, width, height, near:ROOM_NEAR, far:ROOM_FAR,
  depth:decodeDepth(raster(depth, width, height, room.crop), room.near, room.far, preset, room.depthEncoding === 'white-near'),
  normals:decodeNormals(raster(normals, width, height, room.crop)),
 };
 if (!preset) {
  maps.cameraHeight = calibrateFloor(maps) ?? maps.cameraHeight;
  // Ignore extreme single-pixel depth estimates when bounding indoor flight.
  const sorted = maps.depth.filter((_, i) => i % 23 === 0).sort();
  maps.backDepth = Math.max(3, sorted[Math.floor(sorted.length * .88)]);
 }
 return maps;
}

export async function loadHitMasks(objects) {
 return (await Promise.all(objects.map(async object => {
  try {
   const image = await decode(object.image);
   const width = 96, height = Math.max(12, Math.min(120, Math.round(width * image.height / image.width)));
   const alpha = raster(image, width, height);
   // Highlight just the silhouette. Repainting the photo cutout here would
   // cover visitors standing in front of the furniture during the flash.
   const outline = canvas(width, height);
   const ctx = outline.getContext('2d'), pixels = ctx.createImageData(width, height);
   const solid = (x,y) => x>=0 && x<width && y>=0 && y<height && alpha[(y*width+x)*4+3]>100;
   for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
    if (!solid(x,y)) continue;
    if (!solid(x-1,y) || !solid(x+1,y) || !solid(x,y-1) || !solid(x,y+1)) {
     pixels.data.set([255,224,160,255],(y*width+x)*4);
    }
   }
   ctx.putImageData(pixels,0,0);
   return {...object, width, height, alpha, outline:outline.toDataURL()};
  } catch {return null;}
 }))).filter(Boolean);
}

export function coversPoint(object, u, v) {
 const [x, y, w, h] = object.rect;
 const localX = (u - x) / w, localY = (v - y) / h;
 return localX >= 0 && localX < 1 && localY >= 0 && localY < 1 &&
  object.alpha[(Math.floor(localY * object.height) * object.width + Math.floor(localX * object.width)) * 4 + 3] > 100;
}

export function hitObject(objects, u, v) {
 if (objects.findLast) return objects.findLast(object => coversPoint(object, u, v));
 for (let i = objects.length - 1; i >= 0; i--) {
  if (coversPoint(objects[i], u, v)) return objects[i];
 }
}
