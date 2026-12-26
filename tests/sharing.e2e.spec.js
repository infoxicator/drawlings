import {test,expect} from '@playwright/test';

test('opt-in Supabase sharing preserves local fish and sends offline additions and deletions to a separate viewer',async({page,browser})=>{
 test.skip(process.env.OCEAN_LIVE_TESTS!=='1','Set OCEAN_LIVE_TESTS=1 with a configured Supabase project to run the live sharing test.');
 test.setTimeout(180000);
 // Keep the local app reachable during the simulated backend outage, including
 // when the API runs on a different loopback port alongside the Vite server.
 const backend=process.env.VITE_SUPABASE_URL?new URL(process.env.VITE_SUPABASE_URL).origin+'/**':'https://*.supabase.co/**';
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const context=await browser.newContext(),viewer=await context.newPage();
 const seed=async(target,name,id)=>target.evaluate(async({name,id})=>{
  const {saveFish}=await import('/src/storage.js');
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=640;
  canvas.getContext('2d').fillRect(0,0,1000,640);
  await saveFish({id,name,type:'puffer',artwork:canvas.toDataURL(),templateVersion:4,createdAt:Date.now()});
 },{name,id});
 const showSharing=async target=>{
  await target.getByRole('button',{name:'Aquarium',exact:true}).click();
  await target.locator('.share-aquarium-button').click();
 };
 try{
  await page.goto('/');
  await seed(page,'Cloud Fin','cloud-test-fin');await page.reload();
  await showSharing(page);
  await page.getByRole('button',{name:'Share my drawings'}).click();
  await expect(page.locator('.share-state')).toContainText('Drawings shared',{timeout:60000});
  const link=await page.getByRole('textbox',{name:'Viewing link',exact:true}).inputValue();
  await viewer.goto('/');await seed(viewer,'Local TV Fin','tv-local-fin');
  await viewer.goto(link);
  await expect.poll(()=>viewer.evaluate(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.id==='cloud-test-fin')),{timeout:60000}).toBe(true);
  await expect(viewer.getByRole('button',{name:'Bring a fish to life'})).toHaveCount(0);
  await viewer.getByRole('button',{name:'Collection',exact:true}).click();
  await viewer.getByRole('button',{name:/Cloud Fin/}).click();
  await expect(viewer.getByRole('button',{name:'Remove fish',exact:true})).toHaveCount(0);
  await viewer.getByRole('button',{name:'Close fish details'}).click();
  // Cached drawings survive a Supabase outage without being mixed into local creations.
  await context.route(backend,route=>route.abort());
  await viewer.reload();
  await expect.poll(()=>viewer.evaluate(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.id==='cloud-test-fin'))).toBe(true);
  await showSharing(viewer);await viewer.getByRole('button',{name:'Use my own drawings'}).click();
  await viewer.getByRole('button',{name:'Close sharing'}).click();
  await expect.poll(()=>viewer.evaluate(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.id==='tv-local-fin'))).toBe(true);
  expect(await viewer.evaluate(()=>window.__littleOcean.fishObjects.some(f=>f.fish.id==='cloud-test-fin'))).toBe(false);
  await context.unroute(backend);
  await viewer.goto(link);

  await page.getByRole('button',{name:'Close sharing'}).click();
  await page.context().route(backend,route=>route.abort());
  await page.getByRole('button',{name:'Bring a fish to life'}).click();
  await page.getByRole('button',{name:/Draw on screen/}).click();
  await page.getByRole('button',{name:'Start colouring'}).click();
  await page.getByRole('button',{name:'See my fish in 3D'}).click();
  await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
  await page.getByLabel('What’s your fish called?').fill('Queued Fin');
  await page.getByRole('button',{name:'Let my fish swim'}).click();
  await page.getByRole('button',{name:'Collection',exact:true}).click();
  await page.getByRole('button',{name:/Cloud Fin/}).click();
  await page.getByRole('button',{name:'Remove fish',exact:true}).click();
  await page.locator('.delete-confirm').getByRole('button',{name:'Remove fish',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  const queue=()=>page.evaluate(async()=>{
   const {loadQueue}=await import('/src/storage.js');const active=JSON.parse(localStorage.getItem('little-ocean-sharing'));
   return await loadQueue(active.id);
  });
  await expect.poll(async()=>(await queue()).map(op=>op.kind).sort()).toEqual(['remove','save']);
  await page.context().unroute(backend);
  await showSharing(page);await page.getByRole('button',{name:'Sync now'}).click();
  await expect.poll(async()=>(await queue()).length,{timeout:60000}).toBe(0);
  await showSharing(viewer);await viewer.getByRole('button',{name:'Sync now'}).click();
  await expect(viewer.locator('.share-state')).toContainText('Shared drawings');
  await viewer.getByRole('button',{name:'Close sharing'}).click();
  await expect.poll(()=>viewer.evaluate(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.name==='Queued Fin')),{timeout:30000}).toBe(true);
  expect(await viewer.evaluate(()=>window.__littleOcean.fishObjects.some(f=>f.fish.id==='cloud-test-fin'))).toBe(false);
  await page.getByRole('button',{name:'Close sharing'}).click();
  await page.getByRole('button',{name:'Collection',exact:true}).click();
  await page.getByRole('button',{name:/Queued Fin/}).click();
  await page.getByRole('button',{name:'Remove fish',exact:true}).click();
  await page.locator('.delete-confirm').getByRole('button',{name:'Remove fish',exact:true}).click();
  await expect.poll(async()=>(await queue()).length,{timeout:30000}).toBe(0);
  expect(errors).toEqual([]);
 }finally{
  await page.context().unroute(backend);
  // Remove this session's test drawings even when an assertion fails.
  await page.evaluate(async()=>{
   const active=JSON.parse(localStorage.getItem('little-ocean-sharing'));
   if(!active?.provisioned)return;
   const {sharedCatalogue,applyOperation}=await import('/src/cloud.js');
   const remote=await sharedCatalogue(active);
   for(const fish of remote.fish)await applyOperation(active,{kind:'remove',fishId:fish.id});
  }).catch(()=>{});
  await context.close();
 }
});

test('sharing uploads drawings already saved on the device, including after the Supabase project is replaced',async({page})=>{
 test.skip(process.env.OCEAN_LIVE_TESTS!=='1','Set OCEAN_LIVE_TESTS=1 with a configured Supabase project to run the live sharing test.');
 const seed=(name,id,artwork)=>page.evaluate(async({name,id,artwork})=>{
  const {saveFish}=await import('/src/storage.js');
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=640;
  canvas.getContext('2d').fillRect(0,0,1000,640);
  await saveFish({id,name,type:'puffer',artwork:artwork||canvas.toDataURL(),templateVersion:4,createdAt:Date.now()});
 },{name,id,artwork});
 const remoteIds=()=>page.evaluate(async()=>{
  const active=JSON.parse(localStorage.getItem('little-ocean-sharing'));
  // Let the app create its own session before this check connects.
  if(!Object.keys(localStorage).some(key=>/^sb-.*auth-token$/.test(key))||!active?.provisioned)return [];
  const {sharedCatalogue}=await import('/src/cloud.js');
  return (await sharedCatalogue(active).catch(()=>({fish:[]}))).fish.map(f=>f.id).sort();
 });
 const showSharing=()=>page.locator('.share-aquarium-button').click();
 const state=page.locator('.share-state');
 try{
  await page.goto('/');
  await seed('First Fin','existing-1');await seed('Second Fin','existing-2');await page.reload();
  await showSharing();await page.getByRole('button',{name:'Share my drawings'}).click();
  await expect.poll(remoteIds,{timeout:60000}).toEqual(['existing-1','existing-2']);
  await expect(state).toContainText('Drawings shared');
  const link=await page.getByRole('textbox',{name:'Viewing link',exact:true}).inputValue();

  // Drawings saved while sharing was off upload when the owner reopens their link.
  await page.getByRole('button',{name:'Use my own drawings'}).click();
  await seed('Third Fin','existing-3');await page.reload();
  await showSharing();await page.getByLabel('Open drawings shared with you').fill(link);
  await page.getByRole('button',{name:'Open shared drawings'}).click();
  await expect.poll(remoteIds,{timeout:60000}).toEqual(['existing-1','existing-2','existing-3']);

  // A connection remembered from another project is set up again with every saved drawing.
  await page.evaluate(async()=>{
   const active=JSON.parse(localStorage.getItem('little-ocean-sharing')),{project,...saved}=active;
   // Clear the first aquarium while this browser can still edit it.
   const {sharedCatalogue,applyOperation}=await import('/src/cloud.js');
   for(const fish of (await sharedCatalogue(active)).fish)await applyOperation(active,{kind:'remove',fishId:fish.id});
   const previous=JSON.stringify({...saved,id:crypto.randomUUID(),provisioned:true});
   for(const key of ['little-ocean-sharing','little-ocean-share-owner'])localStorage.setItem(key,previous);
   for(const key of Object.keys(localStorage))if(/^sb-.*auth-token/.test(key))localStorage.removeItem(key);
  });
  // An unreadable drawing must not hold back the others.
  await seed('Damaged Fin','existing-0','data:image/png;base64,AAAA');await page.reload();
  await expect.poll(remoteIds,{timeout:60000}).toEqual(['existing-1','existing-2','existing-3']);
  await showSharing();
  await expect(state).toContainText('1 pending');
  await expect(page.getByRole('alert')).toContainText('Some drawings could not be shared');
 }finally{
  await page.evaluate(async()=>{
   const active=JSON.parse(localStorage.getItem('little-ocean-sharing'));
   const {sharedCatalogue,applyOperation}=await import('/src/cloud.js');
   for(const fish of (await sharedCatalogue(active)).fish)await applyOperation(active,{kind:'remove',fishId:fish.id});
  }).catch(()=>{});
 }
});

test('Zoo and Christmas drawings are shared with their model details once the owner includes them',async({page,browser})=>{
 test.skip(process.env.OCEAN_LIVE_TESTS!=='1','Set OCEAN_LIVE_TESTS=1 with a configured Supabase project to run the live sharing test.');
 const context=await browser.newContext(),viewer=await context.newPage(),errors=[];
 for(const target of [page,viewer])target.on('pageerror',e=>errors.push(e.message));
 const world=(target,name)=>target.getByRole('navigation',{name:'Worlds'}).getByRole('button',{name,exact:true}).click();
 const shared=()=>page.evaluate(async()=>{
  const active=JSON.parse(localStorage.getItem('little-ocean-sharing'));
  if(!Object.keys(localStorage).some(key=>/^sb-.*auth-token$/.test(key))||!active?.provisioned)return [];
  const {sharedCatalogue}=await import('/src/cloud.js');
  return (await sharedCatalogue(active).catch(()=>({fish:[]}))).fish.map(f=>[f.id,f.type,f.model_version,f.template_lines]).sort();
 });
 try{
  await page.goto('/');
  await page.evaluate(async()=>{
   const {saveFish}=await import('/src/storage.js');
   // Grainy like a photographed sheet: a PNG of this is far over the upload limit.
   const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=640;
   const context=canvas.getContext('2d'),grain=context.createImageData(1000,640);
   for(let i=0;i<grain.data.length;i++)grain.data[i]=i%4===3?255:150+Math.random()*60;
   context.putImageData(grain,0,0);
   const base={artwork:canvas.toDataURL(),templateVersion:5,createdAt:Date.now()};
   await saveFish({...base,id:'share-fish',name:'Fin',type:'puffer'});
   await saveFish({...base,id:'share-lion',name:'Rory',type:'lion',habitat:'zoo',modelVersion:2});
   await saveFish({...base,id:'share-santa',name:'Nick',type:'santa',habitat:'christmas',modelVersion:1,templateLines:false});
   // Remembered by a version that shared Aquarium drawings only.
   const old=JSON.stringify({id:crypto.randomUUID(),token:'ab'.repeat(32),mode:'owner',provisioned:false});
   for(const key of ['little-ocean-sharing','little-ocean-share-owner'])localStorage.setItem(key,old);
  });
  await page.reload();
  await expect.poll(shared,{timeout:60000}).toEqual([['share-fish','puffer',null,null]]);
  await world(page,'Zoo');await page.locator('.share-aquarium-button').click();
  await expect(page.locator('.share-state')).toContainText('Drawings shared');
  expect((await shared()).length).toBe(1);
  await page.getByRole('button',{name:'Share Zoo and Christmas too'}).click();
  await expect.poll(shared,{timeout:60000}).toEqual([['share-fish','puffer',null,null],['share-lion','lion',2,null],['share-santa','santa',1,false]]);
  await expect(page.getByRole('button',{name:'Share Zoo and Christmas too'})).toHaveCount(0);
  const link=await page.getByRole('textbox',{name:'Viewing link',exact:true}).inputValue();
  await page.getByRole('button',{name:'Close sharing'}).click();

  await viewer.goto(link);
  for(const [name,friend,remove,create] of [['Zoo','Rory','Remove animal','Bring an animal to life'],['Christmas','Nick','Remove friend','Bring a friend to life']]){
   await world(viewer,name);
   await viewer.getByRole('button',{name:'Collection',exact:true}).click();
   await viewer.getByRole('button',{name:new RegExp(friend)}).click({timeout:60000});
   await expect(viewer.getByRole('dialog',{name:new RegExp(friend)})).toBeVisible();
   await expect(viewer.getByRole('button',{name:remove})).toHaveCount(0);
   await viewer.keyboard.press('Escape');
   await expect(viewer.getByRole('button',{name:create})).toHaveCount(0);
  }
  const cached=await viewer.evaluate(async()=>{
   const {loadSharedFish}=await import('/src/storage.js');
   return (await loadSharedFish(JSON.parse(localStorage.getItem('little-ocean-sharing')).id)).map(({id,modelVersion,templateLines})=>({id,modelVersion,templateLines}));
  });
  expect(cached).toContainEqual({id:'share-lion',modelVersion:2,templateLines:undefined});
  expect(cached).toContainEqual({id:'share-santa',modelVersion:1,templateLines:false});

  // Imported copies become the viewer's own drawings, without overwriting what is there.
  await viewer.evaluate(async()=>{
   const {saveFish}=await import('/src/storage.js');
   await saveFish({id:'share-fish',name:'Already Here',type:'puffer',artwork:document.createElement('canvas').toDataURL(),createdAt:1});
  });
  await viewer.locator('.share-aquarium-button').click();
  await viewer.getByRole('button',{name:'Import to this device'}).click();
  await expect(viewer.locator('.toast')).toContainText('2 drawings imported');
  await expect(viewer.getByRole('dialog')).toHaveCount(0);
  await viewer.getByRole('button',{name:/Nick/}).click();
  await expect(viewer.getByRole('button',{name:'Remove friend'})).toBeVisible();
  await viewer.keyboard.press('Escape');
  const kept=await viewer.evaluate(async()=>(await (await import('/src/storage.js')).loadFish()).map(({id,name,modelVersion,revision,artwork})=>({id,name,modelVersion,revision,image:/^data:image\//.test(artwork)})));
  expect(kept).toContainEqual({id:'share-fish',name:'Already Here',modelVersion:undefined,revision:undefined,image:true});
  expect(kept).toContainEqual({id:'share-lion',name:'Rory',modelVersion:2,revision:undefined,image:true});
  await viewer.reload();await world(viewer,'Zoo');await viewer.getByRole('button',{name:'Collection',exact:true}).click();
  await expect(viewer.getByRole('button',{name:/Rory/})).toBeVisible();

  // A device already sharing its own drawings can import from a link, and shares the copies too.
  await viewer.locator('.share-aquarium-button').click();
  await viewer.getByRole('button',{name:'Share my drawings'}).click();
  await expect(viewer.locator('.share-state')).toContainText('Drawings shared',{timeout:60000});
  await page.evaluate(async()=>{
   const {loadFish,saveFish}=await import('/src/storage.js'),fin=(await loadFish()).find(f=>f.id==='share-fish');
   await saveFish({...fin,id:'share-late',name:'Late Fin'},JSON.parse(localStorage.getItem('little-ocean-sharing')).id);
  });
  await page.locator('.share-aquarium-button').click();await page.getByRole('button',{name:'Sync now'}).click();
  await expect.poll(async()=>(await shared()).length,{timeout:30000}).toBe(4);
  await page.getByRole('button',{name:'Close sharing'}).click();
  await viewer.getByLabel('Import drawings from another device or address').fill(link);
  await viewer.getByRole('button',{name:'Import to this device'}).click();
  await expect(viewer.locator('.toast')).toContainText('1 drawing imported',{timeout:30000});
  await expect.poll(()=>viewer.evaluate(async()=>{
   const {sharedCatalogue}=await import('/src/cloud.js');
   return (await sharedCatalogue(JSON.parse(localStorage.getItem('little-ocean-sharing')))).fish.map(f=>f.id).sort();
  }),{timeout:30000}).toEqual(['share-fish','share-late','share-lion','share-santa']);

  // Removing an animal on the owner's device also removes the shared copy.
  await page.getByRole('button',{name:'Collection',exact:true}).click();
  await page.getByRole('button',{name:/Rory/}).click();
  await page.getByRole('button',{name:'Remove animal'}).click();
  await expect.poll(async()=>(await shared()).map(([id])=>id),{timeout:30000}).toEqual(['share-fish','share-late','share-santa']);
  expect(errors).toEqual([]);
 }finally{
  for(const target of [page,viewer])await page.evaluate(async()=>{
   const active=JSON.parse(localStorage.getItem('little-ocean-sharing'));
   if(active?.mode!=='owner')return;
   const {sharedCatalogue,applyOperation}=await import('/src/cloud.js');
   for(const fish of (await sharedCatalogue(active)).fish)await applyOperation(active,{kind:'remove',fishId:fish.id});
  }).catch(()=>{});
  await context.close();
 }
});
