import test from 'node:test';
import assert from 'node:assert/strict';
import {advancePhase,cruisePoint,turnToward} from '../src/swimming.js';

test('a fish maintains cruising speed through a complete curved lap',()=>{
 const span=7,depth=1.5,speed=.8,dt=1/60;let phase=0,min=Infinity,max=0;
 for(let i=0;i<4200;i++){
  const before=cruisePoint(phase,span,depth,0,0);phase=advancePhase(phase,dt,span,depth,speed);const after=cruisePoint(phase,span,depth,0,0);
  const actual=Math.hypot(after.x-before.x,after.z-before.z)/dt;min=Math.min(min,actual);max=Math.max(max,actual);
 }
 assert.ok(phase>2*Math.PI,'covers a full turn at both ends of the aquarium');
 assert.ok(min>.79&&max<.81,`speed stays steady (${min} to ${max})`);
});
test('heading changes use the short turn across the angle boundary and respect a natural turn rate',()=>{
 const start=Math.PI-.01,next=turnToward(start,-Math.PI+.04,1/60);
 assert.ok(next>start&&next-start<.02);
 let angle=0;for(let i=0;i<180;i++){const updated=turnToward(angle,Math.PI,1/60,1);assert.ok(Math.abs(updated-angle)<=1/60+1e-10);angle=updated;}
 assert.ok(angle>2.7);
 assert.equal(turnToward(angle,0,0),angle,'pause freezes heading');
});
