import {test,expect} from '@playwright/test';

for(const width of [390,1440]){
 test(`fish remain separate while cruising, feeding and gathering at ${width}px`,async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async width=>{
   const {runCollisionScenario}=await import('/tests/fixtures/oceanSimulation.js');
   return runCollisionScenario(width);
  },width);
  expect(result.frames).toBeGreaterThan(3000);
  expect(result.overlap).toBe(0);
  expect(result.invalid).toBe(0);
  expect(result.paused).toBe(true);
 expect(result.count).toBe(9);
 });
 test(`crowded fish move and tilt smoothly at ${width}px`,async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async width=>{
   const {runSmoothCollisionScenario}=await import('/tests/fixtures/oceanSimulation.js');
   return runSmoothCollisionScenario(width);
  },width);
  expect(result.overlap).toBe(0);
  expect(result.invalid).toBe(0);
  expect(result.rmsAcceleration).toBeLessThan(6);
  expect(result.maxTiltStep).toBeLessThan(.011);
  expect(result.contactFrames).toBeLessThan(360);
 });
}
