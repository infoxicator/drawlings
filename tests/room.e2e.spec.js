import {test, expect} from '@playwright/test';
import fs from 'node:fs/promises';

const stage = page => page.getByRole('region', {name:'Photo playground'});
const world = (page, name) => page.getByRole('navigation', {name:'Worlds'}).getByRole(name === 'My Room' ? 'link' : 'button', {name, exact:true});

async function openRoom(page, count = 3) {
 await world(page, 'My Room').click();
 await page.waitForFunction(count => window.__drawlingsRoom?.visitors.length === count, count);
}

async function tapPhoto(page, u, v) {
 const box = await stage(page).locator('.room-canvas').boundingBox();
 await page.mouse.click(box.x + u * box.width, box.y + v * box.height);
}

test('saved crayon drawings from all worlds retain the original texture and animated model in My Room', async ({page}, info) => {
 const errors = [];
 page.on('pageerror', error => errors.push(error.message));
 const requested = [];
 page.on('request', request => requested.push(new URL(request.url()).pathname));
 await page.goto('/');
 await page.waitForFunction(() => window.__littleOcean?.ready);
 expect(requested.some(path => path.includes('/room/') || path.startsWith('/rooms/'))).toBe(false);

 await page.evaluate(async () => {
  const {saveFish} = await import('/src/storage.js');
  const {ALL_TYPES, demoCanvas} = await import('/src/fish.js');
  const {crayonZooPhoto} = await import('/tests/fixtures/crayonZoo.js');
  const {christmasCrayonPhoto} = await import('/tests/fixtures/crayonChristmas.js');
  const {TEMPLATE_VERSION} = await import('/src/templateCodes.js');
  const paper = await Promise.all([
   {reference:demoCanvas('dolphin', 1, 'Lea').toDataURL()},
   crayonZooPhoto('lion'), christmasCrayonPhoto('penguin', {flat:true}),
  ]);
  const examples = ['dolphin','lion','penguin'].map((type, i) => ({
   id:'room-art-' + type, type, name:['Crayon Lea','Crayon Lion','Crayon Pudding'][i],
   artwork:paper[i].reference, templateVersion:TEMPLATE_VERSION, modelVersion:ALL_TYPES[type].modelVersion,
   templateLines:false, createdAt:i+1,
  }));
  for (const example of examples) await saveFish(example);
 });

 await openRoom(page);
 await page.screenshot({path:info.outputPath('room-visitor-picker.png')});
 const proof = await page.evaluate(async () => {
  const [
   {loadOceanDrawing}, {loadZooDrawing, disposeZooDrawing}, {loadChristmasDrawing, disposeChristmasDrawing}, {createModelCache},
  ] = await Promise.all([
   import('/src/oceanDrawingModel.js'), import('/src/zooDrawingModel.js'),
   import('/src/christmasDrawingModel.js'), import('/src/sceneResources.js'),
  ]);
  const {visitors, renderer} = window.__drawlingsRoom;
  const retain = createModelCache(), current = () => true, anisotropy = renderer.capabilities.getMaxAnisotropy();
  const result = [];
  for (const visitor of visitors) {
   const {f, habitat, drawing} = visitor;
   const reference = habitat === 'aquarium' ? await loadOceanDrawing(f, retain, anisotropy, current) :
    habitat === 'zoo' ? await loadZooDrawing(f, retain, current) : await loadChristmasDrawing(f, retain, anisotropy, current);
   const img = document.createElement('canvas');
   img.width = drawing.texture.image.width;img.height = drawing.texture.image.height;
   const hash = texture => {
    const ctx = img.getContext('2d', {willReadFrequently:true});
    ctx.clearRect(0, 0, img.width, img.height);ctx.drawImage(texture.image, 0, 0);
    return ctx.getImageData(0, 0, img.width, img.height).data.reduce((hash, value) => Math.imul(hash ^ value, 16777619), 2166136261);
   };
   let mapped = 0;
   drawing.model.traverse(object => {if (object.isMesh && object.material.map === drawing.texture) mapped++;});
   result.push({habitat, same:hash(drawing.texture) === hash(reference.texture), mapped, channel:drawing.texture.channel});
   if (habitat === 'aquarium') {
    reference.texture.dispose();reference.materials.forEach(material => material.dispose());reference.modelAsset.release();
   } else if (habitat === 'zoo') disposeZooDrawing(reference);
   else disposeChristmasDrawing(reference);
  }
  return result;
 });
 expect(proof.map(({habitat,same,channel}) => ({habitat,same,channel}))).toEqual([
  {habitat:'christmas',same:true,channel:1},{habitat:'zoo',same:true,channel:2},{habitat:'aquarium',same:true,channel:0},
 ]);
 expect(proof.every(({mapped}) => mapped > 0)).toBe(true);
 const pose = () => page.evaluate(() => window.__drawlingsRoom.visitors.map(v => ({
  position:v.group.position.toArray(), swim:v.drawing.swimUniforms?.[0].clock.value,
  gait:v.drawing.motion?.cycle, joint:v.drawing.joints?.[0]?.rotation.x,
 })));
 const before = await pose();
 await expect.poll(async () => (await pose()).every((value, i) =>
  value.position.some((coordinate, axis) => Math.abs(coordinate - before[i].position[axis]) > .07) &&
  (value.swim !== before[i].swim || value.gait !== before[i].gait || value.joint !== before[i].joint)
 )).toBe(true);
 await stage(page).screenshot({path:info.outputPath('saved-crayon-visitors.png')});
 await page.getByRole('button',{name:'Christmas',exact:true}).last().click();
 await expect(page.getByRole('button',{name:/Crayon Pudding/})).toBeVisible();
 await expect(page.getByRole('button',{name:/Crayon Lion/})).toHaveCount(0);
 await page.getByRole('button',{name:/Crayon Pudding/}).click();
 await page.waitForFunction(() => window.__drawlingsRoom.visitors.length === 2);
 expect(errors).toEqual([]);
});

test('room depth hides objects behind the table, walkers hop onto it, and snacks and petting work', async ({page}, info) => {
 await page.goto('/');
 await openRoom(page);
 await page.getByRole('button',{name:'Pause my room'}).click();
 const evidence = await page.evaluate(async () => {
  const T = await import('/node_modules/.vite/deps/three.js');
  const {surfaceAt, unproject} = await import('/src/room/geometry.js');
  const {room, camera, renderer, scene} = window.__drawlingsRoom;
  const u = .60, v = .536, surface = surfaceAt(room, u, v);
  const marker = new T.Mesh(new T.SphereGeometry(.03), new T.MeshBasicMaterial({color:'#ff00ff', toneMapped:false}));
  scene.add(marker);
  const canvas = document.createElement('canvas');canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const pixel = distance => {
   marker.position.copy(unproject(room, u, v, distance));
   renderer.render(scene, camera);
   const target = renderer.domElement;
   ctx.drawImage(target, Math.floor(u * target.width), Math.floor(v * target.height), 1, 1, 0, 0, 1, 1);
   return Array.from(ctx.getImageData(0, 0, 1, 1).data);
  };
  const depth = -surface.point.z;
  const front = pixel(depth - .18), behind = pixel(depth + .18);
  marker.removeFromParent();marker.geometry.dispose();marker.material.dispose();renderer.render(scene, camera);
  return {front, behind, top:surface.point.y + room.cameraHeight, ny:surface.normal.y};
 });
 expect(evidence.front.slice(0,3)).toEqual([255,0,255]);
 expect(evidence.behind.slice(0,3)).not.toEqual([255,0,255]);
 expect(evidence.top).toBeCloseTo(.48, 1);
 expect(evidence.ny).toBeGreaterThan(.95);

 await tapPhoto(page, .598, .54);
 await expect(stage(page).getByRole('status')).toHaveText('Let’s explore the coffee table!');
 await page.waitForFunction(() => {
  const state = window.__drawlingsRoom, lion = state.visitors.find(v => v.f.type === 'lion');
  return state.attraction?.kind === 'object' && lion.group.position.y > -.78 && lion.group.position.y < -.62 && !lion.leg;
 });
 await stage(page).screenshot({path:info.outputPath('coffee-table-hop.png')});
 await page.getByRole('button',{name:'Toss a snack'}).click();
 await tapPhoto(page, .61, .54);
 await expect.poll(() => page.evaluate(() => window.__drawlingsRoom.feedCount)).toBe(1);
 await stage(page).screenshot({path:info.outputPath('snack.png')});
 await expect(stage(page).getByRole('status')).toContainText('found a snack!',{timeout:12000});
 await page.getByRole('button',{name:'Pause my room'}).click();
 const creature = await page.evaluate(async () => {
  const T = await import('/node_modules/.vite/deps/three.js');
  const {room, camera, visitors} = window.__drawlingsRoom;
  const {surfaceAt} = await import('/src/room/geometry.js');
  const ray = new T.Raycaster(), pointer = new T.Vector2();
  for (const visitor of visitors) {
   const center = new T.Box3().setFromObject(visitor.group).getCenter(new T.Vector3()).project(camera);
   for (const dy of [0,-.02,.02,-.055,.055]) {
    pointer.set(center.x, center.y + dy);
    const u = (pointer.x+1)/2, v = (1-pointer.y)/2;
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObject(visitor.group,true)[0];
    if (hit && hit.point.z > surfaceAt(room,u,v).point.z) return {u,v};
   }
  }
 });
 expect(creature).toBeTruthy();
 await tapPhoto(page,creature.u,creature.v);
 await expect(stage(page).getByRole('status')).toContainText('Hello,');
 await expect.poll(() => page.evaluate(() => window.__drawlingsRoom.petCount)).toBe(1);
 await page.getByRole('button',{name:'Enter full-screen my room'}).click();
 await expect(page.getByRole('button',{name:'Exit full-screen my room'})).toBeVisible();
 await page.getByRole('button',{name:'Exit full-screen my room'}).click();
 await page.getByRole('button',{name:'Play room sounds'}).click();
 await expect(page.getByRole('button',{name:'Mute room sounds'})).toBeVisible();
 await page.getByRole('button',{name:'Pause my room'}).click();
 await page.waitForFunction(() => window.__drawlingsRoom.paused);
 await stage(page).screenshot({path:info.outputPath('greeting.png')});
 const download = page.waitForEvent('download');
 await page.getByRole('button',{name:'Save my room picture'}).click();
 const picture = await download;
 expect(picture.suggestedFilename()).toBe('drawlings-my-room.png');
 const bytes = await fs.readFile(await picture.path());
 expect(bytes.subarray(1,4).toString()).toBe('PNG');
 expect(bytes.length).toBeGreaterThan(30_000);
 await fs.writeFile(info.outputPath('composite.png'), bytes);
 const pixels = await page.evaluate(async png => {
  const image = new Image();image.src = 'data:image/png;base64,' + png;await image.decode();
  const {renderer, scene, camera, visitors} = window.__drawlingsRoom;
  const canvas = document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  const read = source => {
   context.drawImage(source,0,0);
   return context.getImageData(0,0,canvas.width,canvas.height).data;
  };
  const exported=read(image);
  renderer.render(scene,camera);
  const rendered=read(renderer.domElement);
  for (const visitor of visitors) visitor.group.visible=false;
  renderer.render(scene,camera);
  const withoutVisitors=read(renderer.domElement);
  for (const visitor of visitors) visitor.group.visible=true;
  renderer.render(scene,camera);
  let mismatch=0, painted=0, background=0;
  for(let i=0;i<exported.length;i+=4) {
   if(Math.abs(exported[i]-rendered[i])>2) mismatch++;
   if(Math.abs(rendered[i]-withoutVisitors[i])>8) painted++;
   else if(exported[i+3]===255 && exported[i]>30) background++;
  }
  return {mismatch,painted,background};
 },bytes.toString('base64'));
 expect(pixels.mismatch).toBe(0);
 expect(pixels.painted).toBeGreaterThan(300);
 expect(pixels.background).toBeGreaterThan(30_000);
});

test('preset switching and leaving for each world release the old WebGL context', async ({page}, info) => {
 await page.goto('/');
 await openRoom(page);
 const memory = () => page.evaluate(() => ({...window.__drawlingsRoom.renderer.info.memory}));
 const remember = (key='__drawlingsRoom') => page.evaluate(key => {window.retiredRenderer = window[key].renderer;}, key);
 const lost = async () => {
  await page.waitForFunction(() => window.retiredRenderer.getContext().isContextLost());
  expect(await page.evaluate(() => ({...window.retiredRenderer.info.memory}))).toEqual({textures:0,geometries:0});
 };
 await page.waitForFunction(() => window.__drawlingsRoom.renderer.info.memory.textures > 2);
 const original = await memory();
 await remember();
 await page.getByRole('button',{name:'Kids’ Bedroom'}).click();
 await page.waitForFunction(() => window.__drawlingsRoom?.room.id === 'bedroom' && window.__drawlingsRoom.visitors.length === 3);
 await lost();
 await stage(page).screenshot({path:info.outputPath('bedroom-preset.png')});
 await remember();
 await page.getByRole('button',{name:'Cozy Living Room'}).click();
 await page.waitForFunction(() => window.__drawlingsRoom?.room.id === 'living' && window.__drawlingsRoom.renderer.info.memory.textures > 2);
 await lost();
 expect(await memory()).toEqual(original);
 for (const [name,key] of Array(2).fill([['Aquarium','Ocean'],['Zoo','Zoo'],['Christmas','Christmas']]).flat()) {
  await remember();
  await world(page,name).click();
  await page.waitForFunction(key => !window.__drawlingsRoom && window['__little'+key]?.ready, key);
  await lost();
  await remember('__little'+key);
  await openRoom(page);
  await lost();
 }
});

test('a room photo can be mapped with BYOK, or played with a simple floor, and survives reload', async ({page}, info) => {
 await page.route('**/api/room-map', route => route.fulfill({json:{configured:false}}));
 await page.goto('/');
 await openRoom(page);
 const file = {name:'Family Room.webp', mimeType:'image/webp', buffer:await fs.readFile('public/rooms/living.webp')};
 await expect(page.getByLabel('Take room photo')).toHaveAttribute('capture','environment');
 await page.getByLabel('Choose room photo').setInputFiles(file);
 await expect(page.getByText('Add a Gemini API key for furniture and depth, or start with a simple walking floor.')).toBeVisible();
 await page.getByRole('button',{name:'Play with a simple floor'}).click();
 await expect(page.getByRole('button',{name:'Family Room'})).toHaveAttribute('aria-pressed','true');
 await page.reload();
 await page.waitForFunction(() => window.__drawlingsRoom?.visitors.length === 3);
 await expect(page.getByRole('button',{name:'Family Room'})).toHaveAttribute('aria-pressed','true');

 await tapPhoto(page,.47,.83);
 await expect(stage(page).getByRole('status')).toHaveText('Come explore this spot!');
 expect(await page.evaluate(()=>window.__drawlingsRoom.attraction.kind)).toBe('spot');
 const responseMaps = await page.evaluate(async () => {
  const {PRESETS,loadRoom} = await import('/src/room/roomData.js');
  const original = await loadRoom(PRESETS[0], new AbortController().signal);
  const canvas = document.createElement('canvas');canvas.width=original.width;canvas.height=original.height;
  const ctx = canvas.getContext('2d'), pixels=ctx.createImageData(original.width,original.height);
  for (let i=0;i<original.depth.length;i++) {
   const gray=Math.round((12-original.depth[i])*255/11.5);
   pixels.data.set([gray,gray,gray,255],i*4);
  }
  ctx.putImageData(pixels,0,0);
  const depth=canvas.toDataURL().split(',')[1];
  const asBase64 = async url => {
   const blob = await (await fetch(url)).blob();
   return await new Promise(resolve => {const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob);});
  };
  const normals = await asBase64('/rooms/living/normals.png');
  const cutout = new Image();cutout.src='/rooms/living/5.webp';await cutout.decode();
  ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(cutout,311,242,190,73);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 480"><defs><g id="subject-coffee-table"><image x="0" y="0" width="720" height="480" href="${canvas.toDataURL()}"/></g></defs><use href="#subject-coffee-table"/></svg>`;
  return {depth,normals,svg:btoa(svg)};
 });
 const passes = [];
 let rejectMapping = true;
 await page.route('https://generativelanguage.googleapis.com/**/gemini-nano-banana-3:generateContent', async route => {
  const request = route.request(), body = request.postDataJSON();
  const layered = body.generationConfig.imageConfig.task === 'SVG_LAYERING';
  const pass = layered ? 'svg' : body.contents[0].parts[1].text.includes('normal map') ? 'normals' : 'depth';
  if (rejectMapping) return route.fulfill({status:429,json:{error:'test rate limit'}});
  passes.push({pass,key:request.headers()['x-goog-api-key'],type:body.contents[0].parts[0].inlineData.mimeType});
  await route.fulfill({json:{candidates:[{content:{parts:[{inlineData:{
   mimeType:layered ? 'image/svg+xml' : 'image/png',data:responseMaps[pass],
  }}]}}]}});
 });
 await page.getByLabel('Choose room photo').setInputFiles({...file,name:'Mapped Room.webp'});
 await page.getByRole('button',{name:'Add Gemini key'}).click();
 await page.getByLabel('Gemini API key').fill('test-room-key');
 await page.getByRole('button',{name:'Save key'}).click();
 await page.getByRole('button',{name:'Map my room'}).click();
 await expect(page.getByRole('alert')).toContainText('reached its limit');
 await expect(page.getByRole('button',{name:'Family Room'})).toHaveAttribute('aria-pressed','true');
 rejectMapping = false;
 await page.getByRole('button',{name:'Map my room'}).click();
 await expect(page.getByRole('button',{name:'Mapped Room'})).toHaveAttribute('aria-pressed','true');
 await page.waitForFunction(() => window.__drawlingsRoom?.room.name === 'Mapped Room' && window.__drawlingsRoom.visitors.length === 3);
 expect(passes.map(({pass}) => pass).sort()).toEqual(['depth','normals','svg']);
 expect(passes.every(({key,type}) => key === 'test-room-key' && type === 'image/jpeg')).toBe(true);
 await page.getByText('Room objects',{exact:true}).click();
 await expect(page.getByRole('button',{name:'Coffee table',exact:true})).toBeVisible();
 await stage(page).screenshot({path:info.outputPath('mapped-upload.png')});
 await page.reload();
 await page.waitForFunction(() => window.__drawlingsRoom?.visitors.length === 3);
 await expect(page.getByRole('button',{name:'Mapped Room'})).toHaveAttribute('aria-pressed','true');
 expect(passes).toHaveLength(3);
});

test('demo wings, jelly bell and tentacles animate and the invitation survives reload',async({page},info)=>{
 await page.goto('/?world=room');
 const guests=page.getByRole('complementary',{name:'Room visitors'});
 await guests.getByRole('button',{name:'Clear all'}).click();
 for(const name of ['Jellybean','Flutter','Sky','Luna Christmas']) {
  await guests.getByRole('button',{name:new RegExp(name)}).click();
 }
 const poses=()=>page.evaluate(()=>Object.fromEntries(window.__drawlingsRoom.visitors.map(v=>{
  const {drawing,pose}=v;
  const wing=drawing.wings?.[0] ?? drawing.joints?.find(j=>j.userData.joint==='Wing_Near');
  return [v.f.type,wing ? [wing.rotation.x] : [pose.scale.x,drawing.tentacles[0].rotation.x]];
 })));
 await page.waitForFunction(()=>window.__drawlingsRoom.visitors.length===4);
 const start=await poses();
 expect(Object.keys(start).sort()).toEqual(['butterfly','eagle','jellyfish','snowyowl']);
 await expect.poll(async()=>Object.entries(await poses()).every(([type,values])=>values.every((v,i)=>Math.abs(v-start[type][i])>.001))).toBe(true);
 await stage(page).screenshot({path:info.outputPath('wing-and-jelly-visitors.png')});
 await page.reload();
 await page.waitForFunction(()=>window.__drawlingsRoom?.visitors.length===4);
 expect(Object.keys(await poses()).sort()).toEqual(Object.keys(start).sort());
});

test('a drawing crosses foreground furniture in both presets',async({page},info)=>{
 await page.goto('/?world=room');
 await page.waitForFunction(()=>window.__drawlingsRoom?.visitors.length===3);
 await page.getByRole('button',{name:'Pause my room'}).click();
 for(const [name,id,probes] of [
  ['Cozy Living Room','living',[[.16,.57],[.86,.47],[.60,.536]]],
  ['Kids’ Bedroom','bedroom',[[.35,.54],[.92,.606]]],
 ]) {
  await page.getByRole('button',{name,exact:true}).click();
  await page.waitForFunction(id=>window.__drawlingsRoom?.room.id===id && window.__drawlingsRoom.visitors.length===3 && window.__drawlingsRoom.paused,id);
  for(const [index,[u,v]] of probes.entries()) {
   const evidence=await page.evaluate(async({u,v,capture})=>{
    const {room,scene,camera,renderer,visitors}=window.__drawlingsRoom;
    const {surfaceAt,unproject}=await import('/src/room/geometry.js');
    const T=await import('/node_modules/.vite/deps/three.js');
    const fish=visitors.find(v=>v.f.type==='dolphin').group;
    for(const visitor of visitors){visitor.group.visible=false;visitor.shadow.visible=false;}
    const canvas=document.createElement('canvas');canvas.width=canvas.height=9;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const patch=()=>{
     renderer.render(scene,camera);
     const src=renderer.domElement;
     ctx.drawImage(src,Math.round(src.width*u)-4,Math.round(src.height*v)-4,9,9,0,0,9,9);
     return ctx.getImageData(0,0,9,9).data;
    };
    const empty=patch(), depth=-surfaceAt(room,u,v).point.z;
    fish.visible=true;fish.rotation.set(0,0,0);fish.position.set(0,0,0);
    const center=new T.Box3().setFromObject(fish).getCenter(new T.Vector3());
    const at=offset=>{
     fish.position.copy(unproject(room,u,v,depth+offset)).sub(center);
     return patch();
    };
    const changed=pixels=>pixels.filter((value,i)=>i%4!==3 && Math.abs(empty[i]-value)>8).length;
    const front=changed(at(-.55));
    const behind=changed(at(.65));
    const behindPNG=capture ? renderer.domElement.toDataURL('image/png').split(',')[1] : null;
    return {front,behind,behindPNG,emerged:changed(at(-.55))};
   },{u,v,capture:index===0});
   expect(evidence.front).toBeGreaterThan(80);
   expect(evidence.behind).toBe(0);
   expect(evidence.emerged).toBe(evidence.front);
   if(index===0){
    await fs.writeFile(info.outputPath(id+'-behind.png'),Buffer.from(evidence.behindPNG,'base64'));
    await stage(page).screenshot({path:info.outputPath(id+'-foreground.png')});
   }
  }
 }
});

// Optional replay of the reference project's recorded NB3 outputs; only the four
// public preset assets are needed. No reference credentials or live calls.
test('recorded Gemini room maps produce aligned, tappable furniture on a phone',async({page},info)=>{
 const dir=process.env.NB3_PRESET_DIR;
 test.skip(!dir,'Set NB3_PRESET_DIR to the recorded infinite-myst public presets.');
 await page.setViewportSize({width:390,height:844});
 await page.route('**/api/room-map',async route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{configured:true}});
  const {pass}=route.request().postDataJSON(), svg=pass==='objects';
  const file=svg?'svg.svg':pass+'.jpg';
  const data=await fs.readFile(dir+'/glasshouse-'+file);
  await route.fulfill({json:{map:'data:image/'+(svg?'svg+xml':'jpeg')+';base64,'+data.toString('base64')}});
 });
 await page.goto('/');
 const link=world(page,'My Room');
 await expect(link).toBeInViewport();
 await page.screenshot({path:info.outputPath('phone-discovery.png')});
 await link.click();
 await page.getByLabel('Take room photo').setInputFiles({name:'Glasshouse.jpg',mimeType:'image/jpeg',buffer:await fs.readFile(dir+'/glasshouse-image.jpg')});
 await page.getByRole('button',{name:'Map my room'}).click();
 await page.waitForFunction(()=>window.__drawlingsRoom?.room.name==='Glasshouse' && window.__drawlingsRoom.visitors.length===3);
 const proof=await page.evaluate(async()=>{
  const {room}=window.__drawlingsRoom;
  const {surfaceAt}=await import('/src/room/geometry.js');
  const {loadHitMasks,hitObject}=await import('/src/room/roomData.js');
  const masks=await loadHitMasks(room.objects);
  const planter=masks.find(o=>o.label==='Right planter');
  let tap;
  if(planter){
   const [x,y,w,h]=planter.rect;
   for(let j=.3;j<.9 && !tap;j+=.1)for(let i=.3;i<.9 && !tap;i+=.1){
    const u=x+i*w,v=y+j*h;
    if(hitObject(masks,u,v)===planter)tap=[u,v];
   }
  }
  return {labels:masks.map(o=>o.label),floor:surfaceAt(room,.5,.9),wall:surfaceAt(room,.5,.25),tap,
   overflow:document.documentElement.scrollWidth-innerWidth};
 });
 expect(proof.labels).toEqual(['Left fern','Right fern','Left planter','Right planter']);
 expect(proof.floor.normal.y).toBeGreaterThan(.97);
 expect(-proof.floor.point.z).toBeCloseTo(2.21,0);
 expect(-proof.wall.point.z).toBeGreaterThan(10);
 expect(proof.overflow).toBeLessThanOrEqual(1);
 expect(proof.tap[0]).toBeGreaterThan(.5);
 await tapPhoto(page,...proof.tap);
 await expect(stage(page).getByRole('status')).toContainText('right planter');
 await page.screenshot({path:info.outputPath('phone-recorded-gemini.png')});
 await page.reload();
 await page.waitForFunction(()=>window.__drawlingsRoom?.room.name==='Glasshouse' && window.__drawlingsRoom.visitors.length===3);
});

test('reindeer and polar bear keep their native walking stance at room scale',async({page},info)=>{
 await page.goto('/?world=room');
 const guests=page.getByRole('complementary',{name:'Room visitors'});
 await guests.getByRole('button',{name:'Clear all'}).click();
 for(const name of ['Juniper','Marshmallow'])await guests.getByRole('button',{name:new RegExp(name)}).click();
 await page.waitForFunction(()=>window.__drawlingsRoom?.visitors.length===2);
 const rigs=await page.evaluate(async()=>{
  const [{createModelCache},{loadChristmasDrawing,disposeChristmasDrawing},{initChristmasMotion}]=await Promise.all([
   import('/src/sceneResources.js'),import('/src/christmasDrawingModel.js'),import('/src/christmasMotion.js'),
  ]);
  const retain=createModelCache();
  const result=[];
  for(const visitor of window.__drawlingsRoom.visitors){
   const standalone=await loadChristmasDrawing(visitor.f,retain,1,()=>true);
   standalone.home=visitor.group.position.clone().set(0,0,0);standalone.phase=visitor.phase;
   initChristmasMotion(standalone,true);
   const shape=rig=>[rig.restDrop,rig.wheelbase,...rig.feet.flatMap(f=>[f.x,f.z])];
   result.push({actual:shape(visitor.drawing.rig),expected:shape(standalone.rig)});
   disposeChristmasDrawing(standalone);
  }
  return result;
 });
 for(const rig of rigs) expect(rig.actual).toEqual(rig.expected);
 await stage(page).screenshot({path:info.outputPath('christmas-walkers.png')});
});

test('portrait crop preserves transformed overlapping object masks and rejects misframed maps',async({page})=>{
 await page.goto('/?world=room');
 await page.route('**/api/room-map',route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{configured:true}});
  const {pass,image}=route.request().postDataJSON();
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs>'+
   '<g id="subject-front"><path fill="red" d="M0 0h60v60H0Z"/></g>'+
   '<g id="subject-back"><rect width="110" height="110" fill="blue"/></g></defs>'+
   '<g transform="translate(35,80)"><use href="#subject-back"/><g transform="scale(.8)"><use href="#subject-front" x="40" y="40" filter="url(#soft-shadow)"/></g></g></svg>';
  return route.fulfill({json:{map:pass==='objects'?'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'):image}});
 });
 const result=await page.evaluate(async()=>{
  const {preparePhoto,analyzePhoto,localPhoto,loadRoom,loadHitMasks,hitObject}=await import('/src/room/roomData.js');
  const canvas=document.createElement('canvas');canvas.width=185;canvas.height=300;
  const blob=await new Promise(resolve=>canvas.toBlob(resolve));
  const photo=await preparePhoto(new File([blob],'portrait.png'));
  const signal=new AbortController().signal;
  const analysis=await analyzePhoto(photo,'',()=>{},signal);
  const masks=await loadHitMasks(analysis.objects);
  const [x,y,w,h]=photo.crop;
  const label=(px,py)=>hitObject(masks,(px/200-x)/w,(py/300-y)/h)?.label;
  const entry=localPhoto(photo,analysis);
  await loadRoom(entry,signal);
  canvas.width=320;canvas.height=180;
  let message;
  try{await loadRoom({...entry,depth:canvas.toDataURL()},signal);}catch(error){message=error.message;}
  return {aspect:photo.framed.aspectRatio,padded:x>0,
   labels:[label(48,99),label(85,135),label(185,255)??null],message};
 });
 expect(result).toMatchObject({aspect:'2:3',padded:true,labels:['Back','Front',null]});
 expect(result.message).toContain('didn’t match');
});

test('an unreadable saved drawing leaves the other invited friends playable',async({page})=>{
 await page.goto('/');
 await page.evaluate(async()=>{
  const {saveFish}=await import('/src/storage.js');
  await saveFish({id:'damaged',name:'Smudge',type:'dolphin',artwork:'data:image/png;base64,YQ=='});
  localStorage.setItem('drawlings-room-visitors',JSON.stringify(['damaged','sample-8']));
 });
 await openRoom(page,1);
 await expect(page.getByRole('button',{name:/Smudge Aquarium/})).toHaveAttribute('aria-pressed','false');
 await expect(page.getByRole('button',{name:'Toss a snack'})).toBeEnabled();
 expect(await page.evaluate(()=>window.__drawlingsRoom.visitors[0].f.id)).toBe('sample-8');
});

test('clicking Map my room without an env key prompts once, saves in localStorage, and never asks again', async ({page}) => {
 await page.route('**/api/room-map', route => route.fulfill({json:{configured:false}}));
 await page.goto('/?world=room');
 await page.waitForFunction(() => window.__drawlingsRoom?.visitors.length === 3);
 const file = {name:'Living Prompt.webp', mimeType:'image/webp', buffer:await fs.readFile('public/rooms/living.webp')};
 const maps = await page.evaluate(async () => {
  const {PRESETS, loadRoom} = await import('/src/room/roomData.js');
  const original = await loadRoom(PRESETS[0], new AbortController().signal);
  const canvas = document.createElement('canvas');canvas.width = original.width;canvas.height = original.height;
  const ctx = canvas.getContext('2d'), pixels = ctx.createImageData(original.width, original.height);
  for (let i = 0; i < original.depth.length; i++) {
   const gray = Math.round((12 - original.depth[i]) * 255 / 11.5);
   pixels.data.set([gray, gray, gray, 255], i * 4);
  }
  ctx.putImageData(pixels, 0, 0);
  const depth = canvas.toDataURL().split(',')[1];
  const blob = await (await fetch('/rooms/living/normals.png')).blob();
  const normals = await new Promise(resolve => {const r = new FileReader();r.onload = () => resolve(r.result.split(',')[1]);r.readAsDataURL(blob);});
  const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 480"></svg>');
  return {depth, normals, svg};
 });
 const keysUsed = [];
 await page.route('https://generativelanguage.googleapis.com/**/gemini-nano-banana-3:generateContent', async route => {
  const request = route.request(), body = request.postDataJSON();
  const layered = body.generationConfig.imageConfig.task === 'SVG_LAYERING';
  const pass = layered ? 'svg' : body.contents[0].parts[1].text.includes('normal map') ? 'normals' : 'depth';
  keysUsed.push(request.headers()['x-goog-api-key']);
  await route.fulfill({json:{candidates:[{content:{parts:[{inlineData:{
   mimeType:layered ? 'image/svg+xml' : 'image/png', data:maps[pass],
  }}]}}]}});
 });

 // No saved key yet: clicking Map my room opens the key prompt directly.
 await expect(page.getByRole('button', {name:'Gemini key', exact:true})).toBeVisible();
 await page.getByLabel('Choose room photo').setInputFiles(file);
 await page.getByRole('button', {name:'Map my room'}).click();
 const keyField = page.getByLabel('Gemini API key');
 await expect(keyField).toBeFocused();
 await keyField.fill('saved-device-key');
 await page.getByRole('button', {name:'Save key & map room'}).click();
 await page.waitForFunction(() => window.__drawlingsRoom?.room.name === 'Living Prompt');
 expect(await page.evaluate(() => localStorage.getItem('drawlings-room-gemini-key'))).toBe('saved-device-key');
 expect(keysUsed).toEqual(['saved-device-key', 'saved-device-key', 'saved-device-key']);
 await expect(page.getByRole('button', {name:'Gemini key saved', exact:true})).toBeVisible();

 // Reload and upload another photo: maps directly without prompting again.
 await page.reload();
 await page.waitForFunction(() => window.__drawlingsRoom?.room.name === 'Living Prompt');
 await page.getByLabel('Choose room photo').setInputFiles({...file, name:'Second Room.webp'});
 await page.getByRole('button', {name:'Map my room'}).click();
 await expect(page.getByLabel('Gemini API key')).toHaveCount(0);
 await page.waitForFunction(() => window.__drawlingsRoom?.room.name === 'Second Room');
 expect(keysUsed).toHaveLength(6);

 // Remove key clears localStorage.
 await page.getByRole('button', {name:'Gemini key saved', exact:true}).click();
 await page.getByRole('button', {name:'Remove key'}).click();
 expect(await page.evaluate(() => localStorage.getItem('drawlings-room-gemini-key'))).toBeNull();
 await expect(page.getByRole('button', {name:'Gemini key', exact:true})).toBeVisible();
});

test('visitors bump and stay separated from each other and stop at solid room boundaries', async ({page}) => {
 await page.goto('/?world=room');
 await page.waitForFunction(() => window.__drawlingsRoom?.visitors.length === 3);
 // Drive two walkers directly toward each other and a flyer directly into the back wall/sofa, then verify physical stopping & separation.
 const check = await page.evaluate(async () => {
  const {visitorsOverlap, visitorBody, isPointBlockedByRoom} = await import('/src/room/boundaries.js');
  const {visitors, room, nav} = window.__drawlingsRoom;
  const walkers = visitors.filter(v => !v.air);
  const flyer = visitors.find(v => v.air);
  const [a, b] = walkers;
  // Place walkers facing each other on open floor and command them to swap spots.
  const floorA = nav.floor.find(n => n.x < -.35 && n.x > -.85 && n.z < -2.6 && n.z > -3.6);
  const floorB = nav.floor.find(n => n.x > .25 && n.x < .75 && Math.abs(n.z - floorA.z) < .25);
  a.group.position.set(floorA.x, floorA.y, floorA.z);a.node = floorA;a.leg = null;
  b.group.position.set(floorB.x, floorB.y, floorB.z);b.node = floorB;b.leg = null;
  const {routeBetween} = await import('/src/room/navigation.js');
  a.route = routeBetween(floorA, floorB);
  b.route = routeBetween(floorB, floorA);
  // Point flyer directly through the back wall.
  flyer.group.position.set(0, -.25, -2.2);
  flyer.target = flyer.group.position.clone().set(0, -.25, -(room.backDepth + 2));
  await new Promise(resolve => setTimeout(resolve, 1800));
  const overlap = visitorsOverlap(a.group.position, visitorBody(a), b.group.position, visitorBody(b), .01);
  const flyerDepth = -flyer.group.position.z;
  const flyerBlocked = isPointBlockedByRoom(room, flyer.group.position, visitorBody(flyer));
  return {
   overlap:!!overlap,
   walkersSeparated:Math.hypot(a.group.position.x - b.group.position.x, a.group.position.z - b.group.position.z),
   minWalkers:a.bodyRadius + b.bodyRadius,
   flyerDepth,
   backDepth:room.backDepth,
   flyerBlocked,
   bumpCount:window.__drawlingsRoom.bumpCount,
  };
 });
 expect(check.overlap).toBe(false);
 expect(check.walkersSeparated).toBeGreaterThanOrEqual(check.minWalkers);
 expect(check.flyerDepth).toBeLessThan(check.backDepth);
 expect(check.flyerBlocked).toBe(false);
 expect(check.bumpCount).toBeGreaterThan(0);
});
