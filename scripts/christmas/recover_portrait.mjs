// Verify that re-upload after WebGL restoration retains the child's actual pixels.
import {chromium,firefox,webkit,devices} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const output=process.argv[2]||'output/verification/christmas/round-eight/browsers';
await mkdir(output,{recursive:true});
for(const [name,engine] of Object.entries({chromium,webkit,firefox})){
 const browser=await engine.launch(name==='chromium'?{channel:'chrome'}:{});
 try{
  const page=await browser.newPage(name==='webkit'?devices['iPad (gen 11) landscape']:{viewport:{width:1200,height:850}});
  await page.addInitScript(()=>{
   const observer=window.__THREE_DEVTOOLS__=new EventTarget();
   observer.addEventListener('observe',({detail:r})=>{
    if(!r.isWebGLRenderer)return;
    const render=r.render;
    r.render=function(scene,camera){
     if(this.domElement.getAttribute('aria-label')==='3D preview of your Christmas friend')window.portrait={r,scene,camera};
     return render.call(this,scene,camera);
    };
   });
  });
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5189');
  await button('Christmas').click();await button('Bring a friend to life').click();
  await page.getByLabel('Upload coloured Christmas template').setInputFiles('output/verification/christmas/round-six/santa-photo.jpg');
  await page.getByText('Automatically aligned from all four corner markers.').waitFor();
  await page.locator('#fish-name').fill('Mia’s Santa');await button('Visit Little North Pole').click();
  await page.getByRole('dialog').waitFor({state:'hidden'});
  await page.reload();await button('Christmas').click();
  await page.getByRole('button',{name:/My Christmas friends/}).click();
  await page.getByRole('button',{name:/Mia’s Santa/}).click();
  await page.locator('.detail-preview [data-ready=true] canvas').waitFor();
  await page.waitForFunction(()=>!!window.portrait);
  const frames=await page.evaluate(async()=>{
   const {r,scene,camera}=window.portrait,gl=r.getContext();
   // Use the same saved pose, camera and materials on each side of restoration.
   const pose=scene.clone(true),eye=camera.clone();
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   const capture=()=>{
    r.render(pose,eye);
    const rgba=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    return rgba;
   };
   const first=capture(),ext=gl.getExtension('WEBGL_lose_context');
   if(!ext)throw Error('Cannot exercise context restoration');
   const lost=new Promise(ok=>r.domElement.addEventListener('webglcontextlost',ok,{once:true}));
   ext.loseContext();await lost;
   const announced=r.domElement.parentElement.dataset.contextLost==='true';
   await new Promise(ok=>setTimeout(ok,500));
   const restored=new Promise(ok=>r.domElement.addEventListener('webglcontextrestored',ok,{once:true}));
   ext.restoreContext();await restored;
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
   const second=capture();let matched=0,ink=0;
   for(let i=0;i<first.length;i+=4){
    if([0,1,2,3].every(k=>Math.abs(first[i+k]-second[i+k])<=2))matched++;
    if(first[i]>110&&first[i]>first[i+1]*1.6&&first[i+2]>first[i+1]*1.35&&first[i+3]>230)ink++;
   }
   function png(rgba){
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(w,h);
    for(let y=0;y<h;y++)image.data.set(rgba.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);
    ctx.putImageData(image,0,0);return canvas.toDataURL();
   }
   return {announced,width:w,height:h,matched:matched/(w*h),ink,before:png(first),after:png(second)};
  });
  if(!frames.announced||frames.matched<.995||frames.ink<40)throw Error(name+' portrait comparison '+JSON.stringify({match:frames.matched,ink:frames.ink,announced:frames.announced}));
  const {before,after,...metrics}=frames;
  for(const [side,url] of Object.entries({before,after}))await writeFile(join(output,name+'-restored-'+side+'.png'),Buffer.from(url.split(',')[1],'base64'));
  await writeFile(join(output,name+'-restored.json'),JSON.stringify({browser:browser.version(),...metrics},null,2)+'\n');
  console.log(name,browser.version(),JSON.stringify(metrics));
 }finally{await browser.close();}
}
