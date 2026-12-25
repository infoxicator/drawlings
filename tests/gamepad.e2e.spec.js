import {test,expect} from '@playwright/test';

const A=0,B=1,X=2,Y=3;
test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{
  const pad={id:'Xbox Wireless Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
  window.__pad=pad;
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.__pad]});
 });
});
const set=(page,i,down)=>page.evaluate(([i,down])=>{window.__pad.buttons[i]={pressed:down,value:Number(down)};},[i,down]);
const axes=(page,...values)=>page.evaluate(values=>{window.__pad.axes=values;},values);
// Hold for a few frames so the poll sees both edges.
async function press(page,i){await set(page,i,true);await page.waitForTimeout(90);await set(page,i,false);await page.waitForTimeout(90);}
const position=page=>page.evaluate(()=>window.__littleOcean.dive.vehicle.position.toArray());

test('a controller boards, flies, feeds, docks, shops and leaves the submarine',async({page})=>{
 test.setTimeout(150000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');
 const launch=page.getByRole('button',{name:'Submarine dive'});
 await expect(launch).toBeVisible();
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 await press(page,A);
 await expect(launch).toBeFocused();
 await expect(page.locator('html')).toHaveAttribute('data-gamepad','');
 await press(page,A);
 await expect(page.locator('.pilot-tip')).toContainText('Left stick to swim');
 const start=await position(page);
 await axes(page,0,-1,0,0);
 await expect.poll(async()=>{const p=await position(page);return Math.hypot(p[0]-start[0],p[2]-start[2]);}).toBeGreaterThan(.4);
 await axes(page,0,0,0,0);
 const level=(await position(page))[1];
 await axes(page,0,0,0,-1);
 await expect.poll(async()=>(await position(page))[1]-level).toBeGreaterThan(.3);
 await expect(page.locator('.depth-stick')).toHaveAttribute('aria-valuenow','100');
 await axes(page,0,0,0,0);
 await expect(page.locator('.depth-stick')).toHaveAttribute('aria-valuenow','0');
 await press(page,X);
 await expect(page.locator('.boost')).toBeDisabled();
 for(let i=1;i<=5;i++){
  if(!await page.locator('.snack.in-range').count()&&await page.locator('.fish-contact').getAttribute('aria-label').then(label=>label.startsWith('Track')))await press(page,Y);
  await expect(page.locator('.snack')).toHaveClass(/in-range/,{timeout:25000});
  await set(page,A,true);
  await expect(page.getByLabel(i+' of 5 fish fed')).toBeVisible();
  await set(page,A,false);await page.waitForTimeout(60);
 }
 await expect(page.locator('.pilot-tip')).toHaveText('Press A to dock');
 await press(page,A);
 await expect(page.getByRole('heading',{name:'Lunch delivered!'})).toBeVisible({timeout:25000});
 const next=page.getByRole('button',{name:'Next patrol'});
 await expect(next).toBeFocused();
 await page.waitForTimeout(500);
 await press(page,12);
 await expect(page.locator('.equipment button:focus')).toHaveCount(1);
 await press(page,A);
 await expect(page.locator('.equipment [aria-label="Installed"]')).toHaveCount(1);
 // The bought upgrade is disabled now. The highlight finds its way back.
 await press(page,13);await press(page,13);await press(page,13);await press(page,13);
 await expect(next).toBeFocused();
 await press(page,A);
 await expect(page.getByLabel('0 of 5 fish fed')).toBeVisible();
 // A tap on B is ignored. Holding it leaves.
 await press(page,B);
 await expect(page.locator('.patrol')).toBeVisible();
 await set(page,B,true);
 await expect(page.locator('.patrol')).toHaveCount(0);
 await set(page,B,false);
 await expect(launch).toBeFocused();
 expect(errors).toEqual([]);
});

test('unplugging a controller mid-ride lets go without ending the ride',async({page})=>{
 await page.goto('/');
 const launch=page.getByRole('button',{name:'Submarine dive'});
 await page.waitForFunction(()=>window.__littleOcean?.fishObjects.length);
 await launch.click();
 await expect(page.locator('.snack')).toBeVisible();
 await set(page,A,true);
 await page.waitForTimeout(300);
 await page.evaluate(()=>{window.__pad.connected=false;});
 await expect(page.locator('html')).not.toHaveAttribute('data-gamepad');
 await expect(page.locator('.patrol')).toBeVisible();
});

test('the controller changes world, opens a guide and closes it with B',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('button',{name:'Submarine dive'})).toBeVisible();
 await page.getByRole('button',{name:'Aquarium guide'}).focus();
 await press(page,A);
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await press(page,A);
 await expect(page.getByRole('dialog')).toBeVisible();
 await expect(page.getByRole('button',{name:'Close guide'})).toBeFocused();
 await press(page,B);
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('navigation',{name:'Worlds'}).getByRole('button',{name:'Aquarium'}).focus();
 await press(page,15);
 await expect(page.getByRole('navigation',{name:'Worlds'}).getByRole('button',{name:'Zoo'})).toBeFocused();
 await press(page,A);
 await expect(page.getByRole('button',{name:'Safari drive'})).toBeVisible();
 // A finger or mouse hides the highlight.
 await page.mouse.move(5,300);await page.mouse.down();await page.mouse.up();
 await expect(page.locator('html')).not.toHaveAttribute('data-gamepad');
});

for(const [world,ride,hint] of [['Zoo','Safari drive','Left stick to drive'],['Christmas','Sleigh patrol',/Left stick to fly|hold A to feed/]]){
 test(`the controller steers and boosts the ${ride.toLowerCase()}`,async({page})=>{
  test.setTimeout(120000);
  await page.goto('/');
  await page.getByRole('navigation',{name:'Worlds'}).getByRole('button',{name:world}).click();
  const launch=page.getByRole('button',{name:ride,exact:true});
  await expect(launch).toBeEnabled({timeout:60000});
  await launch.focus();
  await press(page,A);await press(page,A);
  await expect(page.locator('.pilot-tip')).toContainText(hint,{timeout:30000});
  const before=await page.locator('.fish-contact small').textContent();
  await set(page,7,true);
  await expect(page.locator('.helm-thumb')).toHaveAttribute('style',/translate/);
  await expect.poll(()=>page.locator('.fish-contact small').textContent(),{timeout:20000}).not.toBe(before);
  await press(page,X);
  await expect(page.locator('.boost')).toBeDisabled();
  await set(page,7,false);
  await expect(page.locator('.helm-thumb')).not.toHaveAttribute('style',/translate/);
  await set(page,B,true);
  await expect(page.locator('.patrol')).toHaveCount(0);
 });
}
