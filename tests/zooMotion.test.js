import test from 'node:test';
import assert from 'node:assert/strict';
import {WALK,makeWalker,advanceWalker,stepFeet,walkBodyPose,groundHeight,routeTo} from '../src/zooMotion.js';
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
 assert.ok(feet.filter(f=>!f.swing).length>=2);
 feet.forEach((f,i)=>{if(!f.swing){assert.deepEqual(f.plant,plants[i]);assert.equal(f.lift,0);}assert.ok(Number.isFinite(offsets[i].y));});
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

test('each species accelerates into its own four-beat walk with matching left and right timing',()=>{
 for(const [type,p] of Object.entries(WALK).filter(([,p])=>p.stride)){
  for(const dt of [1/30,1/60])for(const cycle of [.23,.37,.60,.95]){
   const w={type,x:0,z:0,heading:0,cycle},contacts=[];
   const feet=[-.5,.5,-.5,.5].map((x,i)=>({x,y:0,z:i<2?.25:-.25}));
   let speed=0,previousCadence=0;
   for(let time=0;time<8;time+=dt){
    const before=feet.map(f=>f.swing),previous=w.cycle;
    speed+=(p.speed-speed)*(1-Math.exp(-2.8*dt));w.x+=speed*dt;
    stepFeet(w,feet,dt,1,0,()=>0);
    if(time>.3){
     const cadence=(w.cycle-previous)/dt;
     assert.ok(cadence>=previousCadence-1e-8&&cadence<=p.speed/p.stride+1e-6,type+' accelerates smoothly');
     previousCadence=cadence;
    }
    feet.forEach((f,i)=>{if(before[i]&&!f.swing)contacts.push({i,cycle:w.cycle});});
   }
   assert.ok(contacts.length>=16,type);
   contacts.slice(1).forEach((c,i)=>{
    assert.equal(c.i,(contacts[i].i+1)%4,type+' footfall order');
    const gap=c.i%2?p.foreLag:.5-p.foreLag;
    assert.ok(Math.abs(c.cycle-contacts[i].cycle-gap)<dt*p.speed/p.stride+.001,type+' footfall spacing');
   });
   contacts.slice(2).forEach((c,i)=>assert.ok(Math.abs(c.cycle-contacts[i].cycle-.5)<.04,type+' opposite-side timing'));
  }
 }
});

test('the lion reaches forward with a low paw while the zebra folds and lifts its forehoof',()=>{
 function passingPose(type){
  const p=WALK[type],dt=1/120,w={type,x:0,z:0,heading:0,cycle:0};
  const feet=[-.5,.5,-.5,.5].map((x,i)=>({x,y:0,z:i<2?.21:-.21}));
  for(let n=0;n<1200;n++){
   w.x+=dt*p.speed;
   stepFeet(w,feet,dt,1,0,()=>0);
   const f=feet[1];
   if(n>480&&f.swing&&f.progress>=.48&&f.progress<=.52){
    return {advance:(f.plant.x-f.from.x)/(f.to.x-f.from.x),height:f.lift};
   }
  }
  assert.fail(type+' did not reach its passing pose');
 }
 const lion=passingPose('lion'),zebra=passingPose('zebra');
 assert.ok(lion.advance>zebra.advance+.19,'the paw reaches ahead while the hoof is still tucked');
 assert.ok(zebra.height>lion.height*1.3,'the zebra clears the ground higher');
});

test('shoulders, hips and head take weight evenly across left and right steps',()=>{
 for(const [type,p] of Object.entries(WALK).filter(([,p])=>p.stride)){
  let maxPitch=0;
  for(let i=0;i<60;i++){
   const pose=walkBodyPose(type,i/60,1,1),other=walkBodyPose(type,i/60+.5,1,1);
   for(const key of ['height','pitch','nod'])assert.ok(Math.abs(pose[key]-other[key])<1e-8,type+' '+key);
   assert.ok(Math.abs(pose.sway+other.sway)<1e-8,type+' mirrors the weight shift');
   maxPitch=Math.max(maxPitch,Math.abs(pose.pitch));
  }
  assert.ok(maxPitch>p.settle,type+' articulates the spine through the passing pose');
 }
});
