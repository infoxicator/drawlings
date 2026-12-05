import {test,expect} from '@playwright/test';

test.use({hasTouch:true,isMobile:async({browserName},use)=>use(browserName!=="firefox")});

async function openZoo(page){
 await page.getByRole('button',{name:'Zoo',exact:true}).tap();
 await page.waitForFunction(()=>window.__littleZoo?.ready&&window.__littleZoo.habitatLoaded);
}

async function driveSafari(page){
 await page.getByRole('button',{name:'Safari drive',exact:true}).tap();
 await expect(page.getByRole('button',{name:'Leave safari'})).toBeVisible();
}

test('drive the Safari car, follow animal beacons, deliver lunch and keep a ranger station upgrade',async({page})=>{
 test.setTimeout(150000);
 await page.setViewportSize({width:844,height:390});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 await page.addInitScript(()=>{
  let seed=9817;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 });
 await page.reload();
 await openZoo(page);
 const resident=await page.evaluateHandle(()=>window.__littleZoo.animals[0]);
 await driveSafari(page);
 await expect(page.locator('.mission-type')).toContainText('Safari patrol');
 const placement=await page.evaluate(()=>{
  const positions=window.__littleZoo.animals.filter(a=>!a.fly).map(a=>a.group.position);
  const {min,max}=positions.reduce(({min,max},{x,z})=>({
   min:[Math.min(x,min[0]),Math.min(z,min[1])],max:[Math.max(x,max[0]),Math.max(z,max[1])]
  }),{min:[Infinity,Infinity],max:[-Infinity,-Infinity]});
  return {width:max[0]-min[0],depth:max[1]-min[1]};
 });
 expect(placement.width).toBeGreaterThan(70);
 expect(placement.depth).toBeGreaterThan(40);
 const start=await page.evaluate(()=>{
  const {vehicle}=window.__littleZoo.patrol,wheel=vehicle.getObjectByName('Wheel_FL');
  return {position:vehicle.position.toArray(),roll:wheel.rotation.x};
 });
 const steering=page.getByRole('button',{name:/Steering\./});
 const pad=await steering.boundingBox();
 await page.mouse.move(pad.x+pad.width*.55,pad.y+pad.height*.35);
 await page.mouse.down();
 await expect.poll(()=>page.evaluate(start=>{
  const {vehicle}=window.__littleZoo.patrol,{position}=vehicle;
  const movingWheel=Math.abs(vehicle.getObjectByName('Wheel_FL').rotation.x-start.roll)>.1;
  return movingWheel?Math.hypot(position.x-start.position[0],position.z-start.position[2]):0;
 },start)).toBeGreaterThan(.23);
 await page.mouse.up();
 const position=await page.evaluate(()=>window.__littleZoo.patrol.vehicle.position.toArray());
 await page.locator('canvas[aria-label="Interactive 3D zoo"]').focus();
 await page.keyboard.down('w');
 await expect.poll(()=>page.evaluate(start=>{
  const {x,z}=window.__littleZoo.patrol.vehicle.position;
  return Math.hypot(x-start[0],z-start[2]);
 },position),{timeout:2300,intervals:[80]}).toBeGreaterThan(10);
 await page.keyboard.up('w');

 await page.getByRole('button',{name:'Enter fullscreen safari'}).tap();
 await expect(page.getByRole('button',{name:'Exit fullscreen safari'})).toBeVisible();
 await page.getByRole('button',{name:'Exit fullscreen safari'}).tap();
 await expect(steering).toBeVisible();

 const snack=page.getByRole('button',{name:'Snack',exact:true});
 const guests=new Set(),stops=new Set();
 for(let meal=1;meal<=6;meal++){
  const mission=await page.locator('.mission strong').innerText();
  expect(mission).toMatch(/^Feed /);
  guests.add(mission);
  stops.add(await page.locator('.safari-stop').innerText());
  if(!await page.locator('.snack.in-range').count())await page.getByRole('button',{name:mission.replace('Feed ','Follow '),exact:true}).tap();
  await expect(snack).toHaveClass(/in-range/,{timeout:35000});
  await snack.tap();
  await expect(page.getByLabel(meal+' of 6 animals fed')).toBeVisible();
 }
 expect(guests.size).toBe(6);
 expect(stops.size).toBeGreaterThanOrEqual(5);
 expect(await page.evaluate(async()=>{
  const {getSafariViewingAreas}=await import('/src/safariRoad.js');
  const viewingAreas=getSafariViewingAreas();
  return window.__littleZoo.animals.every(({f,group})=>{
   const area=viewingAreas.find(area=>area.types.includes(f.type));
   return Math.abs(group.position.x-area.x)<=area.width+.1&&Math.abs(group.position.z-area.z)<=area.depth+.1;
  });
 })).toBe(true);
 const park=page.getByRole('button',{name:'Park',exact:true});
 const lunch=page.getByRole('heading',{name:'Lunch delivered!'});
 // A car already at the ranger station parks as soon as the last delivery scores.
 await expect(park.or(lunch)).toBeVisible();
 if(await park.isVisible()){
  try{await park.tap({timeout:4000});}
  catch(error){if(!await lunch.isVisible())throw error;}
 }
 await expect(lunch).toBeVisible({timeout:35000});
 await page.getByRole('button',{name:/Adopt a trail dog/}).tap();
 await expect(page.getByRole('button',{name:/Adopt a trail dog/})).toBeDisabled();
 expect(await page.evaluate(()=>Boolean(window.__littleZoo.scene.getObjectByName('Trail dog')))).toBe(true);

 await page.getByRole('button',{name:'Leave safari'}).tap();
 await expect(page.getByRole('button',{name:'Feed animals'})).toBeVisible();
 expect(await page.evaluate(animal=>window.__littleZoo.animals.includes(animal),resident)).toBe(true);
 await expect.poll(()=>page.evaluate(animal=>Math.hypot(animal.group.position.x-animal.motion.x,animal.group.position.z-animal.motion.z),resident)).toBeLessThan(.05);
 await page.reload();
 await openZoo(page);
 await driveSafari(page);
 await expect(page.locator('.mission-type')).toContainText('02');
 expect(await page.evaluate(()=>({
  buddy:JSON.parse(localStorage.getItem('little-zoo-safari-log-v1')).buddy,
  reef:localStorage.getItem('little-ocean-pelagic-log-v1')
 }))).toEqual({buddy:true,reef:null});
 expect(errors).toEqual([]);
});

test('a Safari in an empty zoo has ground-bound driving, trail pickups and meadow birds to feed',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.evaluate(async()=>{
  const {ALL_TYPES}=await import('/src/fish.js');
  localStorage.setItem('little-zoo-hidden',JSON.stringify(Object.keys(ALL_TYPES).map(type=>'zoo-sample-'+type)));
 });
 await openZoo(page);
 const gpuCounts=()=>page.evaluate(async()=>{
  for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
  return {...window.__littleZoo.renderer.info.memory};
 });
 const habitat=()=>page.evaluate(()=>{
  const {scene}=window.__littleZoo,foliage=[];
  scene.traverse(o=>{
   if(/^(Grasses_and_sedges|Oak_foliage|Pine_boughs|Flower_stems)$/.test(o.name))foliage.push(o.visible);
  });
  const water=scene.getObjectByName('Water');
  return {foliage,pondMaterial:water.material.uuid,scale:water.getWorldScale(water.scale.clone()).toArray()};
 });
 const baseline=await gpuCounts(),originalHabitat=await habitat();
 await driveSafari(page);
 await expect(page.locator('.mission strong')).toHaveText('Feed Meadow birds');
 expect((await gpuCounts()).geometries).toBeGreaterThan(baseline.geometries);
 const inspection=await page.evaluate(()=>{
  const {scene,renderer}=window.__littleZoo;
  const car=scene.getObjectByName('Safari car'),road=scene.getObjectByName('Safari dirt road');
  const archBatch=scene.getObjectByName('Safari arch instances');
  return {car:!!car,road:!!road.material.map&&!!road.material.normalMap,
   batchedArches:archBatch.isInstancedMesh&&archBatch.instanceMatrix.count===15,
   lookout:!!scene.getObjectByName('Pond lookout'),signs:!!scene.getObjectByName('Safari viewing signs'),birds:scene.getObjectByName('Meadow birds').visible,
   tokens:scene.getObjectsByProperty('name','Trail token').length,
   arches:scene.getObjectsByProperty('name','Trail arch').length,
   viewport:renderer.domElement.width*renderer.domElement.height};
 });
 expect(inspection).toMatchObject({car:true,road:true,batchedArches:true,lookout:true,signs:true,birds:true,tokens:48,arches:10});
 const playingHabitat=await habitat();
 expect(playingHabitat.pondMaterial).not.toBe(originalHabitat.pondMaterial);
 expect(playingHabitat.scale[2]).toBeGreaterThan(originalHabitat.scale[2]*2);
 const foliageCount=state=>state.foliage.filter(Boolean).length;
 expect(foliageCount(playingHabitat)).toBeLessThan(foliageCount(originalHabitat));
 expect(inspection.viewport).toBeLessThanOrEqual(1500000);
 const beacon=page.getByRole('button',{name:'Track Meadow birds'});
 await expect(beacon).toBeVisible();
 const marker=await beacon.boundingBox();
 expect(marker.x).toBeGreaterThanOrEqual(0);
 expect(marker.x+marker.width).toBeLessThanOrEqual(390);

 const wallet=page.locator('.wallet b');
 await page.evaluate(()=>{
  const {scene,patrol}=window.__littleZoo;
  const token=scene.getObjectByName('Trail token');
  patrol.vehicle.position.copy(token.position);
 });
 await expect(wallet).toHaveText('1');
 await expect(page.locator('.coin-points strong').first()).toHaveText('+1');
 await page.evaluate(()=>{
  const {scene,patrol,renderer}=window.__littleZoo;
  const gate=scene.getObjectByName('Trail arch');
  const heading=patrol.vehicle.position.clone().set(0,0,-1).applyQuaternion(patrol.vehicle.quaternion);
  patrol.vehicle.position.set(-7,0,.25);
  gate.position.copy(patrol.vehicle.position).addScaledVector(heading,.38);
  gate.quaternion.setFromUnitVectors(heading.clone().set(0,0,1),heading);
  renderer.domElement.focus();
 });
 await page.keyboard.down('w');
 await expect(page.locator('.gate-points strong').first()).toHaveText('+1');
 await page.keyboard.up('w');

 await page.evaluate(async()=>{
  const {COURSE_SCALE_X,COURSE_SCALE_Z}=await import('/src/safariCourse.js');
  const {patrol}=window.__littleZoo;
  patrol.vehicle.position.set(4.8*COURSE_SCALE_X,4,.8*COURSE_SCALE_Z);
 });
 await expect.poll(()=>page.evaluate(async()=>{
  const {COURSE_SCALE_X,COURSE_SCALE_Z,courseHeight}=await import('/src/safariCourse.js');
  const {x,y,z}=window.__littleZoo.patrol.vehicle.position;
  return Math.abs(y-courseHeight(x,z))<.0001&&Math.hypot((x/COURSE_SCALE_X-5)/3.7,(z/COURSE_SCALE_Z-.8)/2.6)>=.999;
 })).toBe(true);

 await page.evaluate(()=>{
  const {scene,patrol}=window.__littleZoo;
  patrol.vehicle.position.copy(scene.getObjectByName('Meadow birds').position);
  patrol.vehicle.position.z+=1.5;
 });
 const snack=page.getByRole('button',{name:'Snack',exact:true});
 await expect(snack).toHaveClass(/in-range/);
 await snack.evaluate(button=>{
  // Exercise touch delivery when the browser omits the corresponding pointer press.
  button.addEventListener('pointerdown',event=>{
   if(event.pointerType==='touch')event.stopPropagation();
  },{once:true});
 });
 await snack.tap();
 await expect.poll(()=>page.evaluate(()=>window.__littleZoo.scene.getObjectByName('Patrol food').count)).toBeGreaterThanOrEqual(3);
 await expect(page.getByLabel('1 of 6 animals fed')).toBeVisible();
 await page.getByRole('button',{name:'Boost',exact:true}).tap();
 await expect(page.locator('.boost')).toBeDisabled();
 await page.getByRole('button',{name:'Leave safari'}).tap();
 await expect(page.getByRole('button',{name:'Safari drive'})).toBeVisible();
 expect(await page.evaluate(()=>window.__littleZoo.scene.getObjectByName('Safari car')===undefined)).toBe(true);
 expect(await habitat()).toEqual(originalHabitat);
 await page.getByRole('button',{name:'Feed animals'}).tap();
 await expect.poll(()=>page.evaluate(()=>window.__littleZoo.feedCount)).toBe(1);
 const surfaced=await gpuCounts();
 await driveSafari(page);
 await page.getByRole('button',{name:'Leave safari'}).tap();
 expect(await gpuCounts()).toEqual(surfaced);
});

test('a small joystick pull backs up the Safari car and it can reverse away from scenery',async({page})=>{
 await page.setViewportSize({width:1024,height:768});
 await page.goto('/');
 await openZoo(page);
 await driveSafari(page);
 const start=await page.evaluate(()=>{
  const {vehicle,camera}=window.__littleZoo.patrol;
  const heading=vehicle.position.clone().set(0,0,-1).applyQuaternion(vehicle.quaternion);
  return {position:vehicle.position.toArray(),heading:heading.toArray(),height:camera.position.y-vehicle.position.y};
 });
 const stick=await page.getByRole('button',{name:/Steering\./}).boundingBox();
 await page.mouse.move(stick.x+stick.width*.5,stick.y+stick.height*.75);
 await page.mouse.down();
 const reverse=await page.evaluate(({position,heading,height})=>{
  const patrol=window.__littleZoo.patrol,{vehicle,camera}=patrol;
  for(let i=0;i<16;i++)patrol.update(.05);
  const travel=vehicle.position.clone().sub(vehicle.position.clone().fromArray(position));
  return {
   backwards:-travel.dot(vehicle.position.clone().fromArray(heading)),
   cameraLift:camera.position.y-vehicle.position.y-height
  };
 },start);
 await page.mouse.up();
 expect(reverse.backwards).toBeGreaterThan(1.3);
 expect(reverse.backwards).toBeLessThan(4);
 expect(reverse.cameraLift).toBeGreaterThan(.35);

 const contact=await page.evaluate(()=>{
  const {patrol,scene}=window.__littleZoo,{vehicle}=patrol;
  const matrix=vehicle.matrix.clone(),direction=vehicle.position.clone().set(0,0,-1).applyQuaternion(vehicle.quaternion);
  const positions=(mesh,stride)=>Array.from({length:mesh.count/stride},(_,i)=>{
   mesh.getMatrixAt(i*stride,matrix);
   return vehicle.position.clone().setFromMatrixPosition(matrix).setY(0);
  });
  const trunks=positions(scene.getObjectByName('Safari tree trunks'),4);
  const obstacles=[...trunks,...positions(scene.getObjectByName('Safari stones'),1)];
  const tree=trunks.find(point=>point.x>-52&&point.x<-12&&point.z>-30&&point.z<15&&
   obstacles.every(other=>other===point||other.distanceTo(point)>8));
  const distance=()=>tree.clone().sub(vehicle.position).dot(direction);
  const drive=(key,steps)=>{
   patrol.key(key,true);
   for(let i=0;i<steps;i++)patrol.update(.05);
   patrol.key(key,false);
  };
  for(let i=0;i<12;i++)patrol.update(.05);
  vehicle.position.copy(tree).addScaledVector(direction,-5);
  drive('w',30);
  const atTrunk=distance();
  drive('s',14);
  return {atTrunk,backedAway:distance()-atTrunk};
 });
 expect(contact.atTrunk).toBeGreaterThan(2);
 expect(contact.atTrunk).toBeLessThan(2.7);
 expect(contact.backedAway).toBeGreaterThan(1.8);
});
