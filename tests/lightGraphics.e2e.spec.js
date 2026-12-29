import {test,expect} from '@playwright/test';

const drawing=(page,name)=>page.evaluate(name=>{
 const {renderer,scene}=window[name],gl=renderer.getContext();let shadow=0;
 scene?.traverse(o=>{if(o.castShadow&&o.shadow)shadow=o.shadow.mapSize.x;});
 return {smooth:gl.getContextAttributes().antialias,pixels:gl.drawingBufferWidth*gl.drawingBufferHeight,shadow};
},name);
const worlds=page=>page.getByRole('navigation',{name:'Worlds'});

test.describe('on a 1080p screen',()=>{
 test.use({viewport:{width:1920,height:1080}});
 test('light 3D draws fewer pixels in every world and keeps smooth edges',async({page})=>{
  await page.goto('/?quality=light');
  for(const [world,name] of [['Aquarium','__littleOcean'],['Zoo','__littleZoo'],['Christmas','__littleChristmas'],['My Room','__drawlingsRoom']]){
   await worlds(page).locator('button,a').filter({hasText:world}).click();
   await page.waitForFunction(name=>window[name]?.renderer.domElement.width>400,name,{timeout:30000});
   const view=await drawing(page,name);
   if(world!=='Christmas')expect(view.smooth).toBe(true);
   expect(view.pixels).toBeLessThanOrEqual(1280*720);
   if(world==='Zoo')expect(view.shadow).toBe(0);
  }
 });
 test.describe('of an Xbox',()=>{
  test.use({userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'});
  test('the 3D picture keeps its full quality',async({page})=>{
   await page.goto('/');
   await page.waitForFunction(()=>window.__littleOcean?.renderer.domElement.width>400);
   const view=await drawing(page,'__littleOcean');
   expect(view.smooth).toBe(true);
   expect(view.pixels).toBeGreaterThan(1280*720);
   await expect(page.locator('html')).toHaveAttribute('data-plain-panels','');
  });
  test('3D that was already off explains itself on the first visit',async({page})=>{
   const reason='Could not create a WebGL context, '+'GL_VENDOR = Disabled, '.repeat(20)+'ErrorMessage = BindToCurrentSequence failed: .';
   await page.addInitScript(reason=>{
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...options){
     if(type!=='webgl2')return getContext.call(this,type,...options);
     this.dispatchEvent(Object.assign(new Event('webglcontextcreationerror'),{statusMessage:reason}));
     return null;
    };
   },reason);
   await page.goto('/');
   const notice=page.locator('.stage-notice');
   await expect(notice).toContainText('Restart console');
   await expect(notice).toContainText('BindToCurrentSequence failed');
   await expect(page.locator('canvas[data-renderer="canvas2d"]')).toBeVisible();
  });
 });
});

test('losing 3D during a ride explains why, and trying again brings back light 3D',async({page})=>{
 await page.addInitScript(()=>{
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...options){
   if(type!=='webgl2'||!window.blocked3D)return getContext.call(this,type,...options);
   this.dispatchEvent(Object.assign(new Event('webglcontextcreationerror'),{statusMessage:'Web page caused context loss and was blocked'}));
   return null;
  };
 });
 await page.goto('/');
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 await page.getByRole('button',{name:'Submarine dive'}).click();
 await expect(page.locator('.pilot-tip')).toBeVisible();
 await page.evaluate(()=>{window.blocked3D=true;window.__littleOcean.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();});
 const notice=page.locator('.stage-notice');
 await expect(notice).toContainText('Web page caused context loss and was blocked');
 await expect(notice).toContainText(/Stopped: aquarium ride, \d+ seconds in, scene 1, \d+×\d+, full 3D, frame \d+, no shadows/);
 await expect(notice).toContainText('Restart console');
 await expect(page.locator('.patrol')).toHaveCount(0);
 await expect(page.locator('canvas[data-renderer="canvas2d"]')).toBeVisible();
 await page.evaluate(()=>{window.blocked3D=false;});
 await notice.getByRole('button',{name:'Try 3D again'}).click();
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 await expect(notice).toHaveCount(0);
 expect((await drawing(page,'__littleOcean')).pixels).toBeLessThanOrEqual(1280*720);
});

test('the safari builds its shaders before it is drawn, and each animal has one skeleton',async({page})=>{
 await page.goto('/');
 await worlds(page).locator('button,a').filter({hasText:'Zoo'}).click();
 await page.waitForFunction(()=>window.__littleZoo?.ready&&window.__littleZoo.habitatLoaded&&window.__littleZoo.animals.length);
 const skeletons=await page.evaluate(()=>window.__littleZoo.animals.map(a=>{
  const all=new Set();a.model.traverse(o=>{if(o.isSkinnedMesh&&!o.name.startsWith('Paint_Far'))all.add(o.skeleton);});return all.size;
 }));
 expect(Math.max(...skeletons)).toBe(1);
 await page.evaluate(()=>{
  const {renderer}=window.__littleZoo,render=renderer.render;window.unready=0;window.drawn=0;
  renderer.render=function(...args){
   if(args[1]!==window.__littleZoo.camera){window.drawn++;window.unready+=renderer.info.programs.filter(p=>!p.isReady()).length;}
   return render.apply(this,args);
  };
 });
 await page.getByRole('button',{name:'Safari drive'}).click();
 await page.waitForFunction(()=>window.__littleZoo.patrol&&window.drawn>5);
 expect(await page.evaluate(()=>window.unready)).toBe(0);
 // Leaving while it is still boarding brings the zoo back.
 await page.getByRole('button',{name:'Leave safari'}).click();
 await page.getByRole('button',{name:'Safari drive'}).click();
 await page.getByRole('button',{name:/Boarding|Leave safari/}).click();
 await expect(page.getByRole('button',{name:'Safari drive'})).toBeEnabled();
 const time=await page.evaluate(()=>window.__littleZoo.time);
 await page.waitForFunction(time=>window.__littleZoo.time>time+.3,time);
});

test('the zoo reaches the graphics chip in stages, with its shaders already built',async({page})=>{
 await page.addInitScript(()=>{
  const context=WebGL2RenderingContext.prototype;let now=0;window.sent=[];
  for(const [name,size] of [['bufferData',a=>a[1]?.byteLength??0],['texStorage2D',a=>a[3]*a[4]*4],['texStorage3D',a=>a[3]*a[4]*a[5]*16]]){
   const original=context[name];
   context[name]=function(...args){now+=size(args);return original.apply(this,args);};
  }
  const count=()=>{window.sent.push(now);now=0;requestAnimationFrame(count);};requestAnimationFrame(count);
 });
 await page.goto('/');
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 await page.evaluate(()=>{
  window.sent.length=0;window.unready=0;
  let zoo;
  Object.defineProperty(window,'__littleZoo',{configurable:true,get:()=>zoo,set(state){
   zoo=state;if(!state)return;
   const {renderer}=state,render=renderer.render;
   renderer.render=function(...args){
    
    const before=renderer.info.programs.length;const result=render.apply(this,args);
    window.unready=Math.max(window.unready,renderer.info.programs.length-before);return result;
   };
  }});
 });
 await worlds(page).locator('button,a').filter({hasText:'Zoo'}).click();
 await page.waitForFunction(()=>window.__littleZoo?.ready&&window.__littleZoo.habitatLoaded&&window.__littleZoo.time>.5);
 const {sent,unready,hidden}=await page.evaluate(()=>{
  let hidden=0;window.__littleZoo.scene.traverse(o=>{if(o.isMesh&&!o.layers.mask)hidden++;});
  return {sent:window.sent,unready:window.unready,hidden};
 });
 expect(hidden).toBe(0);
 expect(sent.reduce((a,b)=>a+b)).toBeGreaterThan(30e6);
 expect(Math.max(...sent)).toBeLessThan(10e6);
 // Only the shadow pass, which has its own small shaders, may add to them later.
 expect(unready).toBeLessThanOrEqual(2);
});

test('an Xbox that introduces itself as a PC is recognised once 3D starts',async({page})=>{
 await page.addInitScript(()=>{
  const get=WebGL2RenderingContext.prototype.getParameter;
  WebGL2RenderingContext.prototype.getParameter=function(name){
   return name===0x9246?'ANGLE (Microsoft, SraKmd_arden (0x0000D000) Direct3D11 vs_5_0 ps_5_0, D3D11)':get.call(this,name);
  };
 });
 await page.goto('/');
 await expect(page.locator('html')).toHaveAttribute('data-plain-panels','');
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 expect((await drawing(page,'__littleOcean')).smooth).toBe(true);
 await page.getByRole('button',{name:'Submarine dive'}).click();
 await expect(page.locator('.controller-notice')).toContainText('Use game controls');
 await page.getByRole('button',{name:'Surface'}).click();
 await worlds(page).locator('button,a').filter({hasText:'Zoo'}).click();
 await page.waitForFunction(()=>window.__littleZoo?.ready&&window.__littleZoo.habitatLoaded,{timeout:30000});
 expect((await drawing(page,'__littleZoo')).shadow).toBe(0);
 const baked=await page.evaluate(()=>{
  let morphs=0;window.__littleZoo.scene.traverse(o=>{if(o.morphTargetDictionary)morphs++;});return morphs;
 });
 expect(baked).toBe(0);
});
