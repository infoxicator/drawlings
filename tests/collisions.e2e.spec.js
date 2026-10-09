import {test,expect} from '@playwright/test';

for(const width of [390,1440]){
 test(`fish remain separate while cruising, feeding and gathering at ${width}px`,async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async width=>{
   const {oceanSimulation}=await import('/tests/fixtures/oceanSimulation.js');
   const simulation=await oceanSimulation(width,width===390?520:850);
   try{
    simulation.run(12);
    simulation.engine.feed();simulation.run(12);
    simulation.tap(.95,.12);simulation.run(12);
    simulation.tap(.05,.95);simulation.run(12,.2);
    simulation.engine.setPaused(true);
    const before=JSON.stringify(simulation.engine.state.fishObjects.map(f=>f.group.position.toArray()));
    simulation.run(1);
    const paused=before===JSON.stringify(simulation.engine.state.fishObjects.map(f=>f.group.position.toArray()));
    simulation.engine.setPaused(false);
    const {demoCanvas}=await import('/src/fish.js');
    await simulation.engine.setFish([...simulation.engine.state.fishObjects.map(f=>f.fish),{
     id:'collision-upload-check',type:'dolphin',name:'Collision check',artwork:demoCanvas('dolphin',0,'HELLO').toDataURL()
    }]);
    simulation.run(8);simulation.engine.feed();simulation.run(12);
    return {...simulation.report,paused,count:simulation.engine.state.fishObjects.length};
   }finally{simulation.dispose();}
  },width);
  expect(result.frames).toBeGreaterThan(3000);
  expect(result.overlap).toBe(0);
  expect(result.invalid).toBe(0);
  expect(result.paused).toBe(true);
  expect(result.count).toBe(9);
 });
}
