import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl']});
const context=await browser.newContext({viewport:{width:1440,height:1000},recordVideo:{dir:'output/verification/motion-video',size:{width:1440,height:1000}}});
const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://localhost:5173');await page.waitForFunction(()=>window.__littleOcean?.ready&&window.__littleOcean.reefLoaded);
 await page.evaluate(()=>{
  window.motionFrames=[];window.motionRecording=true;
  const capture=()=>{if(!window.motionRecording)return;const ocean=window.__littleOcean;window.motionFrames.push({time:ocean.time,fish:ocean.fishObjects.map(f=>({id:f.fish.id,type:f.fish.type,p:f.group.position.toArray(),yaw:f.group.rotation.y,tail:f.tail?.rotation.toArray().slice(0,3)}))});requestAnimationFrame(capture);};requestAnimationFrame(capture);
 });
 for(let i=0;i<6;i++){await page.waitForTimeout(6000);await page.screenshot({path:`output/verification/motion-${i+1}.png`});}
 await page.getByRole('button',{name:'Pause aquarium'}).click();
 const frozen=await page.evaluate(()=>window.__littleOcean.fishObjects.map(f=>({p:f.group.position.toArray(),r:f.group.rotation.toArray(),tail:f.tail?.rotation.toArray(),phase:f.swimUniforms[0]?.clock.value})));
 await page.waitForTimeout(400);
 const after=await page.evaluate(()=>window.__littleOcean.fishObjects.map(f=>({p:f.group.position.toArray(),r:f.group.rotation.toArray(),tail:f.tail?.rotation.toArray(),phase:f.swimUniforms[0]?.clock.value})));
 expect(after).toEqual(frozen);
 const frames=await page.evaluate(()=>{window.motionRecording=false;return window.motionFrames;});
 let maxTurnRate=0,maxSpeed=0;const distance={};
 for(let i=1;i<frames.length;i++){const dt=frames[i].time-frames[i-1].time;if(dt<=0)continue;for(let j=0;j<frames[i].fish.length;j++){const f=frames[i].fish[j],prev=frames[i-1].fish[j],d=Math.hypot(...f.p.map((x,k)=>x-prev.p[k]));distance[f.type]=(distance[f.type]||0)+d;maxSpeed=Math.max(maxSpeed,d/dt);maxTurnRate=Math.max(maxTurnRate,Math.abs(f.yaw-prev.yaw)/dt);}}
 expect(maxTurnRate).toBeLessThan(1.06);expect(maxSpeed).toBeLessThan(2.5);
 for(const type of ['tropical','angel','puffer','dolphin','jellyfish'])expect(distance[type]).toBeGreaterThan(.5);
 const dolphins=frames.flatMap(f=>f.fish.filter(s=>s.type==='dolphin'));expect(Math.max(...dolphins.map(f=>f.tail[2]))-Math.min(...dolphins.map(f=>f.tail[2]))).toBeGreaterThan(.2);expect(dolphins.every(f=>f.tail[1]===0)).toBe(true);
 expect(errors).toEqual([]);
 fs.writeFileSync('output/verification/motion-result.json',JSON.stringify({passed:true,seconds:frames.at(-1).time-frames[0].time,frames:frames.length,maxTurnRate,maxSpeed,distance,pausedPosePreserved:true,dolphinTailMovesVertically:true,browserErrors:errors},null,2));
 console.log('MOTION_OK',JSON.stringify({maxTurnRate,maxSpeed,distance,frames:frames.length}));
}finally{await context.close();await browser.close();}
