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
  await page.getByRole('button',{name:'Share my fish'}).click();
  await expect(page.locator('.share-state')).toContainText('Aquarium shared',{timeout:60000});
  const link=await page.getByRole('textbox',{name:'Aquarium viewing link',exact:true}).inputValue();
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
  await showSharing(viewer);await viewer.getByRole('button',{name:'Use my local aquarium'}).click();
  await viewer.getByRole('button',{name:'Close aquarium sharing'}).click();
  await expect.poll(()=>viewer.evaluate(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.id==='tv-local-fin'))).toBe(true);
  expect(await viewer.evaluate(()=>window.__littleOcean.fishObjects.some(f=>f.fish.id==='cloud-test-fin'))).toBe(false);
  await context.unroute(backend);
  await viewer.goto(link);

  await page.getByRole('button',{name:'Close aquarium sharing'}).click();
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
  await expect(viewer.locator('.share-state')).toContainText('Shared aquarium');
  await viewer.getByRole('button',{name:'Close aquarium sharing'}).click();
  await expect.poll(()=>viewer.evaluate(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.name==='Queued Fin')),{timeout:30000}).toBe(true);
  expect(await viewer.evaluate(()=>window.__littleOcean.fishObjects.some(f=>f.fish.id==='cloud-test-fin'))).toBe(false);
  await page.getByRole('button',{name:'Close aquarium sharing'}).click();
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
