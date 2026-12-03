import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';

const [output]=process.argv.slice(2);
const hardware=process.env.PROFILE_HARDWARE==='1';
const seconds=Number(process.env.PROFILE_SECONDS||0),mobile=process.env.PROFILE_MOBILE==='1';
const viewport=mobile?{width:390,height:844}:{width:1920,height:1080};
const dpr=mobile?3:1,cpuThrottle=Number(process.env.PROFILE_CPU||4);
const anonymous=process.env.PROFILE_ANONYMOUS==='1';
const browser=await chromium.launch({channel:'chrome',args:hardware?['--enable-webgl']:
 ['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
 const page=await browser.newPage({viewport,deviceScaleFactor:dpr,isMobile:mobile,hasTouch:mobile});
 if(anonymous)await page.addInitScript(()=>{
  // Equivalent to a browser withholding the unmasked vendor on the 1px
  // capability probe. Leave timing, workload and the measurement canvas intact.
  const original=WebGL2RenderingContext.prototype.getExtension;
  WebGL2RenderingContext.prototype.getExtension=function(name){
   if(this.canvas.width===1&&this.canvas.height===1&&name==='WEBGL_debug_renderer_info')return null;
   return original.call(this,name);
  };
 });
 await page.addInitScript(()=>{
  const devtools=window.__THREE_DEVTOOLS__=new EventTarget();
  window.retiredRenderers=[];window.tierChanges=[];
  new MutationObserver(records=>{
   for(const r of records)if(r.attributeName==='data-winter-quality')window.tierChanges.push({time:performance.now(),tier:r.target.dataset.winterQuality});
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-winter-quality']});
  devtools.addEventListener('observe',({detail:r})=>{
   if(!r.isWebGLRenderer)return;
   const dispose=r.dispose;
   r.dispose=function(){
    dispose.call(this);window.retiredRenderers.push({label:r.domElement.getAttribute('aria-label'),...r.info.memory});
   };
  });
 });
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/WebGL|shader|framebuffer/i.test(m.text()))errors.push(m.text());});
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuThrottle});
 await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5178');
 const button=name=>page.getByRole('button',{name,exact:true});
 await button('Christmas').click();
 const habitat=page.getByLabel('Interactive 3D North Pole');
 await page.locator('[data-ready=true][data-animal-count="8"] canvas').waitFor();
 await button('Enter full-screen christmas').click();
 if(anonymous)await page.locator('[data-winter-quality="2"] canvas').waitFor({timeout:100000});
 const samples=[];
 const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:1}]:[]});
 const chunks=[];cdp.on('Tracing.dataCollected',({value})=>chunks.push(...value));
 for(const mode of ['village','sleigh','orbit']){
  let canvas=habitat;
  if(mode==='sleigh'){
   if(process.env.PROFILE_FLIGHT_TRACE)await cdp.send('Tracing.start',{categories:'devtools.timeline,blink.user_timing,gpu,cc,gpu.angle',transferMode:'ReportEvents'});
   await button('Sleigh patrol').click();await button('Leave sleigh').waitFor();
   if(mobile){
    const b=await page.getByRole('button',{name:/Steer sleigh/}).boundingBox();
    await touch('touchStart',{x:b.x+b.width*.5,y:b.y+b.height*.16});
   }else{await canvas.focus();await page.keyboard.down('w');}
  }
  if(mode==='orbit'){
   await button('Leave sleigh').click();
   if(await page.evaluate(()=>!!document.fullscreenElement))await button('Exit full-screen christmas').click();
   await page.getByRole('button',{name:'Collection',exact:true}).click();
   await page.locator('.collection-card').first().click();
   canvas=page.locator('[role=dialog] [data-ready=true] canvas');await canvas.waitFor();
   const b=await canvas.boundingBox();
   if(mobile){
    await touch('touchStart',{x:b.x+b.width*.45,y:b.y+b.height*.5});
    await touch('touchMove',{x:b.x+b.width*.75,y:b.y+b.height*.5});await touch('touchEnd');
   }else{await page.mouse.move(b.x+b.width*.45,b.y+b.height*.5);await page.mouse.down();
   await page.mouse.move(b.x+b.width*.75,b.y+b.height*.5,{steps:9});await page.mouse.up();}
  }
  const result=await canvas.evaluate(async(canvas,seconds)=>{
   const gl=canvas.getContext('webgl2'),debug=gl.getExtension('WEBGL_debug_renderer_info');
   const adapter=debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL);
   let calls=0,faces=0;
   const original=new Map();
   for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){
    const fn=gl[key];original.set(key,fn);gl[key]=function(...args){
     calls++;if(args[0]===gl.TRIANGLES)faces+=(key.startsWith('drawElements')?args[1]:args[2])*(key.endsWith('Instanced')?args.at(-1):1)/3;
     return Reflect.apply(fn,this,args);
    };
   }
   performance.mark('profile-window');
   const frames=[];let previous,start;
   try{
    for(let i=0;;i++){
     const now=await new Promise(requestAnimationFrame);
     start??=now;
     if(seconds?now-start>1000:i>=32)frames.push({start:previous,ms:now-previous,calls,faces});
     previous=now;calls=faces=0;
     if(seconds?now-start>1000+seconds*1000:i===111)break;
    }
   }finally{for(const [key,fn] of original)gl[key]=fn;}
   const quantile=(key,q)=>frames.map(f=>f[key]).sort((a,b)=>a-b)[Math.ceil(frames.length*q)-1];
   if(!quantile('calls',.5))throw Error('No scene frames rendered');
   return {windowMark:performance.getEntriesByName('profile-window').at(-1).startTime,firstRAF:start,adapter,antialias:gl.getContextAttributes().antialias,tier:Number(canvas.parentElement.dataset.winterQuality),maxMs:quantile('ms',1),buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],samples:frames.length,
    fps:1000*frames.length/frames.reduce((sum,f)=>sum+f.ms,0),p50Ms:quantile('ms',.5),p95Ms:quantile('ms',.95),p99Ms:quantile('ms',.99),
    drawCalls:quantile('calls',.5),triangles:Math.round(quantile('faces',.5)),frames};
  },seconds);
  if(!hardware&&!/SwiftShader/i.test(result.adapter))throw Error('Software GL required: '+result.adapter);
  if(mode==='sleigh'){
   if(mobile)await touch('touchEnd');else await page.keyboard.up('w');
   const requested=await page.evaluate(()=>performance.getEntriesByType('resource')
    .map(item=>new URL(item.name).pathname).filter(path=>path.startsWith('/models/santa-sleigh')));
   const expected=hardware?'/models/santa-sleigh.glb':'/models/santa-sleigh-compact.glb';
   if(requested.length!==1||requested[0]!==expected)throw Error('Vehicle asset selection: '+requested.join(','));
   result.vehicle=requested[0];
   if(process.env.PROFILE_FLIGHT_TRACE){
    const complete=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve));
    await cdp.send('Tracing.end');await complete;
    await writeFile(output.replace(/\.json$/,'.trace.json.gz'),gzipSync(JSON.stringify({traceEvents:chunks})));
   }
  }
  if(errors.length)throw Error(errors.join('\n'));
  samples.push({mode,...result});console.log(mode,result.fps,result.p95Ms,result.triangles);

  await canvas.screenshot({path:output.replace(/\.json$/,'-'+mode+'.png')});
  if(mobile||cpuThrottle===6)await page.screenshot({path:output.replace(/\.json$/,'-'+mode+'-controls.png')});
 }
 await button('Close friend details').click();
 const retired=await page.evaluate(()=>window.retiredRenderers);
 if(retired.some(r=>r.geometries||r.textures))throw Error('Unreleased renderer resources: '+JSON.stringify(retired));
 await writeFile(output,JSON.stringify({chrome:browser.version(),viewport:[viewport.width,viewport.height],dpr,cpuThrottle,anonymous,seconds,samples,retired,tierChanges:await page.evaluate(()=>window.tierChanges)},null,2)+'\n');
}finally{await browser.close();}
