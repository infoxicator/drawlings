import {test,expect} from '@playwright/test';

const oceanReady=()=>window.__littleOcean?.ready&&window.__littleOcean.reefLoaded&&window.__littleOcean.time>0;
const zooReady=()=>window.__littleZoo?.ready&&window.__littleZoo.habitatLoaded&&window.__littleZoo.time>0;

async function oceanMemory(page){
 return page.evaluate(async()=>{
  const state=window.__littleOcean;
  // Wait for a completed render after the surface transition and canvas resize.
  for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);
  return {...state.renderer.info.memory};
 });
}

test('repeated dives release their meshes and textures when surfacing',async({page})=>{
 await page.goto('/');
 await page.waitForFunction(oceanReady);
 const launch=page.getByRole('button',{name:'Submarine dive'}),surface=page.getByRole('button',{name:'Surface'});
 const baseline=await oceanMemory(page);
 let previous;
 for(let trip=0;trip<3;trip++){
  await launch.click();
  await expect(surface).toBeVisible();
  const during=await oceanMemory(page);
  expect(during.geometries).toBeGreaterThan(baseline.geometries);
  expect(during.textures).toBeGreaterThan(baseline.textures);
  await surface.click();
  await expect(launch).toBeVisible();
  const surfaced=await oceanMemory(page);
  expect(surfaced.geometries).toBeLessThan(during.geometries);
  expect(surfaced.textures).toBeLessThan(during.textures);
  if(previous)expect(surfaced).toEqual(previous);
  previous=surfaced;
 }
});

test('paused scenes stop drawing and navigation releases their WebGL contexts',async({page})=>{
 await page.goto('/');
 for(const {kind,ready,pause,play,go,destination} of [
  {kind:'Ocean',ready:oceanReady,pause:'Pause aquarium',play:'Play aquarium',go:'Zoo',destination:'Zoo'},
  {kind:'Zoo',ready:zooReady,pause:'Pause zoo',play:'Play zoo',go:'Aquarium',destination:'Ocean'}
 ]){
  await page.waitForFunction(ready);
  await page.getByRole('button',{name:pause,exact:true}).click();
  await page.waitForFunction(kind=>window['__little'+kind].paused,kind);
  const evidence=await page.evaluate(async kind=>{
   const state=window['__little'+kind];
   window.previousContext=state.renderer.getContext();
   await new Promise(requestAnimationFrame);
   const frame=state.renderer.info.render.frame,time=state.time;
   for(let i=0;i<8;i++)await new Promise(requestAnimationFrame);
   return {frame,stateFrame:state.renderer.info.render.frame,time,stateTime:state.time};
  },kind);
  expect(evidence.stateFrame).toBe(evidence.frame);
  expect(evidence.stateTime).toBe(evidence.time);
  await page.getByRole('button',{name:play,exact:true}).click();
  await page.waitForFunction(({kind,time})=>window['__little'+kind].time>time,{kind,time:evidence.time});
  await page.getByRole('button',{name:go,exact:true}).click();
  await page.waitForFunction(kind=>!window['__little'+kind]&&window.previousContext.isContextLost(),kind);
  await page.waitForFunction(destination==='Zoo'?zooReady:oceanReady);
 }
});

test('resident updates retain existing rigs and dispose removed or cancelled work',async({page})=>{
 await page.goto('/');
 await page.waitForFunction(oceanReady);
 const results=await page.evaluate(async()=>{
  const [{createOcean},{createZoo},{ALL_TYPES:TYPES}]=await Promise.all([
   import('/src/Aquarium.jsx'),import('/src/Zoo.jsx'),import('/src/fish.js')
  ]);
  const host=document.createElement('div');host.style.cssText='position:fixed;width:320px;height:240px';document.body.append(host);
  const results=[];
  try{
   for(const {create,list,key} of [
    {create:createOcean,list:[{id:'one',type:'tropical',name:'One'},{id:'two',type:'puffer',name:'Two'}],key:'fishObjects'},
    {create:createZoo,list:[{id:'one',type:'lion',modelVersion:TYPES.lion.modelVersion},{id:'two',type:'eagle',modelVersion:TYPES.eagle.modelVersion}],key:'animals'}
   ]){
    const errors=[],engine=create(host,{preview:true,onError:e=>errors.push(e)});
    try{
     await engine.setFish(list.slice(0,1));
     const first=engine.state[key][0];
     await engine.setFish(list.map(item=>({...item})));
     const reused=first===engine.state[key][0];
     const second=engine.state[key][1],geometries=new Set();
     second.model.traverse(o=>{if(o.geometry)geometries.add(o.geometry);});
     let removed=0;
     for(const geometry of geometries)geometry.addEventListener('dispose',()=>removed++);
     await engine.setFish(list.slice(0,1));
     const stale=engine.setFish([list[0],{...list[1],artwork:'data:image/png;base64,invalid'}]);
     await engine.setFish(list.slice(0,1));
     await stale;
     const retained=engine.state[key].length===1&&engine.state[key][0]===first;
     results.push({reused,retained,disposedAll:removed===geometries.size,errors:errors.length});
    }finally{engine.dispose();}
   }
   return results;
  }finally{host.remove();}
 });
 expect(results).toEqual(Array.from({length:2},()=>({reused:true,retained:true,disposedAll:true,errors:0})));
});
