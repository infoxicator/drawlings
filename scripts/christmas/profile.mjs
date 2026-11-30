import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl']});
try{
 const samples=[];
 const screens=[
  {viewport:{width:1440,height:900},dpr:2,cpu:1},
  {viewport:{width:390,height:844},dpr:2,cpu:1},
  {viewport:{width:3840,height:2160},dpr:1,cpu:4},
 ];
 for(const {viewport,dpr,cpu} of screens){
  const page=await browser.newPage({viewport,deviceScaleFactor:dpr});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('WebGL'))errors.push(m.text());});
  const session=await page.context().newCDPSession(page);
  if(cpu>1)await session.send('Emulation.setCPUThrottlingRate',{rate:cpu});
  await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5173');
  await page.getByRole('button',{name:'Christmas',exact:true}).click();
  await page.locator('[data-ready=true][data-animal-count="8"] canvas[aria-label="Interactive 3D North Pole"]').waitFor();
  const modes=viewport.width===3840?['village','village-fullscreen','sleigh','sleigh-cruise']:['village','sleigh','sleigh-cruise'];
  for(const mode of modes){
   if(mode==='village-fullscreen')await page.getByRole('button',{name:'Enter full-screen christmas'}).click();
   if(mode==='sleigh'&&viewport.width===3840)await page.getByRole('button',{name:'Exit full-screen christmas'}).click();
   if(mode==='sleigh')await page.getByRole('button',{name:'Sleigh patrol'}).click();
   if(mode==='sleigh')await page.getByRole('button',{name:'Leave sleigh'}).waitFor();
   if(mode==='sleigh-cruise'){
    await page.getByLabel('Interactive 3D North Pole').focus();await page.keyboard.down('w');
   }
   const sample=await page.evaluate(async()=>{
    const canvas=document.querySelector('canvas[aria-label="Interactive 3D North Pole"]');
    const gl=canvas.getContext('webgl2'),friends=Number(canvas.closest('[data-animal-count]').dataset.animalCount);
    const debug=gl.getExtension('WEBGL_debug_renderer_info'),original=new Map();
    const intervals=[],calls=[],triangles=[];
    let count=0,faces=0,last;
    // Count the submissions on the actual production context. Restore all
    // four entry points before leaving this frame-time sample.
    for(const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
     const fn=gl[method];original.set(method,fn);
     gl[method]=function(...args){
      count++;
      const vertices=method.startsWith('drawElements')?args[1]:args[2];
      const instances=method.endsWith('Instanced')?args.at(-1):1;
      if(args[0]===gl.TRIANGLES)faces+=vertices/3*instances;
      return Reflect.apply(fn,this,args);
     };
    }
    try{
     for(let i=0;i<145;i++){
      const timestamp=await new Promise(requestAnimationFrame);
      if(i>=25){intervals.push(timestamp-last);calls.push(count);triangles.push(faces);}
      count=0;faces=0;last=timestamp;
     }
    }finally{for(const [method,fn] of original)gl[method]=fn;}
    const fps=1000*intervals.length/intervals.reduce((a,b)=>a+b);
    intervals.sort((a,b)=>a-b);
    if(!calls.at(-1))throw Error('North Pole did not draw during the sample');
    return {browser:navigator.userAgent,adapter:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null,
     friends,fullscreen:!!document.fullscreenElement,samples:intervals.length,fps,p99Ms:intervals[118],over32ms:intervals.filter(t=>t>32).length,
     medianMs:intervals[60],p95Ms:intervals[114],drawCalls:calls.at(-1),triangles:triangles.at(-1),
     buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight]};
   });
   if(mode==='sleigh-cruise')await page.keyboard.up('w');
   samples.push({viewport,dpr,cpuThrottle:cpu,mode,...sample});
  }
  if(errors.length)throw Error(errors.join('\n'));
  await page.close();
 }
 await writeFile(process.argv[2],JSON.stringify(samples,null,2)+'\n');
}finally{await browser.close();}
