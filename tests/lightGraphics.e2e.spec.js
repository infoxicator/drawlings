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
   if(world==='Zoo')expect(view.shadow).toBe(1024);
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
 await expect(page.locator('.patrol')).toHaveCount(0);
 await expect(page.locator('canvas[data-renderer="canvas2d"]')).toBeVisible();
 await page.evaluate(()=>{window.blocked3D=false;});
 await notice.getByRole('button',{name:'Try 3D again'}).click();
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 await expect(notice).toHaveCount(0);
 expect((await drawing(page,'__littleOcean')).pixels).toBeLessThanOrEqual(1280*720);
});
