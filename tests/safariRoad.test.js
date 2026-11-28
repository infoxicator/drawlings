import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createSafariRoad} from '../src/safariRoad.js';
import {COURSE_SCALE_X,COURSE_SCALE_Z,courseHeight,viewingAreas} from '../src/safariCourse.js';

test('the Safari road follows the terrain and gives cars a speed advantage over grass',()=>{
 const road=createSafariRoad(),point=new Vector3();
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(let i=0;i<200;i++){
  road.sample(point,i/200);
  minX=Math.min(point.x,minX);maxX=Math.max(point.x,maxX);
  minZ=Math.min(point.z,minZ);maxZ=Math.max(point.z,maxZ);
  assert.ok(Math.abs(point.y-courseHeight(point.x,point.z))<1e-8);
  assert.ok(Math.hypot((point.x/COURSE_SCALE_X-5)/3.7,(point.z/COURSE_SCALE_Z-.8)/2.6)>=1,'the road stays clear of the pond');
  assert.equal(road.speedFactor(point),1);
 }
 assert.ok(maxX-minX>27&&maxZ-minZ>14,'the course has room to drive between stops');
 assert.ok(road.speedFactor(point.set(-3,0,.5))<.7);
});

test('assisted steering can take a short route across the sampling seam',()=>{
 const road=createSafariRoad();
 const start=road.sample(new Vector3(),.96),end=road.sample(new Vector3(),.08);
 const route=[start,...road.route(start,end)];
 const distance=route.slice(1).reduce((sum,point,i)=>sum+point.distanceTo(route[i]),0);
 assert.ok(distance<12,'crossing the seam stays on the shorter side of the loop');
 assert.ok(route.at(-1).distanceTo(end)<1e-8);
});

test('the viewing areas are spaced around the loop and reachable from the road',()=>{
 const road=createSafariRoad(),point=new Vector3(),progress=viewingAreas.map(area=>{
  const at=road.progressAt(area);
  road.sample(point,at);
  const distance=Math.hypot(point.x-area.x,point.z-area.z);
  assert.ok(distance>2&&distance<5,area.name);
  return at;
 }).sort((a,b)=>a-b);
 progress.forEach((at,i)=>{
  const next=progress[i+1]??progress[0]+1;
  assert.ok(next-at>.065&&next-at<.28,'viewing areas are distributed around the loop');
 });
});
