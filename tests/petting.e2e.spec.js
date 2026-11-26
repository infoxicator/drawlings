import {test,expect} from '@playwright/test';
import fs from 'node:fs';

for(const width of [390,1440]){
 test(`tapping a fish produces a happy wiggle and cartoon hearts at ${width}px`,async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async width=>{
   const {oceanSimulation}=await import('/tests/fixtures/oceanSimulation.js');
   const s=await oceanSimulation(width,width===390?520:850);
   try{
    s.run(2);s.engine.setPaused(true);
    const target=s.engine.state.fishObjects.find(f=>f.fish.type==='puffer');
    const point=target.group.position.clone().project(s.engine.state.camera);
    s.tap((point.x+1)/2,(1-point.y)/2);
    const state=s.engine.state,id=state.lastPetFishId,pet=state.pettings.get(id);
    s.run(.8);
    const hearts=pet.effect.hearts.filter(h=>h.sprite.visible).length;
    const position=state.fishObjects.find(f=>f.fish.id===id).group.position.clone(),screenshot=s.capture();
    const before=state.fishObjects.find(f=>f.fish.id===id).group.rotation.z;
    s.step();const wiggled=state.fishObjects.find(f=>f.fish.id===id).group.rotation.z!==before;
    s.engine.setPaused(true);const frozen=JSON.stringify(pet.effect.hearts.map(h=>h.sprite.position.toArray()));s.run(1);
    const paused=frozen===JSON.stringify(pet.effect.hearts.map(h=>h.sprite.position.toArray()));
    s.engine.setPaused(false);
    const fish=state.fishObjects.find(f=>f.fish.id===id),again=fish.group.position.clone().project(state.camera);
    s.tap((again.x+1)/2,(1-again.y)/2);
    const restarted=state.petCount===2&&!pet.effect.group.parent;
    s.run(5);
    return {...s.report,hearts,wiggled,paused,restarted,cleaned:state.pettings.size===0,moved:fish.group.position.distanceTo(position),attraction:state.attraction,fishCount:state.fishObjects.length,screenshot};
   }finally{s.dispose();}
  },width);
  expect(result.hearts).toBeGreaterThan(10);expect(result.wiggled).toBe(true);
  expect(result.paused).toBe(true);expect(result.restarted).toBe(true);expect(result.cleaned).toBe(true);
  expect(result.fishCount).toBe(8);expect(result.attraction).toBe(null);
  expect(result.moved).toBeGreaterThan(.1);expect(result.overlap).toBe(0);expect(result.invalid).toBe(0);
  fs.mkdirSync('output/verification',{recursive:true});fs.writeFileSync(`output/verification/petting-${width}.png`,Buffer.from(result.screenshot.split(',')[1],'base64'));
 });
}
