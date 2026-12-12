import {test,expect} from '@playwright/test';

test.use({viewport:{width:1280,height:800},hasTouch:true});

test('WebGL 1-only devices can play in all four worlds and save a picture',async({page})=>{
 const errors=[], requests=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>requests.push(new URL(request.url()).pathname));
 await page.addInitScript(()=>{
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...options) {
   return type==='webgl2'?null:getContext.call(this,type,...options);
  };
  for(const method of ['toReversed','toSorted','toSpliced','with','findLast','findLastIndex']) delete Array.prototype[method];
  delete Object.groupBy;
  delete Promise.withResolvers;
  delete AbortSignal.any;
 });
 await page.goto('/');
 const worlds=page.getByRole('navigation',{name:'Worlds'});
 const canvas=page.locator('canvas[data-renderer="canvas2d"]');
 const fingerprint=()=>canvas.evaluate(el=>el.toDataURL());
 const ready=page.locator('.aquarium-stage > .ocean-canvas[data-ready="true"]');
 await expect(ready).toBeVisible();
 await expect(canvas).toBeVisible();

 const first=await fingerprint();
 await expect.poll(fingerprint).not.toEqual(first);
 await page.getByRole('button',{name:'Pause aquarium'}).click();
 const frozen=await fingerprint();
 await page.waitForTimeout(200);
 expect(await fingerprint()).toEqual(frozen);
 await page.getByRole('button',{name:'Feed the fish'}).click();
 await expect.poll(fingerprint).not.toEqual(frozen);
 await page.getByRole('button',{name:'Enter full-screen aquarium'}).click();
 await expect(page.locator('.aquarium-stage:is(:fullscreen,.stage-expanded)')).toBeVisible();
 await page.getByRole('button',{name:'Exit full-screen aquarium'}).click();

 await page.getByRole('button',{name:'Submarine dive'}).click();
 await expect(page.getByRole('slider',{name:'Depth joystick'})).toBeVisible();
 await page.getByRole('button',{name:'Surface',exact:true}).click();

 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
 await page.getByRole('button',{name:/Draw on screen/}).click();
 await page.getByRole('button',{name:'Start colouring'}).click();
 await page.getByLabel('Draw colours and handwriting on your fish').click();
 await page.getByRole('button',{name:'See my fish in 3D'}).click();
 await expect(page.locator('.review-preview canvas[data-renderer="canvas2d"]')).toBeVisible();
 await page.getByLabel('What’s your fish called?').fill('Frame Fish');
 await page.getByRole('button',{name:'Let my fish swim'}).click();
 await expect(ready).toHaveAttribute('data-fish-count','9');

 for(const [world,label,patrol,exit] of [
  ['Zoo','zoo','Safari drive','Leave safari'],['Christmas','christmas','Sleigh patrol','Leave sleigh'],
 ]) {
  await worlds.getByRole('button',{name:world,exact:true}).click();
  await expect(ready).toBeVisible();
  const before=await fingerprint();
  await expect.poll(fingerprint).not.toEqual(before);
  await page.getByRole('button',{name:patrol}).click();
  await expect(page.getByRole('button',{name:exit})).toBeVisible();
  if(world==='Zoo'){
   const snack=page.getByRole('button',{name:'Snack',exact:true});
   for(let i=0;i<3;i++){
    const guide=page.locator('.mission-guide');
    if(!await snack.evaluate(button=>button.classList.contains('in-range'))&&await guide.getAttribute('aria-pressed')!=='true')await guide.click();
    await expect(snack).toHaveClass(/in-range/);
    await snack.click();
    await expect(page.locator('.meal-meter')).toHaveAttribute('aria-label',`${i+1} of 3 animals fed`);
   }
   await page.getByRole('button',{name:'Park',exact:true}).click();
   await expect(page.getByRole('heading',{name:'Lunch delivered!'})).toBeVisible();
  }
  await page.getByRole('button',{name:exit}).click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:`Save ${label} picture`}).click();
  expect((await download).suggestedFilename()).toBe(`drawlings-${label}.png`);
 }

 await worlds.getByRole('link',{name:'My Room'}).click();
 await expect(page.getByText('1 of 8 visiting')).toBeVisible();
 await expect(page.getByRole('button',{name:/Frame Fish/})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Toss a snack'})).toBeEnabled();
 await page.getByRole('button',{name:'Toss a snack'}).click();
 await page.getByRole('group',{name:'Tap the room or press Enter to place a snack'}).press('Enter');
 await expect(page.getByRole('status').filter({hasText:/Snack time|found a snack/})).toBeVisible();
 await page.getByText('Room objects',{exact:true}).click();
 await page.getByRole('button',{name:'Bookcase',exact:true}).click();
 await expect(page.getByText('Let’s explore the bookcase!')).toBeVisible();
 const picture=page.waitForEvent('download');
 await page.getByRole('button',{name:'Save my room picture'}).click();
 expect((await picture).suggestedFilename()).toBe('drawlings-my-room.png');
 const box=await canvas.boundingBox();
 expect(box.width).toBeGreaterThan(300);
 expect(box.height).toBeGreaterThan(250);
 expect(requests.some(path=>path.endsWith('.glb'))).toBe(false);
 expect(errors).toEqual([]);
});

test('WebGL 2 keeps the Three.js stage and skips the fallback assets',async({page})=>{
 const requests=[], errors=[];
 page.on('request',request=>requests.push(new URL(request.url()).pathname));
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/');
 await expect(page.locator('.ocean-canvas[data-ready="true"]')).toBeVisible();
 await expect(page.locator('.aquarium-stage canvas[data-engine^="three.js"]')).toBeVisible();
 await expect(page.locator('canvas[data-renderer="canvas2d"]')).toHaveCount(0);
 expect(requests.some(path=>/canvasStage[.-]|\/fallback\//.test(path))).toBe(false);
 expect(errors).toEqual([]);
});
