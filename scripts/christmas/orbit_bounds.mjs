import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
// Sample the actual animated meshes and verify that an arbitrary rotation of
// their enclosing sphere fits the inspector at its initial zoom.
const params=process.argv.slice(2);
const b=await chromium.launch({channel:'chrome'});
try{
 const page=await b.newPage();await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5173');
 const result=await page.evaluate(async()=>{
  const {createChristmasScene}=await import('/src/christmasScene.js');
  const types=['santa','reindeer','snowman','elf','penguin','polarbear','gingerbread','snowyowl'];
  const host=document.createElement('div');host.style.cssText='position:fixed;width:160px;height:90px;left:0;top:0;opacity:0;pointer-events:none';document.body.append(host);
  const engine=createChristmasScene(host,{preview:true}),radii=Object.fromEntries(types.map(t=>[t,0]));
  try{
   await engine.setFish(types.map(type=>({id:type,type})));
   const target=engine.state.camera.position.clone().set(0,.99,0),v=target.clone();
   let count=0;
   for(let i=0;i<100;i++){
    await new Promise(r=>setTimeout(r,100));
    for(const a of engine.state.animals){
     a.model.updateWorldMatrix(true,true);
     a.model.traverse(o=>{
      if(!o.isMesh)return;
      for(let j=0;j<o.geometry.attributes.position.count;j++){
       o.getVertexPosition(j,v).applyMatrix4(o.matrixWorld);
       radii[a.f.type]=Math.max(radii[a.f.type],v.distanceTo(target));
      }
     });
    }
    count++;
   }
   const cameras={};
   for(const type of types){
    await engine.setFish([{id:type,type}]);
    const minimum=radii[type]/Math.sin(engine.state.camera.fov*Math.PI/360);
    const distance=engine.state.camera.position.distanceTo(target);
    if(distance<minimum)throw Error(type+' needs '+minimum.toFixed(3)+' camera units, has '+distance.toFixed(3));
    cameras[type]={radius:radii[type],minimumDistance:minimum,distance};
   }
   return {posesPerFriend:count,target:target.toArray(),verticalFov:engine.state.camera.fov,cameras};
  }finally{engine.dispose();host.remove();}
 });
 await writeFile(params[0]||'output/verification/christmas/round-eight/browsers/animated-orbit-bounds.json',JSON.stringify(result,null,2)+'\n');console.table(result.cameras);
}finally{await b.close();}
