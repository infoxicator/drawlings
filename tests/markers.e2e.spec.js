import {test,expect} from '@playwright/test';
test('four-marker photo alignment preserves handwriting across species, perspective, orientation and shadows',async({page})=>{
 await page.goto('/');
 const results=await page.evaluate(async()=>await (await import('/tests/fixtures/markerPhotos.js')).verifyMarkerPhotos());
 expect(results.filter(r=>r.alignment==='automatic')).toHaveLength(16);
 expect(Math.max(...results.filter(r=>r.error!==undefined).map(r=>r.error))).toBeLessThan(3);
});
test('a sideways photo auto-previews, transfers its handwriting, swims and survives reload',async({page})=>{
 await page.goto('/');await page.waitForFunction(()=>window.__littleOcean?.ready);
 const data=await page.evaluate(async()=>(await (await import('/tests/fixtures/markerPhotos.js')).markerPhoto('dolphin',{tilted:true,turns:1})).data);
 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
 await page.getByLabel('Upload coloured fish template').setInputFiles({name:'MIA.png',mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});
 await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
 await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
 await page.getByLabel('What’s your fish called?').fill('Marker MIA');
 await page.getByRole('button',{name:'Let my fish swim'}).click();
 await page.waitForFunction(()=>window.__littleOcean.fishObjects.some(f=>f.fish.name==='Marker MIA'));
 await page.waitForFunction(()=>window.__littleOcean.fishObjects.find(f=>f.fish.name==='Marker MIA')?.group.visible);
 const evidence=await page.evaluate(async()=>{
  const f=window.__littleOcean.fishObjects.find(f=>f.fish.name==='Marker MIA'),mesh=f.model.getObjectByName('Paint_Body_dolphin'),c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d');g.drawImage(mesh.material.map.image,0,0,1000,640);
  const ink=[...g.getImageData(460,350,1,1).data],colour=[...g.getImageData(620,350,1,1).data],before=f.group.position.clone();await new Promise(r=>setTimeout(r,1200));
  return {ink,colour,distance:f.group.position.distanceTo(before),id:f.fish.id,artwork:f.fish.artwork};
 });
 expect(evidence.ink[0]).toBeGreaterThan(180);expect(evidence.ink[1]).toBeLessThan(90);expect(evidence.colour[1]).toBeGreaterThan(170);expect(evidence.distance).toBeGreaterThan(.03);
 await page.reload();await page.waitForFunction(id=>window.__littleOcean?.fishObjects.some(f=>f.fish.id===id),evidence.id);
 expect(await page.evaluate(id=>window.__littleOcean.fishObjects.find(f=>f.fish.id===id).fish.artwork,evidence.id)).toBe(evidence.artwork);
 const paint=await page.evaluateHandle(id=>{
  const residents=window.__littleOcean.fishObjects.filter(f=>f.fish.id===id||f.fish.type==='jellyfish');
  return residents.map(f=>{
   const mesh=f.model.getObjectByName('Paint_Body_'+f.fish.type);
   return {fish:f,mesh,geometry:mesh.geometry,texture:mesh.material.map};
  });
 },evidence.id);
 await page.getByRole('button',{name:'Submarine dive'}).click();
 await page.waitForFunction(()=>Boolean(window.__littleOcean?.dive));
 const checkPaint=()=>page.evaluate(rows=>rows.map(({fish,mesh,geometry,texture})=>{
  const resident=window.__littleOcean.fishObjects.find(f=>f.fish.id===fish.fish.id);
  return resident===fish&&resident.group.getObjectById(mesh.id)===mesh&&mesh.visible&&
   mesh.geometry===geometry&&mesh.material.map===texture&&texture===resident.texture&&
   mesh.material.roughness===.9&&resident.model.children.every(part=>part.visible);
 }),paint);
 expect(await checkPaint()).toEqual([true,true]);
 await page.getByRole('button',{name:'Surface'}).click();
 expect(await checkPaint()).toEqual([true,true]);
 await paint.dispose();
});
test('incomplete markers offer manual review with an explicit warning',async({page})=>{
 await page.goto('/');
 const data=await page.evaluate(async()=>(await (await import('/tests/fixtures/markerPhotos.js')).markerPhoto('puffer',{missing:1})).data);
 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();await page.getByLabel('Upload coloured fish template').setInputFiles({name:'hidden-corner.png',mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});
 await expect(page.getByText(/We found 3 of 4 markers/)).toBeVisible();await expect(page.getByRole('button',{name:'Top left alignment corner'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Preview my fish'})).toBeEnabled();await expect(page.getByRole('button',{name:'Let my fish swim'})).toHaveCount(0);
});

test('camera JPEG and PNG inputs keep their pixels and large photos are resized losslessly for alignment',async({page})=>{
 await page.goto('/');
 const results=await page.evaluate(async()=>{
  const {decodeScanPhoto}=await import('/src/identifyTemplate.js');
  const out=[];
  for(const [mime,w,h] of [['image/jpeg',672,480],['image/png',672,480],['image/jpeg',3000,2000]]){
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const g=c.getContext('2d');g.fillStyle='#e7b18b';g.fillRect(0,0,w,h);
   g.strokeStyle='#762063';g.lineWidth=3;g.stroke(new Path2D('M20 50L21 30L27 42L34 30L34 50 M40 36V50'));
   const blob=await new Promise(resolve=>c.toBlob(resolve,mime,.9));
   const file=new File([blob],'sheet.'+(mime==='image/png'?'png':'jpg'),{type:mime});
   const photo=await decodeScanPhoto(file);
   const raw=new Image();raw.src=URL.createObjectURL(blob);
   await raw.decode();
   const sample=document.createElement('canvas');sample.width=photo.naturalWidth;sample.height=photo.naturalHeight;
   const ctx=sample.getContext('2d');ctx.imageSmoothingQuality='high';
   ctx.drawImage(raw,0,0,sample.width,sample.height);URL.revokeObjectURL(raw.src);
   const ref=ctx.getImageData(0,0,80,80).data;
   ctx.drawImage(photo,0,0);const actual=ctx.getImageData(0,0,80,80).data;
   out.push([photo.naturalWidth,photo.naturalHeight,ref.every((v,i)=>v===actual[i])]);
  }
  return out;
 });
 expect(results).toEqual([[672,480,true],[672,480,true],[2400,1600,true]]);
});
