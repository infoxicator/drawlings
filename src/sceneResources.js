import {LIGHT_PIXELS,lightGraphics} from './device.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

function disposeModel(scene){
 const geometries=new Set(),materials=new Set(),textures=new Set(),images=new Set(),skeletons=new Set();
 scene.traverse(object=>{
  if(object.geometry)geometries.add(object.geometry);
  if(object.material)for(const material of [object.material].flat())materials.add(material);
  if(object.skeleton)skeletons.add(object.skeleton);
 });
 for(const material of materials){
  for(const value of Object.values(material))if(value?.isTexture)textures.add(value);
  material.dispose();
 }
 for(const texture of textures){
  if(texture.image?.close)images.add(texture.image);
  texture.dispose();
 }
 for(const image of images)image.close();
 for(const geometry of geometries)geometry.dispose();
 for(const skeleton of skeletons)skeleton.dispose();
}

// Keep decoded models only while this renderer has a live or pending user of
// them. The browser can cache the GLB response independently of its WebGL data.
export function createModelCache(){
 const loader=new GLTFLoader(),models=new Map();
 return function retainModel(url,prepare){
  let entry=models.get(url);
  if(!entry){
   const model={users:0,scene:null};
   model.promise=loader.loadAsync(url).then(({scene})=>{
    try{if(model.users){prepare?.(scene);model.scene=scene;}else disposeModel(scene);return scene;}
    catch(error){disposeModel(scene);throw error;}
   });
   entry=model;models.set(url,entry);
  }
  entry.users++;
  return {
   model:entry.promise,
   release(){
    if(--entry.users!==0)return;
    models.delete(url);
    if(entry.scene)disposeModel(entry.scene);
   }
  };
 };
}

export function sizeRenderer(renderer,width,height,pixelBudget=1500000){
 // Cap both high-DPI scaling and the total backing buffer on large displays.
 if(lightGraphics())pixelBudget=Math.min(pixelBudget,LIGHT_PIXELS);
 const ratio=Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(pixelBudget/(width*height)));
 renderer.setDrawingBufferSize(width,height,ratio);
}

// Drawing a new material waits for its shaders to build, and a ride needs over a
// dozen at once. Build them a few at a time in the background before it is drawn.
export async function prepareShaders(renderer,root,camera,isCurrent,{scene=root,limit=10000}={}){
 const {programs}=renderer.info,deadline=performance.now()+limit,objects=[];
 root.traverse(object=>{if(object.material)objects.push(object);});
 for(const object of objects){
  if(!isCurrent())return;
  renderer.compile(object,camera,scene);
  while(isCurrent()&&performance.now()<deadline&&programs.some(program=>!program.isReady()))
   await new Promise(resolve=>setTimeout(resolve,8));
 }
}

// The first drawing of a mesh sends its geometry and pictures to the graphics
// chip. A whole world at once can stall a console long enough for its browser to
// give up on 3D, so new meshes join the picture a few megabytes per frame.
export function createReveal(budget=4e6){
 const queue=[],sent=new WeakSet();
 function cost(mesh,commit=true){
  let bytes=0;
  const {attributes,morphAttributes,index}=mesh.geometry;
  for(const part of [...Object.values(attributes),...Object.values(morphAttributes).flat(),index]){
   const array=part?.array??part?.data?.array;
   if(array&&!sent.has(array)){if(commit)sent.add(array);bytes+=array.byteLength;}
  }
  for(const material of [mesh.material].flat())for(const value of Object.values(material)){
   const image=value?.isTexture&&value.image;
   if(image?.width&&!sent.has(image)){if(commit)sent.add(image);bytes+=image.width*image.height*16/3;}
  }
  return bytes;
 }
 return {
  get waiting(){return queue.length>0;},
  add(root){
   root.traverse(mesh=>{
    if(!mesh.geometry||!mesh.material)return;
    queue.push({mesh,mask:mesh.layers.mask});mesh.layers.disableAll();
   });
  },
  // Returns true on the frame that completes the picture.
  step(){
   if(!queue.length)return false;
   for(let bytes=0;queue.length;){
    const next=cost(queue[0].mesh,false);
    if(bytes>0&&bytes+next>budget)break;
    const {mesh,mask}=queue.shift();
    mesh.layers.mask=mask;bytes+=cost(mesh,true);
   }
   return !queue.length;
  }
 };
}

// A failed or superseded batch leaves the current residents intact and
// releases everything built for that batch, including late completions.
export async function reconcileResidents(list,current,{record,matches,build,dispose,isCurrent,commit,concurrency=Infinity}){
 const previous=new Map(current.map(resident=>[record(resident).id,resident]));
 const created=[],results=new Array(list.length);
 let cursor=0;
 async function worker(){
  while(cursor<list.length){
   const index=cursor++;
   if(!isCurrent())return;
   const item=list[index],prior=previous.get(item.id);
   if(prior&&matches(record(prior),item)){results[index]={status:'fulfilled',value:prior};continue;}
   try{
    const resident=await build(item,index,prior);
    if(resident)created.push(resident);
    results[index]={status:'fulfilled',value:resident};
   }catch(reason){results[index]={status:'rejected',reason};}
  }
 }
 await Promise.all(Array.from({length:Math.min(list.length,concurrency)},worker));
 const failure=results.find(result=>result?.status==='rejected');
 if(!isCurrent()||failure){
  created.forEach(dispose);
  if(failure&&isCurrent())throw failure.reason;
  return;
 }
 const next=results.map(result=>result.value),retained=new Set(next);
 for(const resident of current)if(!retained.has(resident))dispose(resident);
 commit(next);
}

// Resizing the WebGL drawing buffer during ResizeObserver delivery can trigger
// a second layout in WebKit. Apply the latest host bounds on the next frame.
export function observeSceneSize(host,resize){
 let frame=null;
 let width,height,ratio;
 function applySize(){
  const bounds=host.getBoundingClientRect(),pixelRatio=window.devicePixelRatio;
  if(bounds.width===width&&bounds.height===height&&pixelRatio===ratio)return;
  width=bounds.width;height=bounds.height;ratio=pixelRatio;resize();
 }
 const observer=new ResizeObserver(()=>{
  if(frame===null)frame=requestAnimationFrame(()=>{frame=null;applySize();});
 });
 observer.observe(host);applySize();
 return {disconnect(){observer.disconnect();if(frame!==null)cancelAnimationFrame(frame);}};
}
