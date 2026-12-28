import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

test('repeated trips through all habitats release sleigh, orbit and audio resources',async({page,browserName},info)=>{
 const total=Math.max(24,Number(process.env.CHRISTMAS_SOAK_CYCLES||24));
 test.setTimeout(Math.max(info.timeout,360000,total*6000));
 await page.addInitScript(()=>{
  // On browsers without DevTools heap counters, sample live registrations on
  // these two long-lived targets as well as Three and Audio resources.
  const registrations={};
  for(const [name,target] of [['window',window],['document',document]]){
   const entries=[];registrations[name]=entries;
   const add=target.addEventListener.bind(target),remove=target.removeEventListener.bind(target);
   const captures=o=>typeof o==='boolean'?o:!!o?.capture;
   target.addEventListener=(type,fn,opts)=>{
    if(fn&&!opts?.once&&!entries.some(e=>e.type===type&&e.fn===fn&&e.capture===captures(opts))){
     const e={type,fn,capture:captures(opts)};entries.push(e);
     opts?.signal?.addEventListener('abort',()=>{const i=entries.indexOf(e);if(i>=0)entries.splice(i,1);},{once:true});
    }
    return add(type,fn,opts);
   };
   target.removeEventListener=(type,fn,opts)=>{
    const i=entries.findIndex(e=>e.type===type&&e.fn===fn&&e.capture===captures(opts));
    if(i>=0)entries.splice(i,1);return remove(type,fn,opts);
   };
  }
  window.readSceneListeners=()=>Object.fromEntries(Object.entries(registrations).map(([k,v])=>[k,v.map(e=>e.type+(e.capture?' capture':'')).sort()]));
  const renderers=new Set(),audio=new Set(),frames=new Set(),released=[];
  const retiredRefs={scenes:[],renderers:[]};
  window.countSurvivors=()=>Object.fromEntries(Object.entries(retiredRefs).map(([k,refs])=>[k,refs.filter(r=>r.deref()).length]));
  const observe=window.__THREE_DEVTOOLS__=new EventTarget();
  observe.addEventListener('observe',({detail:r})=>{
   if(r.isScene)retiredRefs.scenes.push(new WeakRef(r));
   if(!r.isWebGLRenderer)return;
   retiredRefs.renderers.push(new WeakRef(r));
   renderers.add(r);
   const dispose=r.dispose;
   r.dispose=function(){
    const label=r.domElement.getAttribute('aria-label');
    dispose.call(this);
    released.push({label,...r.info.memory});
    renderers.delete(r);
   };
  });
  const raf=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame=cb=>{
   const id=raf(t=>{frames.delete(id);cb(t);});frames.add(id);return id;
  };
  window.cancelAnimationFrame=id=>{frames.delete(id);cancel(id);};
  const connected=new Set();
  const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect;
  AudioNode.prototype.connect=function(...args){
   const result=connect.apply(this,args);connected.add(this);return result;
  };
  AudioNode.prototype.disconnect=function(...args){
   const result=disconnect.apply(this,args);if(!args.length)connected.delete(this);return result;
  };
  const NativeAudio=window.AudioContext;
  window.AudioContext=class extends NativeAudio{
   constructor(...args){super(...args);audio.add(this);}
   async close(){await super.close();audio.delete(this);}
  };
  window.allAudioClosed=()=>audio.size===0;
  window.readLifetimes=()=>({
   renderers:[...renderers].map(r=>({label:r.domElement.getAttribute('aria-label'),...r.info.memory,frame:r.info.render.frame})),
   released:released.splice(0),audio:audio.size,audioNodes:connected.size,raf:frames.size,canvas:document.querySelectorAll('canvas').length
  });
 });
 const cdp=browserName==='chromium'?await page.context().newCDPSession(page):null;
 const button=name=>page.getByRole('button',{name,exact:true});
 await page.goto('/');
 const snapshots=[],cycles=[];
 const started=Date.now();
 async function listeners(expression){
  const {result}=await cdp.send('Runtime.evaluate',{expression,objectGroup:'lifetime-targets'});
  const {listeners}=await cdp.send('DOMDebugger.getEventListeners',{objectId:result.objectId});
  return listeners.map(l=>l.type+(l.useCapture?' capture':'')).sort();
 }
 async function checkpoint(cycle){
  if(!cdp){
   // Firefox's cycle collector can finish after the first requested GC. Give
   // context-loss events and cycle collection separate browser turns.
   await expect.poll(async()=>{
    await page.requestGC();
    return page.evaluate(()=>window.countSurvivors());
   },{timeout:12000,intervals:[80,150,350,600]}).toEqual({scenes:0,renderers:0});
   const snapshot=await page.evaluate(cycle=>({cycle,...window.readSceneListeners(),...window.readLifetimes(),survivors:window.countSurvivors()}),cycle);
   snapshots.push(snapshot);return snapshot;
  }
  // React commits the gallery before passive unmount cleanup. Collect on
  // the same settled gallery on each visit, after both paint and a task turn.
  await expect(button('Print sheet')).toHaveCount(4);
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(done,0)))));
  await cdp.send('HeapProfiler.collectGarbage');
  await page.evaluate(()=>new Promise(done=>setTimeout(done,0)));
  await cdp.send('HeapProfiler.collectGarbage');
  const {usedSize}=await cdp.send('Runtime.getHeapUsage');
  const dom=await cdp.send('Memory.getDOMCounters');
  const snapshot={cycle,elapsedSeconds:(Date.now()-started)/1000,heapBytes:usedSize,dom,window:await listeners('window'),document:await listeners('document'),
   survivors:await page.evaluate(()=>window.countSurvivors()),...(await page.evaluate(()=>window.readLifetimes()))};
  await cdp.send('Runtime.releaseObjectGroup',{objectGroup:'lifetime-targets'});
  if(process.env.CHRISTMAS_SOAK_DETAILS){
   const {detachedNodes}=await cdp.send('DOM.getDetachedDomNodes');
   snapshot.detached=detachedNodes.map(({treeNode,retainedNodeIds})=>({name:treeNode.nodeName,attrs:treeNode.attributes,children:treeNode.childNodeCount,retained:retainedNodeIds.length}));
   snapshot.attached=await page.evaluate(()=>{const walk=document.createTreeWalker(document,NodeFilter.SHOW_ALL);let n=1;while(walk.nextNode())n++;return n;});
  }
  snapshots.push(snapshot);return snapshot;
 }
 for(let i=1;i<=total;i++){
  if(i>1)await button('Aquarium').click();
  await page.waitForFunction(()=>window.__littleOcean?.ready&&window.__littleOcean.reefLoaded&&window.__littleOcean.time>0);
  await button('Zoo').click();
  await page.waitForFunction(()=>window.__littleZoo?.ready&&window.__littleZoo.habitatLoaded&&window.__littleZoo.time>0);
  await button('Christmas').click();
  await page.waitForFunction(()=>window.__littleChristmas?.ready&&window.__littleChristmas.renderer.info.render.frame>0);
  await button('Play winter chimes').click();
  await button('Sleigh patrol').click();await button('Leave sleigh').waitFor();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const during=await page.evaluate(()=>window.readLifetimes());
  await button('Leave sleigh').click();await button('Sleigh patrol').waitFor();
  await page.getByRole('button',{name:'Collection',exact:true}).click();
  await page.locator('.collection-card').nth(i%8).click();
  await page.locator('[role=dialog] [data-ready=true] canvas').waitFor();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const orbit=await page.evaluate(()=>window.readLifetimes());
  if(i%2){
   await page.keyboard.down('Control');await page.keyboard.press('Escape');
   await page.getByRole('dialog').waitFor({state:'hidden'});await page.keyboard.up('Control');
  }else await button('Close friend details').click();
  // Leave the edition with chimes enabled to exercise unmount cleanup, too.
  await button('Aquarium').click();
  await button('Colouring sheets').click();
  await page.waitForFunction(()=>!document.querySelector('canvas'));
  await page.waitForFunction(()=>window.allAudioClosed(),null,{timeout:5000});
  const closed=await page.evaluate(()=>window.readLifetimes());
  cycles.push({i,during,orbit,closed});
  if([2,8,16,total].includes(i)||i%24===0){
   await checkpoint(i);
   await writeFile(info.outputPath('lifetime.json'),JSON.stringify({warmups:2,completedCycles:i,snapshots,cycles},null,2));
  }
 }
 const report={warmups:2,measuredCycles:total-2,snapshots,cycles};
 await writeFile(info.outputPath('lifetime.json'),JSON.stringify(report,null,2));
 const baseline=snapshots[0];
 for(const s of snapshots){
  expect(s.survivors).toEqual({scenes:0,renderers:0});
  expect(s.window).toEqual(baseline.window);expect(s.document).toEqual(baseline.document);
  expect(s).toMatchObject({renderers:[],audio:0,audioNodes:0,raf:0,canvas:0});
 }
 const last=snapshots.at(-1);
 if(cdp){
 expect(last.heapBytes-baseline.heapBytes).toBeLessThan(4*1024*1024);
 expect(last.dom.jsEventListeners-baseline.dom.jsEventListeners).toBeLessThan(12);
 expect(last.dom.nodes-baseline.dom.nodes).toBeLessThan(20);
 }
 for(const {during,orbit,closed} of cycles){
  expect(during.renderers).toHaveLength(1);expect(during.audio).toBe(1);expect(during.audioNodes).toBeGreaterThan(0);
  expect(orbit.renderers).toHaveLength(1);expect(orbit.audioNodes).toBe(0);
  expect(orbit.renderers[0].geometries).toBeGreaterThan(0);
  expect(orbit.renderers[0].textures).toBeGreaterThan(0);
  expect(closed).toMatchObject({renderers:[],canvas:0,raf:0,audio:0,audioNodes:0});
  const disposed=[...during.released,...orbit.released,...closed.released];
  // Five renderers per cycle: Aquarium, Zoo, Christmas scene, Christmas preview,
  // and Aquarium again when returning to Aquarium before opening Colouring sheets.
  expect(disposed).toHaveLength(5);
  for(const renderer of disposed)expect(renderer).toMatchObject({geometries:0,textures:0});
 }
});
