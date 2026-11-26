import test from 'node:test';
import assert from 'node:assert/strict';
import {WALK,makeWalker,advanceWalker,stepFeet,groundHeight,routeTo} from '../src/zooMotion.js';
const rng=()=>{let seed=123;return()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);};
for(const type of ['elephant','rhino','buffalo','lion','zebra','pangolin'])test(`${type} wanders, rests, and stays on dry land`,()=>{
 const w=makeWalker(type,0,8,rng()),goals=new Set();let rests=0;
 for(let i=0;i<18000;i++){
  advanceWalker(w,1/60,{bounds:8});
  assert.ok(Math.hypot((w.x-5)/3.7,(w.z-.8)/2.6)>=.99999);
  assert.ok(Math.abs(w.x)<=6.4&&w.z>=-2.6&&w.z<=3.1);
  assert.ok(w.speed<=WALK[type].speed+.00001);
  if(w.destination)goals.add(JSON.stringify(w.destination));if(w.speed===0)rests++;
 }
 assert.ok(goals.size>8);assert.ok(rests>10);assert.ok(w.distance>WALK[type].speed*300*.35);
});
test('supporting feet stay planted as the body moves and turns',()=>{
 const w=makeWalker('elephant',0,8,rng());Object.assign(w,{x:0,z:0,heading:0,cycle:0,speed:.3});
 const feet=[-.6,.6,-.4,.8].map((x,i)=>({x,y:.045,z:i<2?.15:-.2}));
 stepFeet(w,feet,1/60,1,groundHeight(0,0)-.045);
 const plants=feet.map(f=>({...f.plant}));w.x=.01;w.heading=.01;
 const offsets=stepFeet(w,feet,1/60,1,groundHeight(w.x,w.z)-.045);
 feet.forEach((f,i)=>{assert.deepEqual(f.plant,plants[i]);if(!f.swing)assert.equal(f.lift,0);assert.ok(Number.isFinite(offsets[i].y));});
});
test('stopped feet settle onto the terrain and pause freezes the walker',()=>{
 const w=makeWalker('zebra',0,8,rng());Object.assign(w,{x:0,z:0,speed:0});
 const feet=[-.6,.6,-.4,.8].map(x=>({x,y:.045,z:0,lift:.1}));
 for(let i=0;i<60;i++)stepFeet(w,feet,1/60,1,groundHeight(0,0)-.045);
 feet.forEach(f=>assert.equal(f.lift,0));const before=JSON.stringify(w);advanceWalker(w,0,{bounds:8});assert.equal(JSON.stringify(w),before);
});
test('pond-crossing destinations get intermediate waypoints',()=>{
 const route=routeTo({x:0,z:0},{x:8,z:0},11);assert.ok(route.length>1);assert.deepEqual(route.at(-1),{x:8,z:0});
});
test('body contacts separate overlapping land animals before foot placement',async()=>{
 const {resolveWalkerContacts}=await import('../src/zooMotion.js');
 const a={x:0,z:0,heading:0,scale:1},b={x:.2,z:0,heading:0,scale:1};
 resolveWalkerContacts([a,b],8);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>2.5);
});
test('a herd keeps choosing new destinations instead of remaining in a traffic jam',async()=>{
 const {resolveWalkerContacts}=await import('../src/zooMotion.js');const random=rng();
 const herd=Object.keys(WALK).map((type,i)=>makeWalker(type,i,7,random)),goals=herd.map(()=>new Set());
 for(let i=0;i<18000;i++){
  herd.forEach((w,j)=>{advanceWalker(w,1/60,{bounds:7,neighbors:herd});if(w.destination)goals[j].add(JSON.stringify(w.destination));});resolveWalkerContacts(herd,7);
 }
 goals.forEach(g=>assert.ok(g.size>=8));
});

test('relaxed walking cadence and low foot clearance avoid rapid high stepping',()=>{
 for(const p of Object.values(WALK).filter(p=>p.stride)){
  assert.ok(p.speed/p.stride<=1.15,'at most 1.15 complete gait cycles per second');
  assert.ok((1-p.duty)*p.stride/p.speed>=.26,'swing takes at least a quarter second');
  assert.ok(p.lift<=.055,'feet clear the ground without high knees');
 }
});

test('flyers travel nose first through turns, including when food moves their orbit',()=>{
 for(const type of ['eagle','butterfly']){
  const w=makeWalker(type,0,8,rng());
  advanceWalker(w,1/60,{bounds:8});
  for(let i=0;i<3600;i++){
   const {x,z}=w;
   advanceWalker(w,1/60,{bounds:8,feed:i>900&&i<1800?{x:6,z:2}:null});
   const dx=w.x-x,dz=w.z-z,distance=Math.hypot(dx,dz);
   assert.ok(distance>WALK[type].speed/60*.75);
   assert.ok((Math.cos(w.heading)*dx-Math.sin(w.heading)*dz)/distance>.999);
   assert.ok(Math.abs(w.bank)<=.51&&Math.abs(w.x)<=6.4&&w.z>=-2.6&&w.z<=3.1);
  }
 }
});

test('the eagle alternates articulated power strokes with a sustained level glide',async()=>{
 const {flightPose}=await import('../src/zooMotion.js');
 const poses=Array.from({length:120},(_,i)=>flightPose('eagle',.65+i/60));
 const angles=poses.map(p=>p.shoulder);
 assert.ok(Math.max(...angles)-Math.min(...angles)>.9);
 assert.ok(poses.some(p=>p.shoulder>.25&&p.wrist<0));
 for(const t of [3.5,4.2,5.6,6.1]){
  const pose=flightPose('eagle',t);
  assert.equal(pose.shoulder,.115);assert.equal(pose.wrist,.07);
 }
});
