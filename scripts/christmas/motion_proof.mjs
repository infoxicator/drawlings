import {chromium} from '@playwright/test';
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';

const output=path.resolve(process.argv[2]||'output/verification/christmas');
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://localhost:5173');
 await page.getByRole('button',{name:'Christmas',exact:true}).click();
 for(const type of ['reindeer','polarbear','snowyowl']){
  const photo=await page.evaluate(async type=>(await (await import('/tests/fixtures/crayonChristmas.js')).christmasCrayonPhoto(type)).photo,type);
  await page.getByRole('button',{name:'Bring a friend to life'}).click();
  const mimeType=photo.slice(5,photo.indexOf(';')),name=type+' in motion';
  await page.getByLabel('Upload coloured Christmas template').setInputFiles({name:type+'.jpg',mimeType,buffer:Buffer.from(photo.split(',')[1],'base64')});
  await page.getByText('Automatically aligned from all four corner markers.').waitFor();
  await page.locator('#fish-name').fill(name);await page.getByRole('button',{name:'Visit Little North Pole'}).click();
  await page.waitForFunction(name=>window.__littleChristmas?.animals.some(a=>a.f.name===name&&a.texture),name);
  const result=await page.evaluate(async({type,name})=>{
   const {createChristmasScene}=await import('/src/christmasScene.js');
   const saved=window.__littleChristmas.animals.find(a=>a.f.name===name).f;
   const host=document.createElement('div');Object.assign(host.style,{width:'400px',height:'300px',position:'fixed',top:'0',left:'0'});document.body.append(host);
   const engine=createChristmasScene(host,{preview:true}),owl=type==='snowyowl';
   try{
    await engine.setFish([saved]);
    const {animals,camera}=engine.state,a=animals[0],rendered=document.createElement('canvas');
    const label=({polarbear:'Polar bear',snowyowl:'Snowy owl',reindeer:'Reindeer'})[type];
    rendered.width=2400;rendered.height=690;
    const ctx=rendered.getContext('2d');ctx.fillStyle='#eaf0ef';ctx.fillRect(0,0,2400,690);
    const wing=a.joints.find(j=>j.userData.paperPart==='Wing_Near');
    const read=owl?()=>wing.rotation.x:()=>a.bodies[0].morphTargetInfluences[0]-a.bodies[0].morphTargetInfluences[1];
    const phases=owl?[
     ['Raised',v=>v>.36],['Downstroke',v=>v<.14],['Lowered',v=>v<-.08],
     ['Upstroke',v=>v>.09],['Raised',v=>v>.36],['Glide',(v,steady)=>steady>16],
    ]:[
     ['Passing',v=>v>=0],['Stride A',v=>v>.94],['Returning',v=>v<.30],
     ['Opposite step',v=>v<-.45],['Stride B',v=>v<-.94],['Passing',v=>v>=0],
    ];
    const cameraViews=owl?[[.26,1,.28],[.22,-1,.26]]:[[.22,.14,1],[-.22,.14,-1]];
    const metrics=[];const start=performance.now();let previous,steady=0;
    // Align to one complete observed stride. The model continues to animate normally.
    if(!owl)while(read()>-.12){
     if(performance.now()-start>5000)throw Error('Walker did not start a stride: '+type);
     await new Promise(requestAnimationFrame);
    }
    for(const [i,[phase,match]] of phases.entries()){
     for(;;){
      await new Promise(requestAnimationFrame);const value=read();
      steady=owl&&Math.abs(value-.12)<.006&&Math.abs(value-previous)<.002?steady+1:0;previous=value;
      if(match(value,steady)){metrics.push({phase,value,ms:Math.round(performance.now()-start)});break;}
      if(performance.now()-start>35000)throw Error('Motion pose timeout: '+type+' '+phase);
     }
     const pos=camera.position.clone(),rot=camera.quaternion.clone();
     // Render both sides of exactly the same animation frame before yielding.
     for(const [j,v] of cameraViews.entries()){
      camera.position.set(...v).normalize().multiplyScalar(owl?4.6:type==='polarbear'?4.3:3.7);camera.position.y+=1;camera.lookAt(0,1,0);
      engine.state.renderer.render(engine.state.scene,camera);
      ctx.drawImage(engine.state.renderer.domElement,i*400,38+j*325,400,285);
      ctx.fillStyle='#28434a';ctx.font='19px system-ui';ctx.fillText(phase,i*400+12,346+j*325);
     }
     camera.position.copy(pos);camera.quaternion.copy(rot);
    }
    ctx.font='bold 23px system-ui';ctx.fillText(label+' · '+(owl?'upper wings':'near flank'),12,27);ctx.fillText(label+' · '+(owl?'undersides':'mirrored far flank'),12,374);
    return {image:rendered.toDataURL('image/png'),metrics};
   }finally{engine.dispose();host.remove();}
  },{type,name});
  await writeFile(path.join(output,type+'-cycle.png'),Buffer.from(result.image.split(',')[1],'base64'));
  await writeFile(path.join(output,type+'-cycle.json'),JSON.stringify(result.metrics,null,2)+'\n');
 }
}finally{await browser.close();}
