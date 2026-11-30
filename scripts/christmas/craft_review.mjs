import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

const [output,oldModels]=process.argv.slice(2);
const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl']});
try{
 for(const version of ['before','after']){
  const page=await browser.newPage({viewport:{width:1200,height:720}});
  if(version==='before')for(const type of ['polarbear','snowyowl','penguin','snowman']){
   await page.route('**/models/'+type+'.glb',r=>r.fulfill({path:path.resolve(oldModels,type+'.glb')}));
  }
  await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://127.0.0.1:5179');
  await page.getByRole('button',{name:'Colouring sheets',exact:true}).click();
  const types=version==='before'?['polarbear','snowyowl','penguin','snowman']:['santa','reindeer','snowman','elf','penguin','polarbear','gingerbread','snowyowl'];
  for(const type of types){
   const result=await page.evaluate(async type=>{
    const {createChristmasScene}=await import('/src/christmasScene.js');
    const {christmasCrayonPhoto}=await import('/tests/fixtures/crayonChristmas.js');
    const {identifyTemplate}=await import('/src/identifyTemplate.js');
    const {rectify}=await import('/src/scan.js');
    const img=async src=>{const i=new Image();i.src=src;await i.decode();return i;};
    const host=document.createElement('div');host.style.cssText='position:fixed;left:0;top:0;width:352px;height:282px';document.body.append(host);
    const engine=createChristmasScene(host,{preview:true});engine.setPaused(true);
    const owl=type==='snowyowl',bear=type==='polarbear';
    const directions=owl?[[.44,.82,1],[.42,.17,1],[-.34,.51,-1]]:bear?[[.24,.16,1],[1,.10,.15],[-.28,.18,-1]]:[[.24,.16,1],[.95,.16,.32],[-.22,.16,-1]];
    const canvas=document.createElement('canvas');canvas.width=1408;canvas.height=564;
    const ctx=canvas.getContext('2d');ctx.fillStyle='#e5ecef';ctx.fillRect(0,0,1408,564);
    try{
     const approved=await img('/output/christmas-sheets/coloured/'+type+'.svg');
     ctx.drawImage(approved,104,104,1000,640,0,28,352,225);
     const fixture=await christmasCrayonPhoto(type),photo=await img(fixture.photo);
     const fit=identifyTemplate(photo);if(fit.alignment!=='automatic')throw Error('Unaligned '+type);
     const art=rectify(photo,fit.corners);ctx.drawImage(art,0,310,352,225);
     for(const [row,artwork] of [null,art.toDataURL()].entries()){
      await engine.setFish([{id:type,type,artwork}]);
      const {renderer,scene,camera}=engine.state;
      for(const [i,v] of directions.entries()){
       camera.position.set(...v).normalize().multiplyScalar(owl?4.65:bear?4.35:3.8);camera.position.y+=1;camera.lookAt(0,1,0);
       renderer.render(scene,camera);ctx.drawImage(renderer.domElement,(i+1)*352,row*282,352,282);
      }
     }
     return canvas.toDataURL('image/png');
    }finally{engine.dispose();host.remove();}
   },type);
   await writeFile(path.join(output,version+'-'+type+'.png'),Buffer.from(result.split(',')[1],'base64'));
  }
  await page.close();
 }
}finally{await browser.close();}
