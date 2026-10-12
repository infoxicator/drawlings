import {test,expect} from '@playwright/test';

for(const width of [390,1440]){
 test(`fish explore the deep water and return there after feeding at ${width}px`,async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async width=>{
   const {oceanSimulation}=await import('/tests/fixtures/oceanSimulation.js');
   const {collisionBody,worldExtent}=await import('/src/collisions.js');
   const simulation=await oceanSimulation(width,width===390?520:850);
   try{
    const ranges=simulation.engine.state.fishObjects.map(()=>({min:Infinity,max:-Infinity}));
    let outside=0;
    for(let frame=0;frame<7200;frame++){
     simulation.step();
     simulation.engine.state.fishObjects.forEach((fish,i)=>{
      const body=collisionBody(fish),z=fish.group.position.z,extent=worldExtent(body,'z');
      ranges[i].min=Math.min(ranges[i].min,z);ranges[i].max=Math.max(ranges[i].max,z);
      if(z-extent < -16-.001||z+extent > 6+.001)outside++;
     });
    }
    simulation.engine.feed();simulation.run(12);simulation.run(90);
    return {
     ...simulation.report,outside,
     rear:Math.min(...ranges.map(r=>r.min)),
     excursions:ranges.filter((_,i)=>simulation.engine.state.fishObjects[i].fish.type!=='jellyfish').map(r=>r.max-r.min),
     rearAfterFeeding:Math.min(...simulation.engine.state.fishObjects.map(f=>f.group.position.z))
    };
   }finally{simulation.dispose();}
  },width);
  expect(result.outside).toBe(0);
  expect(result.overlap).toBe(0);
  expect(result.rear).toBeLessThan(-12);
  for(const excursion of result.excursions)expect(excursion).toBeGreaterThan(4);
  expect(result.rearAfterFeeding).toBeLessThan(-10);
 });
}
