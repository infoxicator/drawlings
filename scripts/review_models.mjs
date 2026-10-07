import {chromium} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl']});
const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://localhost:5173');await page.waitForFunction(()=>window.__littleOcean?.ready&&window.__littleOcean.reefLoaded);
await page.screenshot({path:'output/verification/reference-aquarium.png'});
await page.evaluate(async()=>{
 const {createOcean}=await import('/src/Aquarium.jsx'),{createSamples}=await import('/src/fish.js');
 document.body.innerHTML='<div id="review" style="height:100vh;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:1fr 1fr;background:#102955"></div>';
 const grid=document.getElementById('review');window.reviewEngines=[];
 for(const type of ['dolphin','tropical','puffer','jellyfish']){const box=document.createElement('div');box.className='ocean-canvas';box.style.cssText='position:relative;min-height:0;min-width:0;width:100%;height:100%;border:1px solid #405275';const title=document.createElement('span');title.textContent=type;title.style.cssText='position:absolute;left:20px;top:16px;color:#cfe4e8;font:18px sans-serif';box.append(title);grid.append(box);const engine=createOcean(box,{preview:true});await engine.setFish([createSamples().find(f=>f.type===type)]);engine.state.camera.position.z=4.9;engine.setPaused(true);window.reviewEngines.push(engine);}
});await page.waitForTimeout(1500);await page.screenshot({path:'output/verification/reference-models.png'});
await page.evaluate(()=>window.reviewEngines.forEach(e=>{e.state.camera.position.set(3,1.1,4.1);e.state.camera.lookAt(0,.1,0);}));await page.waitForTimeout(300);await page.screenshot({path:'output/verification/models-three-quarter.png'});
await page.evaluate(()=>window.reviewEngines.forEach(e=>{e.state.camera.position.set(2.5,.75,1.65);e.state.camera.lookAt(.75,-.25,0);}));await page.waitForTimeout(300);await page.screenshot({path:'output/verification/mouth-closeups.png'});
fs.writeFileSync('output/verification/reference-browser-errors.json',JSON.stringify(errors));console.log('MODEL_REVIEW',errors);
await browser.close();
