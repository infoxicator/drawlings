import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {createSafariRoad} from '../src/safariRoad.js';
import {groundHeight} from '../src/zooMotion.js';

test('the Safari road follows the terrain and gives cars a speed advantage over grass',()=>{
 const road=createSafariRoad(),point=new Vector3();
 for(let i=0;i<200;i++){
  road.sample(point,i/200);
  assert.ok(Math.abs(point.y-groundHeight(point.x,point.z))<1e-8);
  assert.ok(Math.hypot((point.x-5)/3.7,(point.z-.8)/2.6)>=1,'the road stays clear of the pond');
  assert.equal(road.speedFactor(point),1);
 }
 assert.ok(road.speedFactor(point.set(-3,0,.5))<.7);
});

test('assisted steering can take a short route across the sampling seam',()=>{
 const road=createSafariRoad();
 const start=road.sample(new Vector3(),.96),end=road.sample(new Vector3(),.08);
 const route=[start,...road.route(start,end,11.1,-3.85,4.45)];
 const distance=route.slice(1).reduce((sum,point,i)=>sum+point.distanceTo(route[i]),0);
 assert.ok(distance<8,'crossing the seam stays on the shorter side of the loop');
 assert.ok(route.at(-1).distanceTo(end)<1e-8);
});
