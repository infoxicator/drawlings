export const ROOM_NEAR = .25;
export const ROOM_FAR = 16;

export function pixelIndex(map, u, v) {
 const x = Math.max(0, Math.min(map.width - 1, Math.floor(u * map.width)));
 const y = Math.max(0, Math.min(map.height - 1, Math.floor(v * map.height)));
 return y * map.width + x;
}

// Depth is distance along the camera's negative Z axis, in metres.
export function unproject(room, u, v, depth) {
 return {
  x: (u - .5) * room.ratio * depth / room.focal,
  y: (room.horizon - v) * depth / room.focal,
  z: -depth,
 };
}

export function project(room, {x, y, z}) {
 return {u: .5 - x * room.focal / (z * room.ratio), v: room.horizon + y * room.focal / z};
}

export function surfaceAt(room, u, v) {
 const index = pixelIndex(room, u, v);
 const point = unproject(room, u, v, room.depth[index]);
 const [x, y, z] = room.normals.subarray(index * 3, index * 3 + 3);
 return {point, normal: {x, y, z}};
}

export function decodeDepth(rgba, near, far, packed = false, whiteNear = false) {
 const depth = new Float32Array(rgba.length / 4);
 for (let i = 0; i < depth.length; i++) {
  const j = i * 4;
  const value = packed ? (rgba[j] * 256 + rgba[j + 1]) / 65535 : rgba[j] / 255;
  depth[i] = near + (far - near) * (whiteNear ? 1 - value : value);
 }
 return depth;
}

export function decodeNormals(rgba) {
 const normals = new Float32Array(rgba.length / 4 * 3);
 for (let i = 0; i < rgba.length; i += 4) {
  const x = rgba[i] / 127.5 - 1, y = rgba[i + 1] / 127.5 - 1, z = rgba[i + 2] / 127.5 - 1;
  const length = Math.hypot(x, y, z) || 1;
  normals.set([x / length, y / length, z / length], i / 4 * 3);
 }
 return normals;
}

export function simpleMaps(room, width, height) {
 const depth = new Float32Array(width * height);
 const normals = new Float32Array(depth.length * 3);
 for (let i = 0; i < depth.length; i++) {
  const v = (Math.floor(i / width) + .5) / height;
  const floor = room.cameraHeight * room.focal / Math.max(.001, v - room.horizon);
  depth[i] = Math.min(floor, room.backDepth);
  normals[i * 3 + (floor < room.backDepth ? 1 : 2)] = 1;
 }
 return {width, height, depth, normals};
}

const median = numbers => numbers.sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

// Recover a usable floor height from bottom-of-photo upward-facing samples.
export function calibrateFloor(room) {
 const heights = [];
 for (let v = .78; v < .96; v += .03) {
  for (let u = .1; u < .95; u += .05) {
   const {point, normal} = surfaceAt(room, u, v);
   if (normal.y > .75 && -point.y > .45 && -point.y < 2.6) heights.push(-point.y);
  }
 }
 const height = heights.length >= 12 && median(heights);
 const deviations = heights.map(value => Math.abs(value - height));
 return height && median(deviations) < .3 ? height : null;
}
