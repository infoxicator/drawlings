import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const [prefix]=process.argv.slice(2),native=process.env.PROFILE_HARDWARE==='1';
const browser=await chromium.launch({channel:'chrome',args:native?['--enable-webgl']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
let referenceBrowser;
try{
 // An optional independent process measures the display schedule during a
 // shared-host diagnostic. It never changes the budgets applied to the game.
 let reference;
 if(process.env.TRACE_REFERENCE){
  referenceBrowser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
  reference=await referenceBrowser.newPage({viewport:{width:160,height:90}});
  await reference.setContent('<canvas width="100" height="50"></canvas>');
  await reference.evaluate(()=>{
   const ctx=document.querySelector('canvas').getContext('2d');window.referenceFrames=[];
   let last,i=0;const tick=t=>{
    if(last)referenceFrames.push({start:performance.timeOrigin+last,ms:t-last});
    ctx.fillStyle=i++%2?'#eee':'#fff';ctx.fillRect(2,2,2,2);last=t;requestAnimationFrame(tick);
   };requestAnimationFrame(tick);
  });
 }
 const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader/i.test(m.text()))errors.push(m.text());});
 if(process.env.TRACE_PRESENTATION)await page.addInitScript(mode=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,opts,...rest){
   if(kind==='webgl2'&&opts)opts={...opts,desynchronized:mode==='desync',preserveDrawingBuffer:mode==='retained'};
   return original.call(this,kind,opts,...rest);
  };
 },process.env.TRACE_PRESENTATION);
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 // Count real scene submissions independently of the browser's RAF delivery.
 await page.addInitScript(()=>{
  const events=window.__THREE_DEVTOOLS__??=new EventTarget();
  events.addEventListener('observe',({detail:renderer})=>{
   if(renderer.isWebGLRenderer)window.tracedChristmasRenderer=renderer;
  });
 });
 if(process.env.TRACE_INIT)await page.addInitScript({path:process.env.TRACE_INIT});
 if(process.env.TRACE_SCALE)await page.addInitScript(scale=>{
  const events=window.__THREE_DEVTOOLS__??=new EventTarget();
  events.addEventListener('observe',({detail:r})=>{
   if(!r.isWebGLRenderer)return;
   const resize=r.setDrawingBufferSize;
   r.setDrawingBufferSize=function(w,h,pixelRatio){return resize.call(r,Math.round(w*scale),Math.round(h*scale),pixelRatio);};
  });
 },Number(process.env.TRACE_SCALE));
 if(process.env.TRACE_NO_DRAW)await page.addInitScript(()=>{
  const gl=WebGL2RenderingContext.prototype;
  for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
   const draw=gl[k];gl[k]=function(...args){if(!window.flightTrace?.boarded)return Reflect.apply(draw,this,args);};
  }
 });
 if(process.env.TRACE_FILTER_DRAW)await page.addInitScript((filter)=>{
  window.__THREE_DEVTOOLS__??=new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe',({detail:r})=>{
   if(!r.isWebGLRenderer)return;
   const original=r.renderBufferDirect,seen=new Map();
   r.renderBufferDirect=function(camera,scene,geometry,material,object){
    let first=seen.get(object);
    if(!first){
     let parent=object,names=[];
     while(parent){if(parent.name)names.push(parent.name);parent=parent.parent;}
     first={path:names.join('/'),appeared:performance.now()};seen.set(object,first);
     if(window.flightTrace?.boarded)(window.flightTrace.newDraws??=[]).push(first);
    }
    if(window.flightTrace?.boarded&&filter!=='observe'&&new RegExp(filter).test(first.path))return;
    return Reflect.apply(original,this,arguments);
   };
  });
 },process.env.TRACE_FILTER_DRAW);
 if(process.env.TRACE_GPU_DRAWS)await page.addInitScript(()=>{
  window.__THREE_DEVTOOLS__??=new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe',({detail:r})=>{
   if(!r.isWebGLRenderer)return;
   const original=r.renderBufferDirect,gl=r.getContext(),pixel=new Uint8Array(4),seen=new Set();
   r.renderBufferDirect=function(camera,scene,geometry,material,object,group){
    const result=Reflect.apply(original,this,arguments),trace=window.flightTrace,wasSeen=seen.has(object.id);
    seen.add(object.id);
    if(trace?.keydown&&performance.now()-trace.keydown<800){
     const start=performance.now();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     const ms=performance.now()-start;
     if(ms>7||!wasSeen)(trace.draws??=[]).push({start,ms,wasSeen,name:object.name,parent:object.parent?.name,geometry:geometry.type,material:material.type,faces:geometry.index?.count});
    }
    return result;
   };
  });
 });
 await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5178');
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.evaluate(()=>{
  document.addEventListener('click',e=>{
   const name=e.target.closest('button')?.textContent.trim();
   if(name==='Christmas')performance.mark('enter-village');
   if(name==='Sleigh patrol')performance.mark('board-click');
  },true);
  let prepared=false;
  const observer=new MutationObserver(()=>{
   const ready=!!document.querySelector('[data-sleigh-ready=true]');
   if(ready&&!prepared)performance.mark('sleigh-prepared');
   prepared=ready;
   if(document.querySelector('[data-ready=true][data-animal-count="8"]')&&!performance.getEntriesByName('village-ready').length)performance.mark('village-ready');
  });observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-ready','data-animal-count','data-sleigh-ready']});
 });
 const village=async()=>{
  await button('Christmas').click();await page.locator('[data-ready=true][data-animal-count="8"]').waitFor();
  if(!process.env.TRACE_INLINE&&!process.env.TRACE_RUSH)await button('Enter full-screen christmas').click();
 };
 if(!process.env.TRACE_RUSH)await village();
 if(process.env.TRACE_STYLE){
  const {readFile}=await import('node:fs/promises');
  await page.addStyleTag({content:await readFile(process.env.TRACE_STYLE,'utf8')});
 }
 const immediate=process.env.TRACE_IMMEDIATE==='1';
 if(immediate)await page.exposeBinding('pressForwardAtBoarding',()=>cdp.send('Input.dispatchKeyEvent',{
  type:'keyDown',key:'w',code:'KeyW',windowsVirtualKeyCode:87
 }));
 await page.evaluate(()=>{
  const gl=WebGL2RenderingContext.prototype;
  const events=[],frames=[];window.flightTrace={events,frames};
  document.addEventListener('keydown',e=>{
   if(e.key!=='w'||window.flightTrace.keydown)return;
   window.flightTrace.keydown=performance.now();window.flightTrace.keyTarget=e.target.tagName;
   if(window.pressForwardAtBoarding){window.flightTrace.input=window.flightTrace.keydown;performance.mark('pilot-forward');}
  },{capture:true});
  for(const key of ['compileShader','linkProgram','bufferData','texImage2D','texSubImage2D','texImage3D','generateMipmap','getProgramParameter']){
   const fn=gl[key];gl[key]=function(...args){
    const start=performance.now(),value=Reflect.apply(fn,this,args);
    events.push({key,start,ms:performance.now()-start});return value;
   };
  }
  const observed=[];window.flightTrace.rewards=observed;
  new MutationObserver(records=>{
   const scores=new Set();
   for(const record of records){
    if(record.type==='attributes'&&record.target.matches('.sleigh-score.coin-points,.sleigh-score.gate-points'))scores.add(record.target);
    for(const node of record.addedNodes)if(node.nodeType===1&&node.matches('.pickup-origin'))scores.add(node);
   }
   for(const score of scores)observed.push({t:performance.now(),kind:score.className});
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
  const observer=new MutationObserver(()=>{
   if(!document.querySelector('.patrol:not([inert]):not(.preflight) button[aria-label="Leave sleigh"]'))return;
   observer.disconnect();window.flightTrace.boarded=performance.now();performance.mark('sleigh-boarded');void window.pressForwardAtBoarding?.();
  });
  observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-label','inert','class']});
  let last,previousFrame,lastPaint;
  const paints=window.flightTrace.paints=[];
  const tick=t=>{
   if(last)frames.push({start:last,ms:t-last});last=t;
   const renderer=window.tracedChristmasRenderer;
   const frame=renderer?.domElement.winterPresentedFrame??renderer?.info.render.frame;
   if(frame!==undefined&&frame!==previousFrame){
    if(lastPaint)paints.push({start:lastPaint,ms:t-lastPaint});
    lastPaint=t;previousFrame=frame;
   }
   requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
 });
 const record=process.env.TRACE_TIMING_ONLY!=='1',chunks=[];
 cdp.on('Tracing.dataCollected',({value})=>chunks.push(...value));
 if(record)await cdp.send('Tracing.start',{categories:'devtools.timeline,v8,blink.user_timing,gpu,cc,disabled-by-default-devtools.timeline.frame'+(process.env.TRACE_COMMANDS?',gpu.angle,disabled-by-default-gpu.service,disabled-by-default-gpu.device,disabled-by-default-gpu.debug':''),transferMode:'ReportEvents'});
 if(process.env.PROFILE_STACKS){
  const sys=await browser.newBrowserCDPSession();
  const gpu=(await sys.send('SystemInfo.getProcessInfo')).processInfo.find(p=>p.type==='GPU');
  const {spawn}=await import('node:child_process');
  if(!gpu)throw Error('GPU process unavailable');
  spawn('/usr/bin/sample',[String(gpu.id),'6','4','-file',prefix+'.stacks.txt'],{stdio:'ignore'});
 }
 if(process.env.TRACE_RUSH)await village();
 await button('Sleigh patrol').click();await button('Leave sleigh').waitFor();
 if(process.env.TRACE_PARKED)await page.waitForTimeout(6000);
 if(immediate)await page.waitForFunction(()=>window.flightTrace.input);
 else{
  await page.getByLabel('Interactive 3D North Pole').focus();await page.keyboard.down('w');
  await page.evaluate(()=>{window.flightTrace.input=performance.now();performance.mark('pilot-forward');});
 }
 await page.waitForTimeout(10300);await page.keyboard.up('w');
 const result=await page.evaluate(()=>{
  const gl=document.querySelector('canvas').getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info');
  return {...window.flightTrace,timeOrigin:performance.timeOrigin,stars:Number(document.querySelector('.wallet b')?.textContent),adapter:gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
   marks:Object.fromEntries(performance.getEntriesByType('mark').map(m=>[m.name,m.startTime]))};
 });
 if(reference){
  result.referenceFrames=await reference.evaluate(()=>window.referenceFrames);
  const start=result.timeOrigin+result.boarded-100;
  result.referenceFrames=result.referenceFrames.filter(f=>f.start+f.ms>=start);
 }
 if(record){
  const end=new Promise(r=>cdp.once('Tracing.tracingComplete',r));
  await cdp.send('Tracing.end');await end;
  await writeFile(prefix+'.trace.json.gz',gzipSync(JSON.stringify({traceEvents:chunks})));
 }
 for(const key of ['boarded','input'])if(!Number.isFinite(result[key]))throw Error('Missing timestamp: '+key);
 await writeFile(prefix+'.json',JSON.stringify(result));
 if(errors.length)throw Error(errors.join('\n'));
 if(result.keyTarget!=='CANVAS'||!(result.stars>0))throw Error('The trusted key did not fly the sleigh through its first rewards');
 const frames=result.frames.filter(f=>f.start>=result.input&&f.start<result.input+10000).map(f=>f.ms).sort((a,b)=>a-b);
 console.log(result.adapter,frames.length,'p99',frames[Math.ceil(frames.length*.99)-1],'max',frames.at(-1));
}finally{await referenceBrowser?.close();await browser.close();}
