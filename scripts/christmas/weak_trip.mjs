import {chromium,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
const dir=process.argv[2]||'output/verification/christmas/round-three',log={};
const mobile=process.env.PROFILE_MOBILE==='1',viewport=mobile?{width:390,height:844}:{width:1920,height:1080},cpuThrottle=Number(process.env.PROFILE_CPU||4);
const base=process.env.PLAYWRIGHT_BASE_URL||'http://localhost:4173';
const browser=await chromium.launch({channel:'chrome',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
try{
 const p=await browser.newPage({viewport,hasTouch:true,isMobile:mobile,deviceScaleFactor:mobile?3:1});
 const cdp=await p.context().newCDPSession(p);await cdp.send('Emulation.setCPUThrottlingRate',{rate:cpuThrottle});
 const btn=name=>p.getByRole('button',{name,exact:true});
 const launch=async()=>{
  await p.goto(base);await btn('Christmas').click();
  await p.locator('[data-ready=true][data-animal-count="8"] canvas').waitFor();
 };
 await launch();
 if(process.env.PROFILE_PAUSED==='1'){
  await btn('Pause christmas').tap();
  await expect(btn('Sleigh patrol')).toBeEnabled({timeout:30000});
  await expect(btn('Play christmas')).toBeVisible();
  log.preparedWhilePaused=true;
 }
 await btn('Play winter chimes').tap();await expect(btn('Mute winter chimes')).toHaveAttribute('aria-pressed','true');
 await btn('Sleigh patrol').tap();await btn('Leave sleigh').waitFor();
 const canvas=p.getByLabel('Interactive 3D North Pole'),stage=p.getByRole('region',{name:'Your Little North Pole habitat'});
 log.adapter=await canvas.evaluate(c=>{const g=c.getContext('webgl2');return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);});
 if(!log.adapter.includes('SwiftShader'))throw Error(log.adapter);
 log.vehicle=await p.evaluate(()=>performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname).find(path=>path.startsWith('/models/santa-sleigh')));
 if(log.vehicle!=='/models/santa-sleigh-compact.glb')throw Error('Unexpected vehicle: '+log.vehicle);
 if(mobile)await btn('Boost').tap();
 else{await canvas.focus();await p.keyboard.down('w');await p.keyboard.press('Shift');}
 await expect(p.locator('.gate-points').first()).toContainText('+4');
 await expect(p.locator('.coin-points').first()).toContainText('+1');if(!mobile)await p.keyboard.up('w');
 await stage.screenshot({path:dir+'/weak-pickup.png'});
 const helm=await p.getByRole('button',{name:/Steer sleigh/}).boundingBox();
 const t={x:helm.x+helm.width*.5,y:helm.y+helm.height*.25,id:17};
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[t]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...t,x:t.x+helm.width*.31}]});
 await canvas.evaluate(()=>new Promise(resolve=>setTimeout(resolve,350)));
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 log.deliveries=[];
 for(let i=1;i<=12;i++){
  const treat=btn('Feed');
  const guide=p.locator('.mission-guide');
  if(await guide.getAttribute('aria-pressed')!=='true')await guide.tap();
  await expect(guide).toHaveAttribute('aria-pressed','false',{timeout:45000});
  await expect(treat).toHaveClass(/in-range/,{timeout:45000});
  console.log('Delivering',i,await p.locator('.mission strong').innerText(),await p.locator('.fish-contact').innerText());
  if(i===1&&!mobile){await canvas.focus();await p.keyboard.press('Space');}else await treat.tap();
  await expect(p.getByRole('progressbar',{name:'Candy canes given'})).toHaveAttribute('value',String(i),{timeout:12000});
  log.deliveries.push(i);
  if(i===1)await stage.screenshot({path:dir+'/weak-delivery.png'});
 }
 await btn('Dock').tap();
 await expect(p.getByRole('heading',{name:'Feeding route complete!'})).toBeVisible({timeout:45000});
 await p.getByRole('button',{name:/Star sprite/}).tap();await expect(p.getByRole('button',{name:/Star sprite/})).toBeDisabled();
 await p.getByRole('button',{name:/Polished runners/}).tap();await expect(p.getByRole('button',{name:/Polished runners/})).toBeDisabled();
 await stage.screenshot({path:dir+'/weak-workshop.png'});
 await btn('Leave sleigh').tap();await btn('Mute winter chimes').tap();await expect(btn('Play winter chimes')).toHaveAttribute('aria-pressed','false');
 await launch();await btn('Sleigh patrol').tap();await expect(p.locator('.mission-type')).toContainText('02');
 log.afterReload=await p.evaluate(()=>JSON.parse(localStorage.getItem('little-north-pole-sleigh-v1')));
 if(!log.afterReload.buddy||!log.afterReload.motor||log.afterReload.trips!==1)throw Error(JSON.stringify(log.afterReload));
 log.viewport=[viewport.width,viewport.height];log.dpr=mobile?3:1;log.cpuThrottle=cpuThrottle;log.ringBonus=4;log.pickup=1;log.input=mobile?['touch boost, helm, gifts and dock']:['keyboard','CDP touch'];log.chimes=['on','off'];
 await writeFile(dir+'/weak-playthrough.json',JSON.stringify(log,null,2)+'\n');
}finally{await browser.close();}
