import {test,expect} from '@playwright/test';
import fs from 'node:fs';

for(const width of [390,1440]){
 for(const type of ['tropical','puffer','dolphin','jellyfish']){
  test(`${type} arrives with a flash, bubbles, and a swimming sprint at ${width}px`,async({page})=>{
   await page.goto('/');
   const result=await page.evaluate(async({width,type})=>{
    const {oceanSimulation}=await import('/tests/fixtures/oceanSimulation.js');
    const {SWIM_SPEED}=await import('/src/swimming.js');
    const s=await oceanSimulation(width,width===390?520:850);
    try{
     s.run(2);
     const residents=s.engine.state.fishObjects.map(f=>f.fish),fish={id:'arrival-check',type,name:'Splash'};
     await s.engine.setFish([...residents,fish],{arrivalId:fish.id});
     const newcomer=()=>s.engine.state.fishObjects.find(f=>f.fish.id===fish.id);
     const effect=s.engine.state.arrivals.get(fish.id);
     const hiddenBefore=newcomer().group.visible===false;
     s.run(1);
     const flash=effect.flash.visible&&effect.flash.scale.x>1;
     const images=type==='tropical'?[s.capture()]:[];
     const initialCircle=effect.flash.scale.x;s.run(2.2);
     const contracted=effect.flash.scale.x<initialCircle;
     const chargedHidden=!newcomer().group.visible;s.run(.55);
     const bubbles=effect.bubbles.every(b=>b.sprite.visible&&b.sprite.material.color.getHex()===0xffffff);
     const bubbleSpread=Math.max(...effect.bubbles.map(b=>b.sprite.position.length()));
     const hiddenDuringBurst=!newcomer().group.visible;
     if(images.length)images.push(s.capture());
     s.engine.setPaused(true);
     const pausedTime=s.engine.state.time,pausedScale=effect.flash.scale.x;
     s.run(1);
     const frozen=s.engine.state.time===pausedTime&&effect.flash.scale.x===pausedScale;
     s.engine.setPaused(false);s.run(.6);
     const revealed=newcomer().group.visible;
     if(images.length)images.push(s.capture());
     let topSpeed=0;
     const start=newcomer().group.position.clone();
     for(let i=0;i<60;i++){s.step();topSpeed=Math.max(topSpeed,newcomer().velocity.length());}
     const travelled=newcomer().group.position.distanceTo(start);
     const directions=new Set();let loopDistance=0,last=newcomer().group.position.clone();
     for(let i=0;i<300;i++){
      s.step();const f=newcomer();
      if(Math.abs(f.velocity.x)>.2)directions.add(Math.sign(f.velocity.x));
      loopDistance+=f.group.position.distanceTo(last);last.copy(f.group.position);
     }
     s.run(5);
     const cleaned=s.engine.state.arrivals.size===0&&!effect.group.parent;
     const settled=newcomer().velocity.length()<=SWIM_SPEED[type]*1.2;
     await s.engine.setFish([...residents,fish],{arrivalId:fish.id});
     const noReplay=s.engine.state.arrivals.size===0&&newcomer().group.visible;
     return {...s.report,images,loopDistance,turns:directions.size,contracted,chargedHidden,hiddenBefore,flash,bubbles,bubbleSpread,hiddenDuringBurst,frozen,revealed,topSpeed,travelled,cleaned,settled,noReplay};
    }finally{s.dispose();}
   },{width,type});
   for(const key of ['contracted','chargedHidden','hiddenBefore','flash','bubbles','hiddenDuringBurst','frozen','revealed','cleaned','settled','noReplay'])expect(result[key],key).toBe(true);
   expect(result.bubbleSpread).toBeGreaterThan(.3);
   expect(result.topSpeed).toBeGreaterThan(3);
   expect(result.travelled).toBeGreaterThan(1.5);
   expect(result.turns).toBe(2);
   expect(result.loopDistance).toBeGreaterThan(8);
   expect(result.overlap).toBe(0);
   expect(result.invalid).toBe(0);
   fs.mkdirSync('output/verification',{recursive:true});
   result.images.forEach((data,i)=>fs.writeFileSync(`output/verification/arrival-${width}-${['flash','bubbles','reveal'][i]}.png`,Buffer.from(data.split(',')[1],'base64')));
  });
 }
}

test('existing fish appear normally without an arrival effect',async({page})=>{
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {oceanSimulation}=await import('/tests/fixtures/oceanSimulation.js');
  const s=await oceanSimulation();
  try{s.step();return {effects:s.engine.state.arrivals.size,visible:s.engine.state.fishObjects.every(f=>f.group.visible)};}finally{s.dispose();}
 });
 expect(result.effects).toBe(0);expect(result.visible).toBe(true);
});

test('releasing a drawing from the Collection plays the arrival once and reload restores it normally',async({page})=>{
 await page.goto('/');
 await page.getByRole('button',{name:'Collection',exact:true}).click();
 await page.getByRole('button',{name:'Bring a fish to life',exact:true}).click();
 await page.getByLabel('Upload coloured fish template').setInputFiles('public/templates/tropical.png');
 await page.getByLabel('What’s your fish called?').fill('Arrival friend');
 await expect(page.getByRole('button',{name:'Let my fish swim'})).toBeEnabled();
 await page.getByRole('button',{name:'Let my fish swim'}).click();
 await page.waitForFunction(()=>{
  const s=window.__littleOcean,f=s?.fishObjects.find(f=>f.fish.name==='Arrival friend');
  return f?.arrival&&!f.group.visible&&s.arrivals.size===1;
 });
 await page.waitForFunction(()=>{
  const f=window.__littleOcean?.fishObjects.find(f=>f.fish.name==='Arrival friend');
  return f?.group.visible&&f.velocity.length()>1;
 });
 await page.reload();
 await page.waitForFunction(()=>{
  const s=window.__littleOcean,f=s?.fishObjects.find(f=>f.fish.name==='Arrival friend');
  return f?.started&&f.group.visible&&!f.arrival&&s.arrivals.size===0;
 });
});

