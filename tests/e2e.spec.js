import {test,expect} from '@playwright/test';
import {SWIM_SPEED} from '../src/swimming.js';
import {TYPES,bodyOutline,toPaper} from '../src/fish.js';
import {templateSVG} from './fixtures/legacyTemplate.js';
import fs from 'node:fs';
import path from 'node:path';
const output=path.resolve('output/verification');fs.mkdirSync(output,{recursive:true});
function colouredSVG(type){
 const t=TYPES[type];const shape=`<polygon points="${bodyOutline(type).map(p=>toPaper(p).join(',')).join(' ')}"/>`+t.fins.map(f=>`<polygon points="${f.map(p=>toPaper(p).join(',')).join(' ')}"/>`).join('')+(t.nose?`<ellipse cx="${toPaper([t.nose.x,t.nose.y])[0]}" cy="${toPaper([t.nose.x,t.nose.y])[1]}" rx="${t.nose.width*1000/3.3}" ry="${t.nose.height*1000/3.3}"/>`:'');
 const art=`<defs><clipPath id="coloured">${shape}</clipPath></defs><g clip-path="url(#coloured)"><rect width="1000" height="640" fill="#65cbd5"/><path d="M70 90Q130 280 70 550M190 70Q250 290 190 590M850 50Q780 290 850 620" stroke="#f5b344" stroke-width="60" fill="none"/><g fill="#5d91d9"><circle cx="380" cy="180" r="30"/><circle cx="590" cy="180" r="27"/><circle cx="670" cy="470" r="32"/></g><path transform="translate(0 ${type==='jellyfish'?-100:0})" d="M345 390V315L385 370L425 315V390M460 315V390M492 390L527 315L565 390M503 365H551" fill="none" stroke="#d53865" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></g>`;
 return templateSVG(type).replace('</g><text x="60" y="789"',art+'</g><text x="60" y="789"');
}
async function photo(page,type,tilted=false){
 const result=await page.evaluate(async({svg,tilted})=>{
  const im=await new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(i);i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});
  const original=document.createElement('canvas');original.width=1120;original.height=860;const g=original.getContext('2d');g.drawImage(im,0,0);
  if(!tilted)return {data:original.toDataURL('image/png'),corners:null};
  const {homography,project}=await import('/src/scan.js');const quad=[[95,145],[1195,65],[1080,1000],[175,950]],h=homography(quad,1120,860),[a,b,c,d,e,f,g0,h0]=h;
  const I=a*e-b*d,inv=[(e-f*h0)/I,(c*h0-b)/I,(b*f-c*e)/I,(f*g0-d)/I,(a-c*g0)/I,(c*d-a*f)/I,(d*h0-e*g0)/I,(b*g0-a*h0)/I];
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=1080;const ctx=canvas.getContext('2d');const input=g.getImageData(0,0,1120,860).data,out=ctx.createImageData(1280,1080);
  for(let y=0;y<1080;y++)for(let x=0;x<1280;x++){const p=(y*1280+x)*4,[sx,sy]=project(inv,x,y);const xx=Math.round(sx),yy=Math.round(sy);if(xx>=0&&xx<1120&&yy>=0&&yy<860){const q=(yy*1120+xx)*4;out.data[p]=input[q];out.data[p+1]=input[q+1];out.data[p+2]=input[q+2];}else {out.data[p]=144;out.data[p+1]=163;out.data[p+2]=168;}out.data[p+3]=255;}ctx.putImageData(out,0,0);
  return {data:canvas.toDataURL('image/png'),corners:[[60,110],[1060,110],[1060,750],[60,750]].map(p=>project(h,...p)).map(([x,y])=>[x/1280,y/1080])};
 },{svg:colouredSVG(type),tilted});
 const filename=path.join(output,`${type}-${tilted?'photograph':'coloured-sheet'}.png`);fs.writeFileSync(filename,Buffer.from(result.data.split(',')[1],'base64'));return {...result,filename};
}
async function waitOcean(page,count=8){await page.waitForFunction(n=>window.__littleOcean?.ready&&window.__littleOcean.fishObjects.length===n&&window.__littleOcean.reefLoaded,count);}
async function upload(page,type,filename,name){
 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
 await page.getByLabel('Upload coloured fish template').setInputFiles(filename);
 await expect(page.getByText(`${TYPES[type].label} recognised`)).toBeVisible();
 await expect(page.getByRole('heading',{name:'Align your photo'})).toBeVisible();
 await expect(page.getByRole('button',{name:/alignment corner$/})).toHaveCount(4);
 await page.getByRole('button',{name:'Preview my fish'}).click();
 await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
 await page.getByLabel('What’s your fish called?').fill(name);
 await page.getByLabel('Made by (optional)').fill('Mia');
 await page.screenshot({path:path.join(output,`${type}-3d-preview.png`),fullPage:false});
 const residents=await page.evaluate(()=>window.__littleOcean.fishObjects.map(f=>({id:f.fish.id,phase:f.swimPhase,position:f.group.position.toArray()})));
 await page.getByRole('button',{name:'Let my fish swim'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);await waitOcean(page,9);
 const continued=await page.evaluate(()=>window.__littleOcean.fishObjects.map(f=>({id:f.fish.id,phase:f.swimPhase,position:f.group.position.toArray()})));
 for(const before of residents){const after=continued.find(f=>f.id===before.id);expect(after.phase).toBeGreaterThanOrEqual(before.phase);expect(Math.hypot(...after.position.map((v,i)=>v-before.position[i]))).toBeLessThan(.9);}
 await page.waitForFunction(name=>window.__littleOcean.fishObjects.find(f=>f.fish.name===name)?.group.visible,name);
}
function textureCheck(page,name){return page.evaluate(name=>{
 const item=window.__littleOcean.fishObjects.find(f=>f.fish.name===name);let mesh;item.model.traverse(o=>{if(o.name.startsWith('Paint_Body_'))mesh=o;});
 const c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d');g.drawImage(mesh.material.map.image,0,0,1000,640);const pixel=(x,y)=>Array.from(g.getImageData(x,y,1,1).data);
 const pixels=g.getImageData(0,0,1000,640).data;let red=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]>140&&pixels[i+1]<100&&pixels[i+2]>40&&pixels[i+2]<150)red++;
 return {id:item.fish.id,type:item.fish.type,writing:pixel(460,item.fish.type==='jellyfish'?250:350),colour:pixel(600,260),redPixels:red,flipY:mesh.material.map.flipY,uvCount:mesh.geometry.attributes.uv.count,position:item.group.position.toArray(),artwork:item.fish.artwork};
 },name);}

test('a tilted coloured photo preserves handwriting on a 3D fish, swims, feeds, pauses, saves and deletes',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await waitOcean(page);
 const fixture=await photo(page,'tropical',true);await upload(page,'tropical',fixture.filename,'Mia Rainbow');
 const check=await textureCheck(page,'Mia Rainbow');expect(check.flipY).toBe(false);expect(check.uvCount).toBeGreaterThan(1000);expect(check.redPixels).toBeGreaterThan(3000);expect(check.writing[0]).toBeGreaterThan(160);expect(check.writing[1]).toBeLessThan(100);expect(check.colour[1]).toBeGreaterThan(150);
 fs.writeFileSync(path.join(output,'transferred-handwriting-texture.png'),Buffer.from(check.artwork.split(',')[1],'base64'));
 await page.waitForTimeout(1200);const moved=await textureCheck(page,'Mia Rainbow');expect(Math.hypot(...moved.position.map((v,i)=>v-check.position[i]))).toBeGreaterThan(.04);
 await page.getByRole('button',{name:'Pause aquarium'}).click();const frozen=await page.evaluate(()=>({time:window.__littleOcean.time,positions:window.__littleOcean.fishObjects.map(f=>f.group.position.toArray())}));await page.waitForTimeout(500);const stopped=await page.evaluate(()=>({time:window.__littleOcean.time,positions:window.__littleOcean.fishObjects.map(f=>f.group.position.toArray())}));expect(stopped).toEqual(frozen);
 const foodDistance=()=>page.evaluate(()=>window.__littleOcean.fishObjects.reduce((sum,f)=>sum+f.group.position.distanceTo({x:0,y:1,z:2}),0)/window.__littleOcean.fishObjects.length);
 const beforeFeeding=await foodDistance();
 await page.getByRole('button',{name:'Feed the fish'}).click();expect(await page.evaluate(()=>window.__littleOcean.feedCount)).toBe(1);await expect(page.getByRole('button',{name:'Play aquarium'})).toHaveCount(0);await page.waitForTimeout(1500);
 // The school approaches the food while leaving room for full-sized fish bodies.
 await expect.poll(foodDistance,{timeout:15000}).toBeLessThan(beforeFeeding*.7);
 await page.screenshot({path:path.join(output,'uploaded-fish-swimming.png'),fullPage:false});
 const picturePromise=page.waitForEvent('download');await page.getByRole('button',{name:'Save aquarium picture'}).click();const picture=await picturePromise;await picture.saveAs(path.join(output,'aquarium-capture.png'));expect(fs.statSync(path.join(output,'aquarium-capture.png')).size).toBeGreaterThan(30000);
 await page.reload();await waitOcean(page,9);const restored=await textureCheck(page,'Mia Rainbow');expect(restored.id).toBe(check.id);expect(restored.artwork).toBe(check.artwork);
 await page.getByRole('button',{name:'Collection',exact:true}).click();await page.getByRole('button',{name:'Your creations'}).click();await page.getByRole('button',{name:/Mia Rainbow/}).click();await expect(page.getByRole('heading',{name:'Hello, Mia Rainbow!'})).toBeVisible();await page.getByRole('button',{name:'Remove fish',exact:true}).click();await page.locator('.delete-confirm').getByRole('button',{name:'Remove fish',exact:true}).click();await expect(page.getByText('No fish yet')).toBeVisible();await page.reload();await waitOcean(page,8);
 expect(errors).toEqual([]);
});
for(const type of ['puffer','dolphin','jellyfish']){
 test(`${type} colouring sheet uploads, maps its colours and handwriting, and joins the swimming aquarium`,async({page})=>{
  await page.goto('/');await waitOcean(page);const fixture=await photo(page,type);const name=`Mia ${TYPES[type].label}`;await upload(page,type,fixture.filename,name);
  const check=await textureCheck(page,name);expect(check.type).toBe(type);expect(check.redPixels).toBeGreaterThan(3000);expect(check.writing[0]).toBeGreaterThan(150);expect(check.writing[1]).toBeLessThan(110);
  const before=check.position;await page.waitForTimeout(1000);const after=(await textureCheck(page,name)).position;expect(Math.hypot(...after.map((v,i)=>v-before[i]))).toBeGreaterThan(.025);
 });
}
test('digital drawing, printable downloads, controls and phone layout work',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await waitOcean(page);
 await page.getByRole('button',{name:'Colouring sheets',exact:true}).click();await expect(page.locator('.template-card')).toHaveCount(4);
 const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:'All sheets (PDF)'}).click();const download=await downloadPromise;expect(download.suggestedFilename()).toContain('.pdf');
 await page.getByRole('button',{name:'Collection',exact:true}).click();await page.getByRole('button',{name:'Your creations'}).click();await page.getByRole('button',{name:'Bring a fish to life'}).click();await page.getByRole('button',{name:/Draw on screen/}).click();await page.getByRole('button',{name:'Start colouring'}).click();
 const canvas=page.getByLabel('Draw colours and handwriting on your fish'),box=await canvas.boundingBox();await page.mouse.move(box.x+box.width*.3,box.y+box.height*.45);await page.mouse.down();await page.mouse.move(box.x+box.width*.64,box.y+box.height*.45,{steps:20});await page.mouse.up();await expect(page.getByRole('button',{name:'Undo stroke'})).toBeEnabled();await page.getByRole('button',{name:'See my fish in 3D'}).click();await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();await page.getByLabel('What’s your fish called?').fill('Pink Pencil');await page.getByRole('button',{name:'Let my fish swim'}).click();await waitOcean(page,9);
 const pixel=await page.evaluate(()=>{const f=window.__littleOcean.fishObjects.find(f=>f.fish.name==='Pink Pencil');const c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d');g.drawImage(f.texture.image,0,0);return Array.from(g.getImageData(470,288,1,1).data);});expect(pixel[0]).toBeGreaterThan(200);expect(pixel[1]).toBeLessThan(150);
 await page.setViewportSize({width:390,height:844});await page.reload();await waitOcean(page,9);await page.screenshot({path:path.join(output,'phone-aquarium.png'),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Play ocean sounds'}).click();await expect(page.getByRole('button',{name:'Mute ocean sounds'})).toHaveAttribute('aria-pressed','true');await page.getByRole('button',{name:'Mute ocean sounds'}).click();
 await page.getByRole('button',{name:'Enter full-screen aquarium'}).click();await expect(page.locator('.aquarium-stage:is(:fullscreen, .stage-expanded)')).toBeVisible();await page.getByRole('button',{name:'Exit full-screen aquarium'}).click();await expect(page.locator('.aquarium-stage:is(:fullscreen, .stage-expanded)')).toHaveCount(0);
 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);expect(errors).toEqual([]);
});

test('world navigation and guides stay in context at phone width',async({page})=>{
 await page.setViewportSize({width:320,height:740});
 await page.goto('/');
 await expect(page).toHaveTitle('Drawlings');
 const worlds=page.getByRole('navigation',{name:'Worlds'});
 await expect(worlds.getByRole('button')).toHaveText(['Aquarium','Zoo','Christmas']);
 for(const [world,guideCopy,count] of [['Aquarium','submarine',4],['Zoo','safari jeep',8],['Christmas','sleigh',8]]){
  await worlds.getByRole('button',{name:world,exact:true}).click();
  await expect(worlds.getByRole('button',{name:world,exact:true})).toHaveAttribute('aria-current','page');
  const views=page.getByRole('navigation',{name:`${world} views`});
  await expect(views.getByRole('button')).toHaveText(['Explore','Colouring sheets','Collection']);
  await expect(views.getByRole('button',{name:'Explore'})).toHaveAttribute('aria-current','page');
  const share=page.getByRole('button',{name:'Share aquarium',exact:true});
  await expect(share).toHaveCount(world==='Aquarium'?1:0);
  if(world==='Aquarium'){
   await share.click();
   await expect(page.getByRole('dialog',{name:'Share your aquarium'})).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(share).toBeFocused();
  }
  const guide=page.getByRole('button',{name:`${world} guide`});
  await guide.click();
  const dialog=page.getByRole('dialog',{name:`${world} guide`});
  await expect(dialog).toContainText(guideCopy);
  await expect(dialog.getByRole('button',{name:'Close guide'})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(guide).toBeFocused();
  await guide.click();
  await dialog.getByRole('button',{name:'Find a colouring sheet'}).click();
  await expect(views.getByRole('button',{name:'Colouring sheets'})).toHaveAttribute('aria-current','page');
  await expect(page.getByRole('button',{name:'Print sheet'})).toHaveCount(count);
  const add=page.getByRole('button',{name:'Add a drawing',exact:true}).first();
  await add.click();
  const creator=page.getByRole('dialog');
  await expect(creator.getByRole('button',{name:'Upload a drawing'})).toBeVisible();
  await creator.getByRole('button',{name:'Browse colouring sheets'}).click();
  await expect(add).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 }
});

test('photo errors, draggable alignment corners and rotation recover correctly',async({page})=>{
 await page.goto('/');await waitOcean(page);const fixture=await photo(page,'tropical');
 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
 await page.getByLabel('Upload coloured fish template').setInputFiles({name:'not-a-photo.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid image')});await expect(page.getByRole('alert')).toContainText('We couldn’t read that photo');
 await page.getByLabel('Take a photo of your fish').setInputFiles(fixture.filename);
 await page.locator('.modal-backdrop').click({position:{x:6,y:6}});
 await expect(page.getByRole('heading',{name:'Align your photo'})).toBeVisible();
 await expect(page.getByRole('alert')).toHaveCount(0);
 const topLeft=page.getByRole('button',{name:'Top left alignment corner'});const before=await topLeft.getAttribute('style');await topLeft.focus();await page.keyboard.press('ArrowRight');expect(await topLeft.getAttribute('style')).not.toBe(before);
 const b=await page.locator('.scan-image').boundingBox(),corner=await topLeft.boundingBox();await page.mouse.move(corner.x+corner.width/2,corner.y+corner.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width*.98,b.y+b.height*.98,{steps:8});await page.mouse.up();await expect(page.getByRole('button',{name:'Preview my fish'})).toBeDisabled();
 await page.getByRole('button',{name:'Sheet bounds',exact:true}).click();await expect(page.getByRole('button',{name:'Preview my fish'})).toBeEnabled();
 for(let i=0;i<4;i++){const old=await page.locator('.scan-image img').getAttribute('src');await page.getByRole('button',{name:'Rotate',exact:true}).click();await expect.poll(()=>page.locator('.scan-image img').getAttribute('src')).not.toBe(old);}
 await page.getByRole('button',{name:'Preview my fish'}).click();await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
 await page.locator('.modal-backdrop').click({position:{x:6,y:6}});
 await expect(page.getByRole('heading',{name:'Preview your fish'})).toBeVisible();
 await page.getByRole('button',{name:'Adjust alignment'}).click();
 await expect(page.getByAltText(/Your uploaded drawing/)).toBeVisible();
 await page.getByRole('button',{name:'Close fish creator'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('printed PNG codes identify every model; either code works and sideways photos turn upright',async({page})=>{
 await page.goto('/');await waitOcean(page);
 for(const type of Object.keys(TYPES)){
  await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
  await page.getByLabel('Upload coloured fish template').setInputFiles(`public/templates/${type}.png`);
  await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
  await page.getByRole('button',{name:'Close fish creator'}).click();
 }
 const fixture=await photo(page,'dolphin');
 for(const turns of [1,2,3]){
  const modified=await page.evaluate(async({data,turns})=>{
   const im=await new Promise(resolve=>{const im=new Image();im.onload=()=>resolve(im);im.src=data;});
   const c=document.createElement('canvas');c.width=1120;c.height=860;const g=c.getContext('2d');g.drawImage(im,0,0);g.fillStyle='white';g.fillRect(turns%2?888:994,turns%2?0:755,98,105);
   const one=await new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(i);i.src=c.toDataURL();});
   const {rotatePhoto}=await import('/src/identifyTemplate.js');return (await rotatePhoto(one,turns)).src;
  },{data:fixture.data,turns});
  await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
  await page.getByLabel('Upload coloured fish template').setInputFiles({name:'sideways.png',mimeType:'image/png',buffer:Buffer.from(modified.split(',')[1],'base64')});
  await expect(page.getByText('Dolphin recognised')).toBeVisible();
  await expect(page.getByRole('heading',{name:'Align your photo'})).toBeVisible();
  await expect(page.getByRole('button',{name:/alignment corner$/})).toHaveCount(4);
  expect(await page.locator('.scan-image img').evaluate(i=>i.naturalWidth>i.naturalHeight)).toBe(true);
  const ink=await page.locator('.scan-image img').evaluate(im=>{const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const g=c.getContext('2d');g.drawImage(im,0,0);return [...g.getImageData(520,460,1,1).data];});expect(ink[0]).toBeGreaterThan(160);expect(ink[1]).toBeLessThan(100);
  await page.getByRole('button',{name:'Preview my fish'}).click();await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
  await page.getByRole('button',{name:'Close fish creator'}).click();
 }
});

test('missing, conflicting and unsupported QR codes never silently choose a fish',async({page})=>{
 await page.goto('/');await waitOcean(page);
 const fixtures=await page.evaluate(async()=>{
  const {templateSVG}=await import('/tests/fixtures/legacyTemplate.js');
  const {templateCodeSVG}=await import('/src/templateCodes.js');
  const {default:qrcode}=await import('/node_modules/.vite/deps/qrcode-generator.js');
  const base=templateSVG('puffer');
  const image=svg=>new Promise(resolve=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=1120;c.height=860;c.getContext('2d').drawImage(im,0,0);resolve(c.toDataURL());};im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});
  const noCodes=base.replace(/<g class="template-qr"[\s\S]*?<\/g><\/g>/g,'');
  const unknown=qrcode(0,'Q');unknown.addData('LITTLEOCEAN:99:PUFFER','Alphanumeric');unknown.make();
  return {missing:await image(noCodes),conflict:await image(noCodes.replace('</svg>',templateCodeSVG('puffer',888,5)+templateCodeSVG('dolphin',994,755)+'</svg>')),unsupported:await image(noCodes.replace('</svg>',`<g transform="translate(888,5)">${unknown.createSvgTag(2,8)}</g></svg>`))};
 });
 for(const [kind,data] of Object.entries(fixtures)){
  await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
  await page.getByLabel('Upload coloured fish template').setInputFiles({name:`${kind}.png`,mimeType:'image/png',buffer:Buffer.from(data.split(',')[1],'base64')});
  await expect(page.getByRole('button',{name:'Preview my fish'})).toBeDisabled();
  if(kind==='missing'){
   await expect(page.getByText('No readable template markers')).toBeVisible();await page.getByLabel('Matching fish model').selectOption('puffer');await expect(page.getByRole('button',{name:'Preview my fish'})).toBeEnabled();
  }else await expect(page.getByText(kind==='conflict'?'The markers do not describe one complete sheet. Please photograph one sheet at a time.':'This sheet uses an unsupported template code. Please print a current colouring sheet.')).toBeVisible();
  await page.getByRole('button',{name:'Close fish creator'}).click();
 }
});

test('previously saved angelfish remain available after the catalogue merge',async({page})=>{
 await page.goto('/');await waitOcean(page);
 await page.evaluate(async()=>{
  const {saveFish}=await import('/src/storage.js');const c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d');g.fillStyle='#5bcbd5';g.fillRect(0,0,1000,640);g.fillStyle='#d53865';g.font='80px sans-serif';g.fillText('MIA',350,350);
  await saveFish({id:'old-angel',type:'angel',name:'My original fish',artwork:c.toDataURL(),createdAt:1});
 });
 await page.reload();await waitOcean(page,9);
 const saved=await page.evaluate(()=>{const f=window.__littleOcean.fishObjects.find(f=>f.fish.id==='old-angel');return {type:f.fish.type,legacy:f.fish.legacyModel,body:!!f.model.getObjectByName('Paint_Body_angel')};});
 expect(saved).toEqual({type:'tropical',legacy:'angel',body:true});
 await page.getByRole('button',{name:'Collection',exact:true}).click();await page.getByRole('button',{name:'Your creations'}).click();await page.getByRole('button',{name:/My original fish/}).click();await expect(page.getByRole('heading',{name:'Hello, My original fish!'})).toBeVisible();
});

for(const viewport of [{width:1440,height:1000},{width:390,height:844}]){
 test.describe(`tap to gather at ${viewport.width}px`,()=>{
  test.use({viewport,hasTouch:true});
  test('fish follow taps, redirect, and resume cruising without opening details',async({page})=>{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('/');await waitOcean(page);
   const canvas=page.getByLabel('Interactive 3D aquarium with your hand-coloured fish');
   const box=await canvas.boundingBox();
   const distance=()=>page.evaluate(()=>{
    const {fishObjects,attraction}=window.__littleOcean;
    return fishObjects.reduce((sum,f)=>sum+f.group.position.distanceTo(attraction.point),0)/fishObjects.length;
   });
   await canvas.tap({position:{x:box.width*.86,y:box.height*.14}});
   const first=await page.evaluate(()=>window.__littleOcean.attraction.point.toArray());
   const initial=await distance();
   if(viewport.width===1440){
    const motion=await page.evaluate(()=>new Promise(resolve=>{
     const state=window.__littleOcean,samples=[];
     let previousTime=state.time,previous=state.fishObjects.map(f=>f.group.position.clone());
     const sample=()=>{
      const elapsed=state.time-state.attraction.startedAt,dt=state.time-previousTime;
      if(dt>0)samples.push({elapsed,speeds:state.fishObjects.map((f,i)=>f.group.position.distanceTo(previous[i])/dt)});
      previousTime=state.time;previous=state.fishObjects.map(f=>f.group.position.clone());
      if(elapsed<1.3)requestAnimationFrame(sample);else resolve(samples);
     };requestAnimationFrame(sample);
    }));
    const average=(index,from,to)=>{
     const samples=motion.filter(s=>s.elapsed>=from&&s.elapsed<=to);
     expect(samples.length).toBeGreaterThan(0);
     return samples.reduce((sum,s)=>sum+s.speeds[index],0)/samples.length;
    };
    // The first tropical fish reacts while the second is still cruising.
    expect(average(0,.15,.35)).toBeGreaterThan(average(1,.15,.35)*1.5);
    expect(average(1,1,1.25)).toBeGreaterThan(average(1,.15,.35)*1.5);
    // A dolphin reaches for the same tap faster than the jellyfish.
    expect(average(6,1,1.25)).toBeGreaterThan(average(7,1,1.25)*1.5);
   }
   await expect.poll(distance).toBeLessThan(initial*.65);
   await expect(page.getByRole('dialog')).toHaveCount(0);
   await page.getByRole('button',{name:'Pause aquarium'}).click();
   expect(await page.evaluate(()=>window.__littleOcean.attraction.point.toArray())).toEqual(first);
   await canvas.tap({position:{x:box.width*.12,y:box.height*.84}});
   await expect(page.getByRole('button',{name:'Pause aquarium'})).toBeVisible();
   const second=await page.evaluate(()=>window.__littleOcean.attraction.point.toArray());
   expect(second[0]).toBeLessThan(first[0]);expect(second[1]).toBeLessThan(first[1]);
   const redirected=await distance();await expect.poll(distance).toBeLessThan(redirected*.65);
   // Tapping a fish pets it without opening a modal or redirecting the school.
   const beforePet=await page.evaluate(()=>window.__littleOcean.petCount);
   const fishPosition=await page.evaluate(()=>{
    const {fishObjects,camera}=window.__littleOcean;
    const p=fishObjects[0].group.position.clone().project(camera);
    return {x:(p.x+1)/2,y:(1-p.y)/2};
   });
   await canvas.tap({position:{x:box.width*fishPosition.x,y:box.height*fishPosition.y}});
   await expect(page.getByRole('dialog')).toHaveCount(0);
   await expect.poll(()=>page.evaluate(()=>window.__littleOcean.petCount)).toBe(beforePet+1);
   await expect.poll(()=>page.evaluate(()=>window.__littleOcean.time>window.__littleOcean.attraction.until-.4),{timeout:14000}).toBe(true);
   const cruising=await page.evaluate(speeds=>new Promise(resolve=>{
    const state=window.__littleOcean,until=state.attraction.until;
    const center=()=>state.fishObjects.reduce((sum,f)=>sum+f.group.position.x,0)/state.fishObjects.length;
    const initialCenter=center();
    let previousTime=state.time,maxSpeedRatio=0;
    const sample=()=>{
     const dt=state.time-previousTime;
     if(dt>0&&previousTime>=until)state.fishObjects.forEach(f=>{
      // Check propulsion here; contact corrections have their own visible-motion
      // regression test and must not be mistaken for a burst of swimming speed.
      maxSpeedRatio=Math.max(maxSpeedRatio,f.velocity.length()/speeds[f.fish.type]);
     });
     previousTime=state.time;
     if(state.time<until+3)requestAnimationFrame(sample);
     else resolve({maxSpeedRatio,centerTravel:Math.abs(center()-initialCenter)});
    };requestAnimationFrame(sample);
   }),SWIM_SPEED);
   expect(cruising.maxSpeedRatio).toBeLessThan(1.2);
   expect(cruising.centerTravel).toBeLessThan(2.5);
   const before=await page.evaluate(()=>window.__littleOcean.fishObjects[0].group.position.toArray());
   await expect.poll(()=>page.evaluate(before=>{
    const p=window.__littleOcean.fishObjects[0].group.position;
    return Math.hypot(p.x-before[0],p.y-before[1],p.z-before[2]);
   },before)).toBeGreaterThan(.1);
   expect(errors).toEqual([]);
  });
 });
}
