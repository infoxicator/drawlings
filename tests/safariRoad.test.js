import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,Vector3} from 'three';
import {createSafariRoad,getSafariViewingAreas} from '../src/safariRoad.js';
import {safariLandscape} from '../src/safariLandscape.js';
import {COURSE_BACK,COURSE_EDGE,COURSE_FRONT,COURSE_SCALE_X,COURSE_SCALE_Z,ROAD_HALF_WIDTH,courseHeight} from '../src/safariCourse.js';

test('the Safari road follows the terrain and gives cars a speed advantage over grass',()=>{
 const road=createSafariRoad(),point=new Vector3();
 let length=0;
 const previous=road.sample(new Vector3(),0);
 for(let i=0;i<200;i++){
  road.sample(point,(i+1)/200);
  length+=point.distanceTo(previous);
  previous.copy(point);
  assert.ok(Math.abs(point.y-courseHeight(point.x,point.z))<1e-8);
  assert.ok(Math.hypot((point.x/COURSE_SCALE_X-5)/3.7,(point.z/COURSE_SCALE_Z-.8)/2.6)>=1,'the road stays clear of the pond');
  assert.ok(Math.abs(point.x/COURSE_SCALE_X)<=10&&point.z/COURSE_SCALE_Z>=-4,'the road stays on the flat meadow without clipping the terrain rim');
  assert.equal(road.speedFactor(point),1);
 }
 assert.ok(length>325&&length<385,'the expanded winding rally course is ~345 m long');
 assert.equal(road.speedFactor(road.roadside(point,.20,ROAD_HALF_WIDTH-.3)),1);
 assert.ok(road.speedFactor(point.set(-3,0,.5))<.8);
});

test('assisted steering can take a short route across the sampling seam',()=>{
 const road=createSafariRoad();
 const start=road.sample(new Vector3(),.96),end=road.sample(new Vector3(),.08);
 const route=[start,...road.route(start,end)];
 const distance=route.slice(1).reduce((sum,point,i)=>sum+point.distanceTo(route[i]),0);
 assert.ok(distance<55,'crossing the seam stays on the shorter side of the loop');
 assert.ok(route.at(-1).distanceTo(end)<1e-8);
});

test('the viewing areas are spaced around the loop and reachable from the road',()=>{
 const road=createSafariRoad(),point=new Vector3(),progress=getSafariViewingAreas().map(area=>{
  const at=road.progressAt(area);
  road.sample(point,at);
  const distance=Math.hypot(point.x-area.x,point.z-area.z);
  assert.ok(distance>4.5&&distance<7,area.name);
  return at;
 }).sort((a,b)=>a-b);
 progress.forEach((at,i)=>{
  const next=progress[i+1]??progress[0]+1;
  assert.ok(next-at>.065&&next-at<.28,'viewing areas are distributed around the loop');
 });
});

test('distant hills clear the driving area and the chase camera',()=>{
 const {group}=safariLandscape(createSafariRoad(),getSafariViewingAreas());
 const hills=group.getObjectByName('Safari distant hills');
 const cameraReach=9,edge=COURSE_EDGE*COURSE_SCALE_X+cameraReach;
 const driveArea=new Box3(
  new Vector3(-edge,-Infinity,COURSE_BACK*COURSE_SCALE_Z-cameraReach),
  new Vector3(edge,Infinity,COURSE_FRONT*COURSE_SCALE_Z+cameraReach)
 );
 hills.geometry.computeBoundingBox();
 const matrix=new Matrix4(),footprint=new Box3();
 assert.equal(hills.count,24);
 for(let i=0;i<hills.count;i++){
  hills.getMatrixAt(i,matrix);
  footprint.copy(hills.geometry.boundingBox).applyMatrix4(matrix);
  assert.ok(!footprint.intersectsBox(driveArea),`hill ${i} overlaps the camera's driving area`);
 }
});
