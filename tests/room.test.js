import test from 'node:test';
import assert from 'node:assert/strict';
import {calibrateFloor, decodeDepth, decodeNormals, project, simpleMaps, surfaceAt, unproject} from '../src/room/geometry.js';
import {clampAirPoint, findBlockingVisitor, isPointBlockedByRoom, isSegmentClear, resolveVisitorCollisions, visitorsOverlap} from '../src/room/boundaries.js';
import {extractNavigation, nearestNode, routeBetween, shadowSurface} from '../src/room/navigation.js';

const lens = {ratio:1.5, horizon:.35, focal:1, cameraHeight:1.2, backDepth:6};
const close = (actual, expected, tolerance = .015) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`);

test('metric depth, signed normals and the off-axis photo projection stay aligned', () => {
 assert.deepEqual([...decodeDepth([0,0,0,255,255,0,0,255], .5, 12)], [.5,12]);
 assert.deepEqual([...decodeDepth([0,0,0,255,255,255,0,255], .25,16,true)], [.25,16]);
 const [x,y,z,wx,wy,wz] = decodeNormals([128,255,128,255,128,128,255,255]);
 close(x,0);close(y,1);close(z,0);close(wx,0);close(wy,0);close(wz,1);
 const point = unproject(lens,.72,.61,4.25);
 close(point.z,-4.25);close(project(lens,point).u,.72);close(project(lens,point).v,.61);
 const room = {...lens,...simpleMaps(lens,180,120)};
 close(surfaceAt(room,.5,.82).point.y,-1.2);
 close(surfaceAt(room,.5,.15).point.z,-6);
 close(calibrateFloor(room),1.2);
});

test('walkers follow floor around a blocked cell and hop onto supported furniture', () => {
 const room = {...lens,...simpleMaps(lens,240,160)};
 for (let y=0;y<room.height;y++) {
  for (let x=0;x<room.width;x++) {
   const i=y*room.width+x;
   const u=(x+.5)/room.width, v=(y+.5)/room.height;
   const floorDepth=room.depth[i];
   const xAtFloor=unproject(room,u,v,floorDepth).x;
   if (Math.abs(xAtFloor)<.42 && floorDepth>3.2 && floorDepth<3.9) {
    room.normals.set([0,0,1],i*3);
   }
   if (u>.43 && u<.57 && v>.50 && v<.546) {
    room.depth[i]=(.7)/(v-room.horizon);
    room.normals.set([0,1,0],i*3);
   }
  }
 }
 const nav=extractNavigation(room);
 assert.ok(nav.floor.length>100);
 const chair=nearestNode(nav.nodes,{x:0,y:-.7,z:-4.1});
 close(chair.y,-.7);
 const start=nearestNode(nav.floor,{x:-.85,y:-1.2,z:-3.6});
 const goal=nearestNode(nav.floor,{x:.85,y:-1.2,z:-3.6});
 const floorRoute=routeBetween(start,goal);
 assert.equal(floorRoute.at(-1)?.node,goal);
 assert.ok(floorRoute.every(({node})=>!(Math.abs(node.x)<.29 && node.y<-.99 && node.z<-3.37 && node.z>-3.72)));
 const chairRoute=routeBetween(start,chair);
 assert.equal(chairRoute.at(-1)?.node,chair);
 assert.ok(chairRoute.some(step=>step.hop));
 const shadow=shadowSurface(room,nav,{...chair,y:chair.y+.4});
 close(shadow.height,chair.y);close(shadow.normal.y,1);
});

test('an unreachable target stops at a reachable edge', () => {
 const end={x:2,y:0,z:0,links:[]};
 const edge={x:.3,y:0,z:0,links:[]};
 const start={x:0,y:0,z:0,links:[{node:edge,hop:false}]};
 assert.deepEqual(routeBetween(start,end),[{node:edge,hop:false}]);
});

test('the local adapter accepts phone portrait photos and forwards the selected credential to Google', async t => {
 const {Readable} = await import('node:stream');
 const {EventEmitter} = await import('node:events');
 const {localRoomMapping} = await import('../scripts/room/local-mapping.mjs');
 const {ROOM_ASPECTS} = await import('../src/room/gemini.js');
 const google=[];
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  google.push({url,headers:init.headers,body:JSON.parse(init.body)});
  return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'YQ=='}}]}}]});
 });
 let handler;
 localRoomMapping('server-test-value').configureServer({middlewares:{use:(_,fn)=>handler=fn}});
 async function post(aspectRatio, clientKey) {
  const req=Readable.from([Buffer.from(JSON.stringify({aspectRatio,pass:'depth',image:'data:image/jpeg;base64,YQ=='}))]);
  Object.assign(req,{method:'POST',socket:{remoteAddress:'127.0.0.1'},headers:{'content-type':'application/json','x-gemini-api-key':clientKey}});
  const res=Object.assign(new EventEmitter(),{setHeader(){},end(data){this.result=JSON.parse(data);}});
  await handler(req,res);
  return {status:res.statusCode,body:res.result};
 }
 for(const aspect of ROOM_ASPECTS) assert.equal((await post(aspect)).status,200);
 assert.equal((await post('9:16','portrait-test-value')).status,200);
 assert.equal((await post('2:6')).status,400);
 assert.equal(google.at(-1).headers['x-goog-api-key'],'portrait-test-value');
 assert.equal(google[0].headers['x-goog-api-key'],'server-test-value');
 assert.equal(google.at(-1).body.generationConfig.imageConfig.aspectRatio,'9:16');
 assert.ok(google.every(call=>call.url==='https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3:generateContent'));
 assert.deepEqual([...decodeDepth([255,255,255,255,0,0,0,255],.5,12,false,true)],[.5,12]);
});

test('room boundaries block walls and mid-room furniture while leaving open space behind foreground objects', () => {
 const room = {...lens, ...simpleMaps(lens, 240, 160)};
 // Put a vertical foreground furniture barrier around the centre at depth 2.6 m.
 for (let y = 0; y < room.height; y++) {
  for (let x = 0; x < room.width; x++) {
   const u = (x + .5) / room.width, v = (y + .5) / room.height;
   if (u > .40 && u < .60 && v > .34 && v < .62) {
    const i = y * room.width + x;
    room.depth[i] = 2.6;
    room.normals.set([0, 0, 1], i * 3);
   }
  }
 }
 const flyer = {radius:.26, height:.32, air:true};
 // Open space in front of the furniture is clear.
 assert.equal(isPointBlockedByRoom(room, {x:0, y:-.2, z:-1.9}, flyer), false);
 // Penetrating the furniture face at depth 2.6 m is blocked.
 assert.equal(isPointBlockedByRoom(room, {x:0, y:-.2, z:-2.6}, flyer), true);
 // Flying straight through the furniture from front to back is blocked.
 assert.equal(isSegmentClear(room, {x:0, y:-.2, z:-1.9}, {x:0, y:-.2, z:-3.8}, flyer), false);
 // Open space well behind the foreground furniture remains clear for real depth occlusion.
 assert.equal(isPointBlockedByRoom(room, {x:0, y:-.2, z:-4.1}, flyer), false);
 // Penetrating the back wall at depth 6 m is blocked.
 assert.equal(isPointBlockedByRoom(room, {x:0, y:-.2, z:-5.95}, flyer), true);
 // Clamping a target inside the back wall pulls it into open room space.
 const clamped = clampAirPoint(room, {x:0, y:-.2, z:-6.2}, flyer);
 assert.equal(isPointBlockedByRoom(room, clamped, flyer), false);
 assert.ok(-clamped.z < room.backDepth - flyer.radius);
});

test('visitors bump and separate instead of phasing through each other', () => {
 const room = {...lens, ...simpleMaps(lens, 180, 120)};
 const nav = extractNavigation(room);
 const pos = (x, y, z) => ({x, y, z, set(nx, ny, nz) {this.x = nx;this.y = ny;this.z = nz;}});
 const a = {air:false, bodyRadius:.28, bodyHeight:.42, bump:-10, group:{position:pos(-.12, -1.2, -3.4)}};
 const b = {air:false, bodyRadius:.28, bodyHeight:.42, bump:-10, group:{position:pos(.12, -1.2, -3.4)}};
 // Moving A closer into B is detected as a blocking collision.
 assert.ok(findBlockingVisitor(a, {x:0, y:-1.2, z:-3.4}, [a, b]));
 // Pairwise solver separates overlapping visitors beyond their combined physical radii.
 const count = resolveVisitorCollisions([a, b], room, nav, 5);
 assert.equal(count, 2);
 assert.equal(visitorsOverlap(a.group.position, {radius:.28, height:.42, air:false}, b.group.position, {radius:.28, height:.42, air:false}, .02), null);
 assert.equal(a.bump, 5);
 assert.equal(b.bump, 5);
});
