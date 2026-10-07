import {chromium} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({channel:'chrome'}),page=await browser.newPage();
await page.goto('http://localhost:5173');
const samples=await page.evaluate(async()=>{const {createSamples,demoCanvas}=await import('/src/fish.js');return createSamples().map(f=>({...f,png:demoCanvas(f.type,f.palette,f.name).toDataURL('image/png')}));});
fs.mkdirSync('output/blender-textures',{recursive:true});
for(const s of samples){fs.writeFileSync(`output/blender-textures/${s.id}.png`,Buffer.from(s.png.split(',')[1],'base64'));delete s.png;}
fs.writeFileSync('output/blender-textures/samples.json',JSON.stringify(samples,null,2));
await browser.close();console.log('Prepared eight drawing textures for the editable Blender aquarium.');
