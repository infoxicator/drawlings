import test from 'node:test';
import assert from 'node:assert/strict';
import {winterQuality,winterPixelBudget} from '../src/christmasQuality.js';

test('Christmas retains full quality at 60 Hz and steps down after sustained slow animation',()=>{
 const q=winterQuality(false);
 for(let i=0;i<90;i++)assert.equal(q.observe(i%7===0?80:16.7),false);
 assert.equal(q.tier,0);
 for(const tier of [1,2]){
  for(let i=0;i<89;i++)assert.equal(q.observe(36),false);
  assert.ok(q.observe(36));assert.equal(q.tier,tier);
 }
 assert.equal(winterPixelBudget(0,true),1500000);
 assert.ok(winterPixelBudget(2,true)<winterPixelBudget(1,true));
 assert.equal(winterQuality(true).tier,2);
});

test('persistent long frames teach the next winter view its starting tier',()=>{
 const learned=[],q=winterQuality(false,0,tier=>learned.push(tier));
 for(let i=0;i<24;i++)q.observe(100);
 assert.deepEqual(learned,[1,2]);
 const portrait=winterQuality(false,learned.at(-1));
 assert.equal(portrait.tier,2);assert.equal(portrait.observe(16.7),false);
});

test('the departure budget includes a long frame already in progress at handoff',async()=>{
 const {departureMetrics,performanceFailures}=await import('../scripts/christmas/departure_budget.mjs');
 const frames=[{start:100,ms:50},...Array.from({length:605},(_,i)=>({start:150+i*16.67,ms:16.67}))];
 const capture={marks:{'enter-village':1,'village-ready':20,'board-click':50},boarded:125,keydown:140,frames};
 const result=departureMetrics(capture);
 assert.equal(result.firstControls.maxMs,50);assert.equal(result.flight.maxMs,50);
 assert.equal(result.clickToControlsMs,75);assert.equal(result.flight.p99Ms,16.67);
 assert.deepEqual(performanceFailures(result),['first half-second exceeded 25 ms','flight exceeded 25 ms']);
 const healthy=Array.from({length:650},(_,i)=>({start:i*16.67,ms:16.67}));
 const paints=healthy.map(f=>({...f}));paints.splice(12,3,{start:healthy[12].start,ms:50.01});
 const skippedPaint=departureMetrics({...capture,frames:healthy,paints});
 assert.ok(skippedPaint.firstSteeringPaintMs<16.7);
 assert.deepEqual(performanceFailures(skippedPaint),['scene submission lost its frame budget']);
});

test('the native controls and sustained flight guards catch one missed refresh',async()=>{
 const {performanceFailures}=await import('../scripts/christmas/departure_budget.mjs');
 const oneMiss={maxMs:33.3,p99Ms:16.8};
 const metrics={adapter:'ANGLE Metal Renderer',clickToControlsMs:99,firstControls:oneMiss,
  flight:oneMiss,firstPickup:oneMiss,firstSteeringPaintMs:15,movingScene:oneMiss};
 assert.deepEqual(performanceFailures(metrics),['first half-second exceeded 25 ms','first pickup exceeded 25 ms','flight exceeded 25 ms','scene submission lost its frame budget']);
});
