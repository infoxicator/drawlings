import {expect,test} from '@playwright/test';
import fs from 'node:fs/promises';
import {CHRISTMAS_TYPES} from '../src/templateCodes.js';

async function village(page){
 await page.goto('/');
 await page.getByRole('button',{name:'Christmas',exact:true}).click();
 await page.waitForFunction(()=>window.__littleChristmas?.ready);
}
async function orbit(page,canvas,turn){
 const box=await canvas.boundingBox(),x=box.x+box.width*.65,y=box.y+box.height*.52;
 await page.mouse.move(x,y);await page.mouse.down();
 await page.mouse.move(x-turn*box.height,y,{steps:8});await page.mouse.up();
 // Allow the inspector's standard OrbitControls damping to settle.
 await canvas.evaluate(async()=>{for(let i=0;i<65;i++)await new Promise(requestAnimationFrame);});
}

for(const type of CHRISTMAS_TYPES){
 test(type+' transfers photographed crayon and three feature marks into the saved Christmas friend',async({page},info)=>{
  await village(page);
  const {photo,reference}=await page.evaluate(async type=>{
   const {christmasCrayonPhoto}=await import('/tests/fixtures/crayonChristmas.js');
   return christmasCrayonPhoto(type);
  },type);
  const name='Crayon '+type;
  await page.getByRole('button',{name:'Bring a friend to life'}).click();
  const mimeType=photo.slice(5,photo.indexOf(';'));
  await page.getByLabel('Upload coloured Christmas template').setInputFiles({
   name:type+(mimeType==='image/jpeg'?'.jpg':'.png'),mimeType,buffer:Buffer.from(photo.split(',')[1],'base64'),
  });
  await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
  await page.locator('#fish-name').fill(name);
  await page.getByRole('button',{name:'Visit Little North Pole'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await village(page);
  await page.waitForFunction(name=>window.__littleChristmas.animals.some(a=>a.f.name===name&&a.texture),name);
  const metrics=await page.evaluate(async({name,reference})=>{
   const {measurePrintedPose}=await import('/tests/fixtures/crayonZoo.js');
   const {compareTransferredInk}=await import('/tests/fixtures/zooTransfer.js');
   const {panelMarks,measureOrbitMarks,measureSignature}=await import('/tests/fixtures/crayonChristmas.js');
   const {animals,renderer}=window.__littleChristmas,a=animals.find(a=>a.f.name===name);
   return {type:a.f.type,pose:await compareTransferredInk(a,reference,renderer,pose=>
    measurePrintedPose(pose,(...pixels)=>measureSignature(a.f.type,...pixels))),
    projection:await compareTransferredInk(a,reference,renderer,measureOrbitMarks),panels:panelMarks(a)};
  },{name,reference});
  await page.getByRole('button',{name:/My Christmas friends/}).click();
  await page.getByRole('button',{name:new RegExp(name)}).click();
  const canvas=page.locator('.detail-preview [data-ready="true"] canvas');
  await expect(canvas).toBeVisible();
  const capture=()=>canvas.evaluate(async c=>{
   const {observeZoomInk}=await import('/tests/fixtures/zooTransfer.js');
   return observeZoomInk(c,true);
  });
  const front=await capture();await orbit(page,canvas,.14);const oblique=await capture();
  await orbit(page,canvas,.36);const back=await capture();
  // Continue through the other side and return to the initial angle. All
  // frames come from normal drag gestures in the saved friend's inspector.
  await orbit(page,canvas,.25);const otherSide=await capture();
  await orbit(page,canvas,.25);const fullTurn=await capture();
  metrics.frameEdges=Object.fromEntries(Object.entries({front,oblique,back,otherSide,fullTurn}).map(([name,v])=>[name,v.edgePixels]));
  for(const [label,image] of Object.entries({paper:reference,front:front.image,orbit:oblique.image,back:back.image,
   'other-side':otherSide.image,'full-turn':fullTurn.image})){
   await fs.writeFile(info.outputPath(label+'.png'),Buffer.from(image.split(',')[1],'base64'));
  }
  await fs.writeFile(info.outputPath('handwriting.png'),Buffer.from(metrics.pose.handwriting.crop.split(',')[1],'base64'));
  delete metrics.pose.handwriting.crop;
  metrics.upload=mimeType;
  await fs.writeFile(info.outputPath('metrics.json'),JSON.stringify(metrics,null,2));
  expect(metrics.frameEdges,'the full friend fits inside every default-zoom orbit view').toEqual({front:0,oblique:0,back:0,otherSide:0,fullTurn:0});
  expect(metrics.type).toBe(type);
  const {pose,projection,panels}=metrics;
  expect(pose.paperLines.total).toBeGreaterThan(500);
  expect(pose.outline,'sheet silhouette overlap').toBeGreaterThan(.97);
  expect(pose.coloured).toBeGreaterThan(2000);
  expect(pose.matching/pose.coloured,'crayon fill').toBeGreaterThan(.9);
  expect(pose.paperLines.hits/pose.paperLines.total,'printed strokes on model').toBeGreaterThan(.9);
  expect(pose.modelLines.hits/pose.modelLines.total,'model strokes on paper').toBeGreaterThan(.9);
  for(const direction of Object.values(pose.handwriting)){
   expect(direction.pixels,'visible handwriting').toBeGreaterThan(60);
   expect(direction.hits/direction.pixels,'handwritten name matches its printed position').toBeGreaterThan(.9);
  }
  for(const eye of pose.eyes){
   expect(eye.offset,'eye centre').toBeLessThan(.25);
   expect(eye.coverage,'eye coverage').toBeGreaterThan(.8);
   expect(eye.coverage,'eye coverage').toBeLessThan(1.2);
  }
  for(const [i,panel] of panels.entries()){
   const measurements=Object.entries(projection).map(([view,marks])=>({view,...marks[i]}));
   const mark=measurements.reduce((best,m)=>m.pixels>best.pixels?m:best);
   for(const m of measurements){
    if(m.pixels>40)expect(m.iou,type+' '+panel.owner+' '+m.view+' projected mark overlap').toBeGreaterThan(.78);
   }
   if(['reindeer','polarbear'].includes(type)){
    // The polar bear wears the loose scarf tail on the near shoulder.
    // Its star should disappear behind the bear when viewed from the far side.
    const rear=projection.back[i];
    if(panel.owner==='ScarfTail'){
     expect(rear.pixels,'tail occluded by the opposite flank').toBe(0);
     expect(rear.found,'scarf star stays off the far shoulder').toBe(0);
    }else expect(rear.pixels,'opposite flank reference').toBeGreaterThan(40);
   }
   if(type==='snowyowl'&&panel.owner.startsWith('Wing')){
    for(const view of ['above','below'])expect(projection[view][i].pixels,panel.owner+' '+view).toBeGreaterThan(40);
   }
   const feature=panels[i].owner;
   expect(mark.pixels,feature+' reference mark').toBeGreaterThan(20);
   expect(mark.iou,feature+' projected mark overlap').toBeGreaterThan(.78);
   expect(Math.max(front.seen[i],oblique.seen[i],back.seen[i]),feature+' visible in inspector').toBeGreaterThanOrEqual(8);
   expect(panels[i].own,feature+' transfer onto intended panel').toBeGreaterThan(100);
   expect(panels[i].foreign,feature+' bleed onto other panels').toBe(0);
  }
 });
}
