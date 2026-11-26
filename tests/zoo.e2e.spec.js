import {test,expect} from '@playwright/test';

test('a coloured animal previews, walks into the meadow, and keeps its artwork in close-up',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Zoo',exact:true}).click();
 await page.getByRole('button',{name:'Bring an animal to life'}).click();
 await page.getByRole('button',{name:'Draw right here'}).click();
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
  return painted.length>0&&painted.every(o=>o.material.map===a.texture&&a.texture.channel===1&&o.geometry.hasAttribute('uv1'));
 })).toBe(true);
 await page.getByRole('button',{name:/My animals/}).click();
 await page.getByRole('button',{name:/Pencil Zebra/}).click();
 await expect(page.locator('.detail-preview [data-ready="true"]')).toBeVisible();
});

test('the six land silhouettes and visible ink register to their printed coordinates',async({page})=>{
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
    a.model.traverse(o=>{if(o.isSkinnedMesh){o.skeleton.pose();o.material=flat;}});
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
 for(const [type,{outline,ink}] of Object.entries(registration)){
  expect(outline,type+' printed silhouette intersection over union').toBeGreaterThan(.975);
  expect(ink,type+' visible drawing coordinates within three colour levels').toBeGreaterThan(.985);
 }
});
