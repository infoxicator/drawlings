import {test,expect} from '@playwright/test';

test('a coloured animal previews, walks into the meadow, and keeps its artwork in close-up',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Zoo',exact:true}).click();
 await page.getByRole('button',{name:'Bring an animal to life'}).click();
 await page.getByRole('button',{name:'Draw on screen'}).click();
 await page.locator('.type-card').filter({hasText:'Zebra'}).click();
 await page.getByRole('button',{name:'Start colouring'}).click();
 const sheet=page.getByLabel('Draw colours and handwriting on your animal');
 const box=await sheet.boundingBox();
 await page.mouse.move(box.x+box.width*.38,box.y+box.height*.5);
 await page.mouse.down();
 await page.mouse.move(box.x+box.width*.52,box.y+box.height*.49,{steps:10});
 await page.mouse.up();
 await page.getByRole('button',{name:'See my animal in 3D'}).click();
 await expect(page.locator('.review-preview [data-ready="true"]')).toBeVisible();
 await page.locator('#fish-name').fill('Pencil Zebra');
 await page.getByRole('button',{name:'Let my animal explore'}).click();
 await expect.poll(()=>page.evaluate(()=>{
  const a=window.__littleZoo?.animals.find(a=>a.f.name==='Pencil Zebra');
  if(!a)return false;
  const painted=[];
  a.model.traverse(o=>{if(o.isMesh&&o.name.startsWith('Paint_'))painted.push(o);});
  return painted.length>0&&painted.every(o=>o.material.map===a.texture&&a.texture.channel===2&&o.geometry.hasAttribute('uv2'));
 })).toBe(true);
 await page.getByRole('button',{name:'Collection',exact:true}).click();
 await page.getByRole('button',{name:/Pencil Zebra/}).click();
 await expect(page.locator('.detail-preview [data-ready="true"]')).toBeVisible();
});

test('printed faces have single contours and the butterfly spots stay inside the wings',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {SHEET}=await import('/src/templateMarkers.js');
  const {ALL_TYPES,toPaper}=await import('/src/fish.js');
  // Count separate ink strokes on vertical slices through the actual print.
  // These locations cross the smile and jaw, muzzle rim, forehead, and ruff.
  const slices={lion:[815,293,360],buffalo:[865,300,360],pangolin:[914,412,445],eagle:[580,195,355]};
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=640;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),crossings={};
  for(const [type,[x,y,end]] of Object.entries(slices)){
   const image=new Image();image.src='/templates/'+type+'.svg';await image.decode();
   ctx.drawImage(image,-SHEET.x,-SHEET.y);
   const pixels=ctx.getImageData(x,y,1,end-y).data;
   let count=0,wasInk=false;
   for(let i=0;i<pixels.length;i+=4){
    const ink=Math.max(pixels[i],pixels[i+1],pixels[i+2])<170;
    if(ink&&!wasInk)count++;
    wasInk=ink;
   }
   crossings[type]=count;
  }
  const parts=ALL_TYPES.butterfly.parts;
  const insetSpots=[['Wing_Left','Pattern_02'],['Wing_Right','Pattern_05']].map(([wing,spot])=>{
   const path=new Path2D();
   parts.find(p=>p.name===wing).points.forEach((point,i)=>path[i?'lineTo':'moveTo'](...toPaper(point)));
   path.closePath();ctx.lineWidth=20;
   return parts.find(p=>p.name===spot).points.every(point=>{
    const [x,y]=toPaper(point);
    return ctx.isPointInPath(path,x,y)&&!ctx.isPointInStroke(path,x,y);
   });
  });
  return {crossings,insetSpots};
 });
 expect(result.crossings).toEqual({lion:2,buffalo:2,pangolin:1,eagle:2});
 expect(result.insetSpots).toEqual([true,true]);
});

test('the six land silhouettes and visible ink register to their printed coordinates',async({page},testInfo)=>{
 await page.goto('/');
 const registration=await page.evaluate(async()=>{
  const {createZoo}=await import('/src/Zoo.jsx');
  const THREE=await import('/node_modules/.vite/deps/three.js');
  const {default:definitions}=await import('/src/zoo-definitions.json');
  const width=400,height=256,host=document.createElement('div');
  host.style.cssText='position:fixed;width:400px;height:256px;left:0;top:0';
  document.body.append(host);
  const errors=[],engine=createZoo(host,{preview:true,onError:e=>errors.push(e.message)});
  engine.setPaused(true);
  const sheet=document.createElement('canvas');sheet.width=width;sheet.height=height;
  const ctx=sheet.getContext('2d',{willReadFrequently:true}),coordinates=ctx.createImageData(width,height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   coordinates.data.set([Math.round(x*255/(width-1)),y,128,255],4*(y*width+x));
  }
  ctx.putImageData(coordinates,0,0);
  const artwork=sheet.toDataURL(),result={};
  const camera=new THREE.OrthographicCamera(-1.65,1.65,1.056,-1.056,.01,20);
  camera.position.set(0,1,6);camera.lookAt(0,1,0);
  const {renderer,scene}=engine.state;
  renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.toneMapping=THREE.NoToneMapping;
  try{
   for(const type of ['elephant','rhino','buffalo','lion','zebra','pangolin']){
    await engine.setFish([{id:type,type,modelVersion:definitions[type].modelVersion,artwork}]);
    if(errors.length)throw new Error(errors.join(' '));
    const a=engine.state.animals[0],flat=new THREE.MeshBasicMaterial({map:a.texture,side:THREE.DoubleSide,toneMapped:false});
    a.group.position.set(0,0,0);a.group.rotation.set(0,0,0);a.group.scale.setScalar(1);
    a.model.traverse(o=>{if(o.isSkinnedMesh){
     o.skeleton.pose();
     // Fold the walking stance back into the staggered pose on the sheet.
     o.morphTargetInfluences?.fill(0);o.material=flat;
    }});
    a.shadow.visible=false;a.soleShadows.visible=false;
    renderer.render(scene,camera);
    ctx.clearRect(0,0,width,height);ctx.drawImage(renderer.domElement,0,0,width,height);
    const actual=ctx.getImageData(0,0,width,height).data;
    flat.dispose();
    ctx.clearRect(0,0,width,height);ctx.fillStyle='white';
    for(const part of definitions[type].parts){
     ctx.beginPath();
     part.points.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo']((x/3.3+.5)*width,(.5-y/2.112)*height));
     ctx.fill();
    }
    const expected=ctx.getImageData(0,0,width,height).data;
    let union=0,both=0,correct=0;
    for(let i=0;i<actual.length;i+=4){
     const model=actual[i+3]>127,paper=expected[i+3]>127;
     if(model||paper)union++;
     if(model&&paper){
      both++;
      if(Math.abs(actual[i]-coordinates.data[i])<=3&&Math.abs(actual[i+1]-coordinates.data[i+1])<=3)correct++;
     }
    }
    result[type]={outline:both/union,ink:correct/both};
   }
  }finally{engine.dispose();host.remove();}
  return result;
 });
 await testInfo.attach('paper-registration',{body:JSON.stringify(registration),contentType:'application/json'});
 for(const [type,{outline,ink}] of Object.entries(registration)){
  expect(outline,type+' printed silhouette intersection over union').toBeGreaterThan(.975);
  expect(ink,type+' visible drawing coordinates within three colour levels').toBeGreaterThan(.985);
 }
});

async function releasePhoto(page,type,name,photo){
  const buffer=Buffer.from(photo.split(',')[1],'base64');
  await page.getByLabel('Upload coloured animal template').setInputFiles({name:type+'.png',mimeType:'image/png',buffer});
  await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
  await page.locator('#fish-name').fill(name);
  await page.getByRole('button',{name:'Let my animal explore'}).click();
  await expect.poll(()=>page.evaluate(()=>window.__littleZoo?.animals.map(a=>a.f.name))).toContain(name);
  return buffer;
}

for(const type of ['elephant','rhino','buffalo','lion','zebra','pangolin','eagle','butterfly']){
 test('the printed '+type+' sheet transfers its three marks through upload and zoom',async({page},testInfo)=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Zoo',exact:true}).click();
  await page.getByRole('button',{name:'Bring an animal to life'}).click();
  const {photo,mask}=await page.evaluate(async species=>{
   const {paintedZooPhoto}=await import('/tests/fixtures/zooTransfer.js');
   return paintedZooPhoto(species);
  },type);
  const name='Paper '+type;
  const buffer=await releasePhoto(page,type,name,photo);
  const result=await page.evaluate(async({mask,name})=>{
   const {compareTransferredInk}=await import('/tests/fixtures/zooTransfer.js');
   const {animals,renderer}=window.__littleZoo,a=animals.find(a=>a.f.name===name);
   return {type:a.f.type,version:a.f.modelVersion,...await compareTransferredInk(a,mask,renderer)};
  },{mask,name});
  await page.getByRole('button',{name:'Collection',exact:true}).click();
  await page.getByRole('button',{name:new RegExp(name)}).click();
  const zoom=page.locator('.detail-preview [data-ready="true"] canvas');
  await expect(zoom).toBeVisible();
  const orbit=async(dx,dy)=>{
   const box=await zoom.boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.5;
   await page.mouse.move(x,y);await page.mouse.down();
   await page.mouse.move(x+box.width*dx,y+box.height*dy,{steps:12});await page.mouse.up();
  };
  if(type==='eagle')await orbit(.02,.095);
  const observe=()=>zoom.evaluate(async canvas=>{
   const {observeZoomInk}=await import('/tests/fixtures/zooTransfer.js');
   return observeZoomInk(canvas);
  });
  let capture=await observe();
  if(Math.min(...capture.seen)<8){
   // Orbit to expose the far wing if the near wing is in front of it.
   await orbit(.24,.17);
   const other=await observe();
   if(Math.min(...other.seen)>Math.min(...capture.seen))capture.image=other.image;
   capture.seen=capture.seen.map((n,i)=>Math.max(n,other.seen[i]));
  }
  await testInfo.attach(type+'-sheet',{body:buffer,contentType:'image/png'});
  await testInfo.attach(type+'-zoom',{body:Buffer.from(capture.image.split(',')[1],'base64'),contentType:'image/png'});
  await testInfo.attach(type+'-registration',{body:JSON.stringify(result),contentType:'application/json'});
  expect(result.type).toBe(type);
  expect(result.version).toBe(['lion','buffalo'].includes(type)?3:2);
  if(type==='lion'){
   expect(result.head.noseCoverage,'teal on the front of the nose').toBeGreaterThan(.93);
   expect(result.head.nosePrecision,'teal stays on the nose').toBeGreaterThan(.9);
   expect(result.head.maneCoverage,'purple on the mane').toBeGreaterThan(.8);
   expect(result.head.maneOnTorso,'mane color stays off the shoulder').toBeLessThan(.01);
  }
  for(const [i,mark] of result.marks.entries()){
   const label=type+' '+['red R','blue star','green dot'][i];
   expect(capture.seen[i],label+' appears in the animated zoom view').toBeGreaterThanOrEqual(8);
   expect(mark.pixels,label+' visible on the reference model').toBeGreaterThan(20);
   expect(mark.iou,label+' overlap with the independently projected paper mark').toBeGreaterThan(.78);
  }
 });
}

test('the zoom camera tracks a walking animal across the meadow and holds its position on pause',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {createZoo}=await import('/src/Zoo.jsx');
  const host=document.createElement('div');host.style.cssText='position:fixed;width:410px;height:290px';
  document.body.append(host);
  const e=createZoo(host,{preview:true,habitatPortrait:true});
  const frames=async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame);};
  try{
   await e.setFish([{id:'walk',type:'lion'}]);
   await frames(3);
   const a=e.state.animals[0],start=a.group.position.clone(),camera=e.state.camera.position.clone();
   for(let i=0;i<180&&a.motion.distance<.12;i++)await frames(2);
   e.setPaused(true);
   const end=a.group.position.clone(),paused=e.state.camera.position.clone(),phase=a.motion.cycle;
   await frames(6);
   return {travel:end.x-start.x,trackingError:Math.abs((paused.x-camera.x)-(end.x-start.x)),
    frozen:end.distanceTo(a.group.position)<.000001&&paused.distanceTo(e.state.camera.position)<.000001&&a.motion.cycle===phase};
  }finally{e.dispose();host.remove();}
 });
 expect(result.travel).toBeGreaterThan(.08);expect(result.trackingError).toBeLessThan(.025);expect(result.frozen).toBe(true);
});

test('both printed eyes are visible head-on on every coloured zoo animal',async({page})=>{
 await page.goto('/');
 const eyes=await page.evaluate(async()=>{
  const {createZoo}=await import('/src/Zoo.jsx');
  const THREE=await import('/node_modules/.vite/deps/three.js');
  const {default:definitions}=await import('/src/zoo-definitions.json');
  const host=document.createElement('div');
  host.style.cssText='position:fixed;width:400px;height:320px';
  document.body.append(host);
  const engine=createZoo(host,{preview:true});engine.setPaused(true);
  const {renderer,scene}=engine.state;
  const camera=new THREE.OrthographicCamera(-1.25,1.25,1,-1,.01,16);
  camera.position.set(6,1.10,0);camera.lookAt(0,1.10,0);
  renderer.setPixelRatio(1);renderer.setSize(400,320,false);renderer.toneMapping=THREE.NoToneMapping;
  const canvas=document.createElement('canvas');canvas.width=400;canvas.height=320;
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),result={};
  try{
   for(const [type,def] of Object.entries(definitions)){
    const sheet=document.createElement('canvas');sheet.width=1000;sheet.height=640;
    const ink=sheet.getContext('2d');ink.fillStyle='white';ink.fillRect(0,0,1000,640);ink.fillStyle='#ff00ff';
    for(const eye of def.eyes){
     ink.beginPath();ink.ellipse(500+eye.x*1000/3.3,320-eye.y*640/2.112,
      eye.rx*1000/3.3,eye.ry*640/2.112,0,0,Math.PI*2);ink.fill();
    }
    await engine.setFish([{id:type,type,modelVersion:def.modelVersion,artwork:sheet.toDataURL()}]);
    const a=engine.state.animals[0];
    const mat=new THREE.MeshBasicMaterial({map:a.texture,side:THREE.DoubleSide,toneMapped:false});
    a.model.traverse(o=>{if(o.isMesh)o.material=mat;});
    renderer.render(scene,camera);ctx.clearRect(0,0,400,320);ctx.drawImage(renderer.domElement,0,0);
    const pixels=ctx.getImageData(0,0,400,320).data,halves=[[],[]];
    for(let i=0;i<pixels.length;i+=4){
     if(pixels[i]<180||pixels[i+1]>90||pixels[i+2]<180)continue;
     const x=i/4%400,y=Math.floor(i/1600);
     halves[Number(x>=200)].push([x,y]);
    }
    result[type]=halves.map(points=>{
     const x=points.map(p=>p[0]),y=points.map(p=>p[1]);
     return {area:x.length,width:Math.max(...x)-Math.min(...x)+1,height:Math.max(...y)-Math.min(...y)+1};
    });
    mat.dispose();
   }
  }finally{engine.dispose();host.remove();}
  return result;
 });
 for(const [type,pair] of Object.entries(eyes)){
  for(const eye of pair){
   expect(eye.area,type+' visible eye ink').toBeGreaterThan(32);
   expect(eye.width/eye.height,type+' eye has a readable frontal silhouette').toBeGreaterThan(.45);
  }
  expect(Math.min(...pair.map(e=>e.area))/Math.max(...pair.map(e=>e.area)),type+' paired eyes').toBeGreaterThan(.75);
 }
});

for(const type of ['elephant','rhino','buffalo','lion','zebra','pangolin','eagle','butterfly']){
 test(type+' fully coloured paper contours follow the 3D skin',async({page},testInfo)=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Zoo',exact:true}).click();
  await page.getByRole('button',{name:'Bring an animal to life'}).click();
  const {photo,reference}=await page.evaluate(async type=>{
   const {crayonZooPhoto}=await import('/tests/fixtures/crayonZoo.js');
   return crayonZooPhoto(type);
  },type);
  const name='Crayon '+type;
  await releasePhoto(page,type,name,photo);
  const view=await page.evaluate(async({reference,name})=>{
   const {compareTransferredInk}=await import('/tests/fixtures/zooTransfer.js');
   const {measurePrintedPose}=await import('/tests/fixtures/crayonZoo.js');
   const {animals,renderer}=window.__littleZoo;
   return compareTransferredInk(animals.find(a=>a.f.name===name),reference,renderer,measurePrintedPose);
  },{reference,name});
  await page.getByRole('button',{name:'Collection',exact:true}).click();
  await page.getByRole('button',{name:new RegExp(name)}).click();
  const zoom=page.locator('.detail-preview [data-ready="true"] canvas');
  await expect(zoom).toBeVisible();
  const capture=()=>zoom.evaluate(async(canvas,species)=>{
   for(let i=0;i<8;i++)await new Promise(requestAnimationFrame);
   if(species!=='butterfly'&&species!=='eagle')return canvas.toDataURL();
   // Save a real flight frame with the coloured wings spread for inspection.
   const sample=document.createElement('canvas');sample.width=200;
   sample.height=Math.round(200*canvas.height/canvas.width);
   const g=sample.getContext('2d',{willReadFrequently:true});
   let best=0,image;
   for(let i=0;i<32;i++){
    await new Promise(requestAnimationFrame);g.drawImage(canvas,0,0,sample.width,sample.height);
    const pixels=g.getImageData(0,0,sample.width,sample.height).data;
    let area=0,clipped=0;
    for(let p=0;p<pixels.length;p+=4){
     const r=pixels[p],green=pixels[p+1],b=pixels[p+2];
     const wing=species==='eagle'?b>r*1.23&&b>green*1.06:r>green*1.25&&b>green*1.11;
     if(!wing)continue;
     const x=p/4%sample.width,y=Math.floor(p/4/sample.width);
     if(x<2||y<2||x>=sample.width-2||y>=sample.height-2)clipped++;
     area++;
    }
    if(clipped===0&&area>best){best=area;image=canvas.toDataURL();}
   }
   if(!image)throw Error('No flight frame showed the complete coloured wings inside zoom');
   return image;
  },type);
  const initial=await capture(),box=await zoom.boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.5;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x-box.width*.12,y+box.height*(type==='eagle'?.14:.025),{steps:12});await page.mouse.up();
  for(const [label,data] of [['sheet',reference],['zoom',initial],['orbit',await capture()]]){
   await testInfo.attach(type+'-'+label,{body:Buffer.from(data.split(',')[1],'base64'),contentType:'image/png'});
  }
  await testInfo.attach(type+'-lines',{body:JSON.stringify(view),contentType:'application/json'});
  expect(view.paperLines.total,'visible printed lines').toBeGreaterThan(500);
  expect(view.outline,'overlap between the sheet silhouette and model').toBeGreaterThan(.97);
  for(const eye of view.eyes){
   expect(eye.offset,'pupil centre in units of its printed radius').toBeLessThan(.25);
   expect(eye.coverage,'pupil ink relative to the print').toBeGreaterThan(.8);
   expect(eye.coverage,'pupil ink relative to the print').toBeLessThan(1.2);
  }
  expect(view.coloured,'filled skin area').toBeGreaterThan(2000);
  expect(view.matching/view.coloured,'fill agrees with the coloured paper').toBeGreaterThan(.9);
  expect(view.paperLines.hits/view.paperLines.total,'printed lines land on the skin').toBeGreaterThan(.9);
  expect(view.modelLines.hits/view.modelLines.total,'rendered lines belong to the drawing').toBeGreaterThan(.9);
 });
}
