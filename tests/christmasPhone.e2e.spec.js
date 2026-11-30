import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {CHRISTMAS_TYPES} from '../src/templateCodes.js';

for(const type of CHRISTMAS_TYPES)for(const exposure of ['pale','glare','curl','shadow','warm','blur','jpeg','combined']){
 test(type+' registers and wears a '+exposure+' phone exposure',async({page},info)=>{
  await page.goto('/');const village=()=>page.getByRole('button',{name:'Christmas',exact:true}).click();
  await village();
  const {jpeg,reference}=await page.evaluate(async args=>(await import('/tests/fixtures/winterPhone.js')).winterPhonePhoto(...args),[type,exposure]);
  await page.getByRole('button',{name:'Bring a friend to life'}).click();
  await page.getByLabel('Upload coloured Christmas template').setInputFiles({name:'indoor.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg.split(',')[1],'base64')});
  await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
  const name='Indoor '+type;await page.locator('#fish-name').fill(name);await page.getByRole('button',{name:'Visit Little North Pole'}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);await page.reload();await village();
  await page.waitForFunction(n=>window.__littleChristmas?.animals.some(a=>a.f.name===n&&a.texture),name);
  const result=await page.evaluate(async({name,reference})=>{
   const a=window.__littleChristmas.animals.find(a=>a.f.name===name),type=a.f.type;
   const {panelMarks,measureOrbitMarks}=await import('/tests/fixtures/crayonChristmas.js');
   const {compareTransferredInk}=await import('/tests/fixtures/zooTransfer.js');
   const {measurePhoneColour,phoneMark}=await import('/tests/fixtures/winterPhone.js');
   return {type,panels:panelMarks(a,phoneMark),colour:await measurePhoneColour(type,reference,a.f.artwork),
    views:await compareTransferredInk(a,reference,window.__littleChristmas.renderer,pose=>measureOrbitMarks(pose,phoneMark))};
  },{name,reference});
  await page.getByRole('button',{name:/My Christmas friends/}).click();await page.getByRole('button',{name:new RegExp(name)}).click();
  const canvas=page.locator('.detail-preview [data-ready=true] canvas');await canvas.waitFor();
  const rect=await canvas.boundingBox();await page.mouse.move(rect.x+rect.width*.65,rect.y+rect.height*.55);await page.mouse.down();
  await page.mouse.move(rect.x+rect.width*.31,rect.y+rect.height*.55,{steps:8});await page.mouse.up();
  await canvas.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  if(exposure==='combined')await canvas.screenshot({path:info.outputPath('orbit.png')});
  await writeFile(info.outputPath('pigment.png'),Buffer.from(result.colour.crop.split(',')[1],'base64'));delete result.colour.crop;
  await writeFile(info.outputPath('exposure.json'),JSON.stringify({...result,exposure}));
  expect(result.type).toBe(type);expect(result.colour.pigmentPixels).toBeGreaterThan(1000);
  expect(result.colour.pigmentMedian).toBeLessThanOrEqual(14);expect(result.colour.pigmentP90).toBeLessThanOrEqual(40);
  expect(result.colour.paperMedian).toBeLessThanOrEqual(10);
  for(const drift of result.colour.markDrift){expect(drift).not.toBeNull();expect(drift).toBeLessThan(4.5);}
  for(const mark of result.panels){expect(mark.own).toBeGreaterThan(60);expect(mark.foreign,mark.owner+' ink on unrelated panels').toBe(0);}
  for(const view of Object.values(result.views))for(const mark of view){
   if(mark.pixels>35)expect(mark.overlap/mark.pixels).toBeGreaterThan(.48);
  }
 });
}
