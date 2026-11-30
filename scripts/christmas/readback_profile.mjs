// Time public photo and screenshot actions with command-stream tracing disabled.
import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
const native=process.env.PROFILE_HARDWARE==='1';
const browser=await chromium.launch({channel:'chrome',args:native?['--enable-webgl']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const cdp=await p.context().newCDPSession(p);
 const trace=[];
 cdp.on('Tracing.dataCollected',({value})=>trace.push(...value));
 async function beginTrace(){
  trace.length=0;
  await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,gpu,cc,gpu.angle,v8',transferMode:'ReportEvents'});
 }
 async function writeTrace(suffix){
  const done=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
  await cdp.send('Tracing.end');await done;
  await writeFile(process.argv[2].replace(/\.json$/,suffix),gzipSync(JSON.stringify({traceEvents:trace})));
 }
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 await p.addInitScript(()=>{
  let last;window.samples={frames:[],calls:[],steps:{},longFrames:[]};
  if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
   new PerformanceObserver(list=>samples.longFrames.push(...list.getEntries().map(e=>e.toJSON()))).observe({type:'long-animation-frame'});
  }
  const tick=t=>{if(last)samples.frames.push([last,t-last]);last=t;requestAnimationFrame(tick);};requestAnimationFrame(tick);
  for(const [proto,keys] of [[window,['createImageBitmap']],[HTMLCanvasElement.prototype,['toDataURL','toBlob']],[WebGL2RenderingContext.prototype,['readPixels','getBufferSubData']],[CanvasRenderingContext2D.prototype,['getImageData']]]){
   for(const key of keys){
    const fn=proto[key];proto[key]=function(...args){const t=performance.now();try{return Reflect.apply(fn,this,args);}finally{samples.calls.push([key,t,performance.now()-t,this.canvas?.width||this.width,...(key==='getImageData'?[new Error().stack?.slice(0,650)]:[])]);}};
   }
  }
 });
 if(process.env.PROFILE_RENDER_CALLS)await p.addInitScript(()=>{
  for(const [proto,names] of [[HTMLCanvasElement.prototype,['getContext']],
   [WebGL2RenderingContext.prototype,['getProgramParameter','getParameter','getBufferSubData','texImage2D','texSubImage2D','bufferData','compileShader','linkProgram','drawElements','drawArrays']]]){
   for(const name of names){
    const fn=proto[name];proto[name]=function(...args){
     const start=performance.now();try{return fn.apply(this,args);}finally{
      const ms=performance.now()-start;
      if(ms>5)samples.calls.push(['driver '+name,start,ms,this.canvas?.width||this.width]);
     }
    };
   }
  }
 });
 const mark=key=>p.evaluate(k=>{performance.mark(k);samples.steps[k]=performance.now();},key);
 const btn=name=>p.getByRole('button',{name,exact:true});
 await p.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5178');await btn('Christmas').click();await p.locator('[data-ready=true][data-animal-count="8"]').waitFor();
 await btn('Enter full-screen christmas').click();await btn('Sleigh patrol').waitFor();if(!native)await p.waitForFunction(()=>document.querySelector('[data-sleigh-ready=true]'));await p.waitForTimeout(600);
 const adapter=await p.getByLabel('Interactive 3D North Pole').evaluate(c=>{const gl=c.getContext('webgl2');return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);});
 if(process.env.PROFILE_PICTURE_TRACE)await beginTrace();
 await p.evaluate(()=>document.addEventListener('click',e=>{
  if(e.target.closest('button')?.getAttribute('aria-label')==='Save christmas picture'){
   performance.mark('photograph village');samples.steps['photograph village']=performance.now();
  }
 },true));
 const dl=p.waitForEvent('download');await btn('Save christmas picture').click();const pic=await dl;
 if(await pic.failure())throw Error('Screenshot failed');await p.waitForTimeout(250);
 if(process.env.PROFILE_PICTURE_TRACE)await writeTrace('-picture.trace.json.gz');
 await mark('start patrol');await btn('Sleigh patrol').click();await btn('Leave sleigh').waitFor();await p.getByLabel('Interactive 3D North Pole').focus();
 await p.keyboard.down('w');await mark('fly');await p.waitForTimeout(11000);await mark('leave patrol');await p.keyboard.up('w');await btn('Leave sleigh').click();
 if(await p.evaluate(()=>!!document.fullscreenElement))await btn('Exit full-screen christmas').click();
 await btn('Bring a friend to life').click();
 if(process.env.PROFILE_SCAN_STYLE)await p.addStyleTag({content:await readFile(process.env.PROFILE_SCAN_STYLE,'utf8')});
 const dialogStyle=()=>p.locator('.creator-modal').evaluate(el=>({shadow:getComputedStyle(el).boxShadow,backdrop:getComputedStyle(el.parentElement).backdropFilter,preview:getComputedStyle(el.querySelector('.review-preview')||el).background}));
 const beforeStyle=await dialogStyle();
 if(process.env.PROFILE_SCAN_TRACE)await beginTrace();
 await mark('scan photograph');
 await p.getByLabel('Upload coloured Christmas template').setInputFiles('output/verification/christmas/round-six/santa-photo.jpg');
 await p.getByText('Automatically aligned from all four corner markers.').waitFor();await p.locator('#fish-name').waitFor();await p.locator('.review-preview [data-ready=true] canvas').waitFor();
 await mark('scan ready');await p.waitForTimeout(300);
 if(process.env.PROFILE_SCAN_TRACE)await writeTrace('.trace.json.gz');
 const samples=await p.evaluate(()=>window.samples);
 const windows=Object.entries(samples.steps),report={};
 for(let i=0;i<windows.length-1;i++){const [name,start]=windows[i],end=windows[i+1][1];
  const frames=samples.frames.filter(([t,ms])=>t<end&&t+ms>start).map(x=>x[1]).sort((a,b)=>a-b);
  const calls=samples.calls.filter(c=>c[1]>=start&&c[1]<end);
  report[name]={frames:frames.length,maxFrame:frames.at(-1),p99:frames[Math.ceil(frames.length*.99)-1],calls:Object.fromEntries([...new Set(calls.map(c=>c[0]))].map(key=>[key,{count:calls.filter(c=>c[0]===key).length,maxMs:Math.max(...calls.filter(c=>c[0]===key).map(c=>c[2]))}]))};
 }
 await writeFile(process.argv[2],JSON.stringify({adapter,dialog:{before:beforeStyle,after:await dialogStyle()},report,...samples},null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
