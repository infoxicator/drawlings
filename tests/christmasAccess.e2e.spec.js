import {test,expect} from '@playwright/test';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function village(page){
 await page.goto('/');await button(page,'Christmas').click();
 await page.locator('[data-ready=true][data-animal-count="8"] canvas').waitFor();
}
async function visibility(page,hidden){
 // Headless engines keep every automation tab foregrounded. Deliver the same
 // document state and event pair that Safari delivers when leaving a tab.
 await page.evaluate(hidden=>{
  Object.defineProperty(document,'hidden',{configurable:true,value:hidden});
  Object.defineProperty(document,'visibilityState',{configurable:true,value:hidden?'hidden':'visible'});
  document.dispatchEvent(new Event('visibilitychange'));
 },hidden);
}

test('reduced motion calms snow and banking, and a keyboard can orbit and return to the same friend',async({page})=>{
 await page.addInitScript(()=>{
  const observers=window.__THREE_DEVTOOLS__=new EventTarget();
  observers.addEventListener('observe',({detail:renderer})=>{
   if(!renderer.isWebGLRenderer)return;
   const render=renderer.render;
   renderer.render=function(scene,camera){
    if(this.domElement.getAttribute('aria-label')==='3D preview of your Christmas friend')
     window.lastPortraitCamera=camera.position.toArray();
    return render.call(this,scene,camera);
   };
  });
 });
 await page.emulateMedia({reducedMotion:'no-preference'});await village(page);
 const snow=()=>page.evaluate(()=>window.__littleChristmas.scene.getObjectByName('Falling snow').geometry.drawRange.count);
 const full=await snow();await page.emulateMedia({reducedMotion:'reduce'});
 await expect.poll(snow).toBe(Math.round(full*.12));
 await button(page,'Sleigh patrol').click();const canvas=page.getByLabel('Interactive 3D North Pole');
 await button(page,'Leave sleigh').waitFor();
 const helm=page.getByRole('button',{name:/^Steer sleigh/});
 await expect(helm).toHaveAccessibleDescription(/Enter to steer/);
 await helm.focus();await page.keyboard.press('Enter');await expect(canvas).toBeFocused();
 await expect(page.getByRole('img',{name:/^\d+ stars$/})).toBeVisible();
 await page.keyboard.down('w');await page.keyboard.down('d');
 const read=()=>page.evaluate(()=>window.__littleChristmas.patrol.vehicle.rotation.toArray().slice(0,3));
 const before=await read();await expect.poll(async()=>Math.abs((await read())[1]-before[1])).toBeGreaterThan(.06);
 const [pitch,,bank]=await read();expect(pitch).toBe(0);expect(bank).toBe(0);
 await page.keyboard.up('d');await page.keyboard.up('w');await page.keyboard.press('Escape');
 await expect(button(page,'Sleigh patrol')).toBeFocused();
 await page.getByRole('button',{name:'Collection',exact:true}).click();
 const santa=page.locator('.collection-card').first();await santa.focus();await page.keyboard.press('Enter');
 await expect(button(page,'Close friend details')).toBeFocused();await page.keyboard.press('Tab');
 const orbit=page.getByLabel('3D preview of your Christmas friend');await expect(orbit).toBeFocused();
 await expect(orbit).toHaveAttribute('aria-description',/arrow keys/);
 const eye=()=>page.evaluate(()=>window.lastPortraitCamera);
 await expect.poll(eye).toBeDefined();const previous=await eye();await page.keyboard.press('ArrowRight');
 await expect.poll(async()=>Math.abs((await eye())[0]-previous[0])).toBeGreaterThan(.3);
 const turned=await eye();
 const viewport=page.viewportSize();await page.setViewportSize({...viewport,width:viewport.width-40});
 await orbit.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 expect(Math.hypot(...(await eye()).map((v,i)=>v-turned[i]))).toBeLessThan(.01);
 await page.keyboard.press('+');
 await expect.poll(async()=>Math.hypot(...(await eye()).map((v,i)=>v-turned[i]))).toBeGreaterThan(.2);
 await page.keyboard.press('Escape');await expect(santa).toBeFocused();
});

test('first sound gesture unlocks audio and hiding the village suspends rendering and audio without clearing manual pause',async({page,browserName})=>{
 await page.addInitScript(()=>{
  const Native=window.AudioContext||window.webkitAudioContext;
  window.AudioContext=class extends Native{constructor(...args){super(...args);window.winterTestAudio=this;}};
 });await village(page);
 expect(await page.evaluate(()=>!!window.winterTestAudio)).toBe(false);
 const sound=button(page,'Play winter chimes');
 if(browserName==='webkit')await sound.tap();else await sound.click();
 await expect.poll(()=>page.evaluate(()=>window.winterTestAudio?.state)).toBe('running');
 const frame=()=>page.evaluate(()=>window.__littleChristmas.renderer.info.render.frame);
 await visibility(page,true);await expect.poll(()=>page.evaluate(()=>window.winterTestAudio.state)).toBe('suspended');
 const stopped=await frame();await page.waitForTimeout(200);expect(await frame()).toBe(stopped);
 await visibility(page,false);await expect.poll(frame).toBeGreaterThan(stopped);
 await expect.poll(()=>page.evaluate(()=>window.winterTestAudio.state)).toBe('running');
 await button(page,'Pause christmas').click();await visibility(page,true);await visibility(page,false);
 await expect(button(page,'Play christmas')).toBeVisible();await button(page,'Mute winter chimes').click();
 await expect.poll(()=>page.evaluate(()=>window.winterTestAudio.state)).toBe('closed');
});

test('a lost WebGL context restores the enrolled friends and current sleigh mission',async({page})=>{
 await village(page);await button(page,'Sleigh patrol').click();await button(page,'Leave sleigh').waitFor();
 const mission=await page.locator('.mission strong').innerText();
 await page.getByLabel('Interactive 3D North Pole').focus();await page.keyboard.down('w');
 await visibility(page,true);
 const position=()=>page.evaluate(()=>window.__littleChristmas.patrol.vehicle.position.toArray());
 const hidden=await position();await page.waitForTimeout(220);expect(await position()).toEqual(hidden);
 await page.keyboard.up('w');await visibility(page,false);
 const stage=page.locator('.christmas-page .ocean-canvas').first();
 await page.evaluate(()=>{
  const {renderer}=window.__littleChristmas;
  const ext=renderer.getContext().getExtension('WEBGL_lose_context');
  if(!ext)throw Error('This browser did not expose WebGL context loss');
  window.restoreWinter=()=>ext.restoreContext();ext.loseContext();
 });
 await expect(stage).toHaveAttribute('data-context-lost','true');await expect(page.getByText('Restoring the 3D view…')).toBeVisible();
 await page.waitForTimeout(300);await page.evaluate(()=>window.restoreWinter());
 await expect(stage).not.toHaveAttribute('data-context-lost','true',{timeout:15000});
 await expect(page.locator('.mission strong')).toHaveText(mission);
 const canvas=page.getByLabel('Interactive 3D North Pole');await canvas.focus();await page.keyboard.down('w');
 const pos=()=>page.evaluate(()=>window.__littleChristmas.patrol.vehicle.position.x),x=await pos();
 await expect.poll(pos).toBeGreaterThan(x+.3);await page.keyboard.up('w');
 expect(await page.evaluate(()=>window.__littleChristmas.animals.length)).toBe(8);
 expect(await canvas.screenshot()).toBeTruthy();await button(page,'Leave sleigh').click();
});

test('the saved village PNG matches the visible paused framebuffer including orientation',async({page})=>{
 await village(page);await button(page,'Pause christmas').click();
 await page.evaluate(()=>{
  const {renderer}=window.__littleChristmas,canvas=renderer.domElement,gl=renderer.getContext();
  const encode=canvas.toDataURL,read=gl.readPixels,bitmap=window.createImageBitmap;
  const counts={encode:0,synchronousReads:0,bufferedReads:0,bitmaps:0};
  window.createImageBitmap=function(...args){if(args[0]===canvas)counts.bitmaps++;return bitmap.apply(this,args);};
  canvas.toDataURL=function(...args){counts.encode++;return encode.apply(this,args);};
  gl.readPixels=function(...args){
   if(typeof args[6]==='number')counts.bufferedReads++;else counts.synchronousReads++;
   return read.apply(this,args);
  };
  window.endPictureCheck=()=>{canvas.toDataURL=encode;gl.readPixels=read;window.createImageBitmap=bitmap;return counts;};
 });
 const download=page.waitForEvent('download');await button(page,'Save christmas picture').click();
 const file=await download,stream=await file.createReadStream(),chunks=[];
 for await(const chunk of stream)chunks.push(chunk);
 const counts=await page.evaluate(()=>window.endPictureCheck());
 const software=await page.evaluate(async()=>(await import('/src/christmasQuality.js')).winterDevice().software);
 expect(counts.encode).toBe(0);expect(counts.synchronousReads).toBe(0);
 if(software){expect(counts.bufferedReads).toBeGreaterThan(1);expect(counts.bitmaps).toBe(0);}
 else{expect(counts.bufferedReads).toBe(0);expect(counts.bitmaps).toBe(1);}
 const result=await page.evaluate(async encoded=>{
  const gl=window.__littleChristmas.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
  const pixels=new Uint8Array(w*h*4);
  const {renderer,scene,camera}=window.__littleChristmas;
  renderer.render(scene,camera);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
  const png=ctx.getImageData(0,0,w,h).data;
  let same=0,samples=0;
  for(let y=7;y<h;y+=17)for(let x=5;x<w;x+=17){
   const a=(y*w+x)*4,b=((h-y-1)*w+x)*4;samples++;
   if([0,1,2].every(c=>Math.abs(png[a+c]-pixels[b+c])<=2))same++;
  }
  return {size:[image.width,image.height],expected:[w,h],fraction:same/samples};
 },Buffer.concat(chunks).toString('base64'));
 expect(result.size).toEqual(result.expected);expect(result.fraction).toBeGreaterThan(.98);
 // Older Safari without bitmap transfer still gets an oriented, complete PNG.
 await page.evaluate(()=>{window.restoreBitmap=window.createImageBitmap;window.createImageBitmap=undefined;});
 const fallback=page.waitForEvent('download');await button(page,'Save christmas picture').click();
 const fallbackStream=await (await fallback).createReadStream(),other=[];
 for await(const chunk of fallbackStream)other.push(chunk);
 const same=await page.evaluate(async([modern,legacy])=>{
  window.createImageBitmap=window.restoreBitmap;delete window.restoreBitmap;
  const rasters=await Promise.all([modern,legacy].map(async src=>{
   const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
   return ctx.getImageData(0,0,img.width,img.height).data;
  }));
  return rasters[0].length===rasters[1].length&&rasters[0].every((v,i)=>Math.abs(v-rasters[1][i])<=2);
 },[Buffer.concat(chunks).toString('base64'),Buffer.concat(other).toString('base64')]);
 expect(same).toBe(true);
 // Saving may span several display frames. Overwrite the whole drawing
 // buffer immediately and check the first, middle and last saved strips.
 const strips=await page.evaluate(async()=>{
  const {winterSnapshot}=await import('/src/winterSnapshot.js');
  const {renderer,scene,camera}=window.__littleChristmas,gl=renderer.getContext();
  const clear=gl.getParameter(gl.COLOR_CLEAR_VALUE);
  gl.clearColor(1,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);
  const saving=winterSnapshot(renderer,true);
  gl.clearColor(0,0,1,1);gl.clear(gl.COLOR_BUFFER_BIT);
  gl.clearColor(...clear);renderer.render(scene,camera);
  const picture=await createImageBitmap(await saving),canvas=document.createElement('canvas');
  try{
   canvas.width=picture.width;canvas.height=picture.height;
   const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(picture,0,0);
   return [0,Math.floor(canvas.height/2),canvas.height-1].map(y=>Array.from(ctx.getImageData(2,y,1,1).data));
  }finally{picture.close();}
 });
 expect(strips).toEqual(Array.from({length:3},()=>[255,0,0,255]));
});

test('the pencil can make and undo a stroke entirely from the keyboard',async({page})=>{
 await village(page);await button(page,'Bring a friend to life').click();
 await page.getByRole('button',{name:/Draw on screen/}).click();
 await page.getByRole('button',{name:/Santa Claus/}).first().click();
 const drawing=page.getByLabel('Draw colours and handwriting on your friend');
 await button(page,'Start colouring').click();
 await drawing.waitFor();await button(page,'Use blue pencil').click();await drawing.focus();
 const before=await drawing.evaluate(c=>c.toDataURL());
 await page.keyboard.press('Space');await page.keyboard.press('Shift+ArrowRight');await page.keyboard.press('ArrowDown');await page.keyboard.press('Space');
 expect(await drawing.evaluate(c=>c.toDataURL())).not.toBe(before);
 await button(page,'Undo stroke').click();expect(await drawing.evaluate(c=>c.toDataURL())).toBe(before);
});
