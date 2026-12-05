import {test,expect} from '@playwright/test';

test.use({hasTouch:true,isMobile:async({browserName},use)=>use(browserName!=="firefox")});
for(const viewport of [{width:820,height:1180},{width:1180,height:820}]){
  test('pilot a lunch patrol, feed residents and buy a persistent upgrade at '+viewport.width+'px',async({page})=>{
    test.setTimeout(140000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize(viewport);await page.goto('/');
    await page.evaluate(async()=>{
      const {saveFish}=await import('/src/storage.js');
      const {demoCanvas}=await import('/src/fish.js');
      await saveFish({id:'patrol-friend',name:'Mira',type:'tropical',artwork:demoCanvas('tropical',0,'Mira').toDataURL(),createdAt:Date.now()});
    });
    await page.reload();
    await page.waitForFunction(()=>window.__littleOcean?.fishObjects.some(f=>f.fish.id==='patrol-friend'));
    await page.getByRole('button',{name:'Submarine dive'}).tap();
    await expect(page.locator('.mission strong')).toHaveText('Feed Mira');
    const registered=await page.evaluateHandle(()=>window.__littleOcean.fishObjects.find(f=>f.fish.name==='Mira'));
    const helm=page.getByRole('button',{name:/Helm\./});
    const start=await page.evaluate(()=>window.__littleOcean.dive.sub.position.toArray());
    const pad=await helm.boundingBox();
    await page.mouse.move(pad.x+pad.width*.68,pad.y+pad.height*.43);await page.mouse.down();
    await expect.poll(()=>page.evaluate(start=>window.__littleOcean.dive.sub.position.toArray().some((v,i)=>Math.abs(v-start[i])>.28),start)).toBe(true);
    await page.mouse.up();await page.getByRole('button',{name:'Boost',exact:true}).tap();
    await expect(page.locator('.boost')).toBeDisabled();
    for(let i=1;i<=5;i++){
      if(!await page.locator('.snack.in-range').count())await page.locator('.fish-contact').tap({force:true});
      await expect(page.locator('.snack')).toHaveClass(/in-range/);
      await page.getByRole('button',{name:'Snack',exact:true}).tap();
      await expect(page.getByLabel(i+' of 5 fish fed')).toBeVisible();
    }
    await page.getByRole('button',{name:'Dock',exact:true}).tap();
    await expect(page.getByRole('heading',{name:'Lunch delivered!'})).toBeVisible({timeout:25000});
    const balance=Number(await page.locator('.wallet b').textContent());
    const equipment=viewport.width===820?/Hatch a reef helper/:/Turbo impellers/;
    const cost=viewport.width===820?6:5;
    await page.getByRole('button',{name:equipment}).tap();
    await expect(page.locator('.wallet b')).toHaveText(String(balance-cost));
    await expect(page.getByRole('button',{name:equipment})).toBeDisabled();
    await page.getByRole('button',{name:'Next patrol'}).tap();
    await expect(page.getByLabel('0 of 5 fish fed')).toBeVisible();
    await page.getByRole('button',{name:'Surface'}).tap();
    expect(await page.evaluate(f=>window.__littleOcean.fishObjects.includes(f),registered)).toBe(true);
    await page.reload();await page.getByRole('button',{name:'Submarine dive'}).tap();
    await expect(page.locator('.mission-type')).toContainText('02');
    await expect(page.locator('.wallet b')).toHaveText(String(balance-cost));
    await page.getByRole('button',{name:'Surface'}).tap();await page.getByRole('button',{name:'Feed the fish'}).tap();
    expect(errors).toEqual([]);
  });
}

test('an equipped patrol feeds wild fish in an empty tank and its hatchling retrieves treasure',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>{
    localStorage.setItem('little-ocean-hidden',JSON.stringify(Array.from({length:8},(_,i)=>'sample-'+(i+1))));
    localStorage.setItem('little-ocean-pelagic-log-v1',JSON.stringify({shells:0,trips:1,buddy:true,feeder:true}));
  });
  await page.reload();await page.getByRole('button',{name:'Submarine dive'}).tap();
  await expect(page.locator('.mission strong')).toHaveText('Feed Silverside school');
  // Place the stopped vehicle beyond manual pickup distance. Only the helper can fetch it.
  await page.evaluate(()=>{
    const {scene,dive}=window.__littleOcean,shell=scene.getObjectByName('Treasure shell');
    dive.sub.position.copy(shell.position);dive.sub.position.x+=2.8;
  });
  await expect.poll(()=>page.locator('.wallet b').innerText()).not.toBe('0');
  await page.evaluate(()=>{
    const {dive,time,bounds}=window.__littleOcean,a=time*.13;
    dive.sub.position.set(Math.min(10,bounds*.8)*Math.sin(a),1.5+.48*Math.sin(2*a),-7+2.4*Math.cos(a)+6.5);
  });
  await expect(page.locator('.snack')).toHaveClass(/in-range/);
  await page.getByRole('button',{name:'Snack',exact:true}).tap();
  await expect(page.getByLabel('1 of 5 fish fed')).toBeVisible();
});

test('coin trails and consecutive ring crossings credit the wallet and show point bursts',async({page})=>{
  await page.goto('/');await page.getByRole('button',{name:'Submarine dive'}).tap();
  await expect(page.locator('.wallet')).toBeVisible();
  const counts=await page.evaluate(()=>{
    const {scene}=window.__littleOcean;
    return ['Treasure shell','Reef bubble gate','Delivery bubble gate'].map(name=>scene.getObjectsByProperty('name',name).length);
  });
  expect(counts).toEqual([48,8,5]);
  const wallet=page.locator('.wallet b');
  const balance=Number(await wallet.innerText());
  await page.evaluate(()=>{
    const {scene,dive}=window.__littleOcean;
    const shell=scene.getObjectByName('Treasure shell');
    shell.position.set(0,shell.position.y,-2);
    dive.sub.position.copy(shell.position);
  });
  await expect(page.locator('.coin-points strong').first()).toHaveText('+1');
  await expect(wallet).toHaveText(String(balance+1));
  // Cross two bonus gates on the same heading using the normal forward control.
  for(let n=1;n<=2;n++){
    await page.evaluate(()=>{
      const {scene,dive}=window.__littleOcean,gate=scene.getObjectsByProperty('name','Reef bubble gate').find(g=>g.visible);
      // Position a test gate away from shell trails. Its normal faces the moving vehicle.
      const heading=dive.sub.position.clone().set(0,0,-1).applyQuaternion(dive.sub.quaternion);
      dive.sub.position.set(0,.65,-2);
      gate.position.copy(dive.sub.position).addScaledVector(heading,.46);
      gate.quaternion.setFromUnitVectors(heading.clone().set(0,0,1),heading);
      document.querySelector('.ocean-canvas canvas').focus();
    });
    await page.keyboard.down('w');
    await expect(page.locator('.gate-points strong').filter({hasText:'+'+n}).first()).toBeVisible();
    await page.keyboard.up('w');
  }
  await expect(wallet).toHaveText(String(balance+4));
  await expect(page.locator('.pickup-origin')).toHaveCount(0);
});

test('small-phone dive controls keep horizontal travel and depth separate in fullscreen',async({page,browserName})=>{
  await page.setViewportSize({width:320,height:568});
  await page.goto('/');
  await page.getByRole('button',{name:'Submarine dive'}).tap();
  const helm=await page.getByRole('button',{name:/Helm\./}).boundingBox();
  const boost=await page.getByRole('button',{name:'Boost',exact:true}).boundingBox();
  const snack=await page.getByRole('button',{name:'Snack',exact:true}).boundingBox();
  const depth=page.getByRole('slider',{name:'Depth joystick'});
  const depthBox=await depth.boundingBox();
  expect(helm.width).toBeGreaterThan(108);
  expect(boost.width).toBeGreaterThan(64);
  expect(snack.width).toBeGreaterThan(84);
  expect(helm.x+helm.width).toBeLessThan(boost.x);
  expect(boost.x+boost.width).toBeLessThan(snack.x);
  expect(snack.x+snack.width).toBeLessThanOrEqual(320);
  expect(depthBox.width).toBeGreaterThan(108);
  expect(depthBox.y).toBeGreaterThan(snack.y+snack.height);
  expect(depthBox.x+depthBox.width).toBeLessThanOrEqual(320);
  expect(depthBox.y+depthBox.height).toBeCloseTo(helm.y+helm.height,0);

  const enter=page.getByRole('button',{name:'Enter fullscreen dive'});
  const exit=page.getByRole('button',{name:'Exit fullscreen dive'});
  await enter.tap();
  await expect(exit).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!(document.fullscreenElement?.classList.contains('aquarium-stage')||document.querySelector('.aquarium-stage.stage-expanded')))).toBe(true);
  await expect(page.locator('.aquarium-stage')).toHaveCSS('user-select','none');
  const stick=page.getByRole('button',{name:/Helm\./});
  const box=await stick.boundingBox();
  const x=box.x+box.width/2,y=box.y+box.height/2;
  const position=()=>page.evaluate(()=>window.__littleOcean.dive.sub.position.toArray());
  const distance=(a,b)=>Math.hypot(...a.map((value,i)=>value-b[i]));
  const heading=await page.evaluate(()=>{
    const {sub}=window.__littleOcean.dive;
    return sub.position.clone().set(0,0,-1).applyQuaternion(sub.quaternion).setY(0).normalize().toArray();
  });
  const progress=(from,to)=>(to[0]-from[0])*heading[0]+(to[2]-from[2])*heading[2];
  const start=await position();
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+3,y-3);
  await expect(stick.locator('.helm-thumb')).toHaveCSS('transform','matrix(1, 0, 0, 1, 0, 0)');
  await page.waitForTimeout(250);
  expect(distance(start,await position())).toBeLessThan(.01);
  await page.mouse.move(x,y-box.height*.6,{steps:6});
  await expect.poll(async()=>progress(start,await position())).toBeGreaterThan(.3);
  const beforeRelease=await position();
  expect(beforeRelease[1]).toBeCloseTo(start[1],2);
  await page.mouse.up();
  await expect(stick.locator('.helm-thumb')).toHaveCSS('transform','none');
  await page.waitForTimeout(500);
  const stopped=await position();
  expect(distance(beforeRelease,stopped)).toBeLessThan(.4);
  await page.waitForTimeout(200);
  expect(distance(stopped,await position())).toBeLessThan(.01);

  await page.mouse.move(x,y+box.height*.35);
  await page.mouse.down();
  await expect.poll(async()=>progress(stopped,await position())).toBeLessThan(-.3);
  await page.mouse.up();
  expect((await position())[1]).toBeCloseTo(start[1],2);
  await page.waitForTimeout(500);

  const target=await depth.boundingBox();
  const depthX=target.x+target.width/2,depthY=target.y+target.height/2;
  const beforeRise=await position();
  await page.mouse.move(depthX,depthY);
  await page.mouse.down();
  await page.mouse.move(depthX+12,depthY);
  await expect(depth).toHaveAttribute('aria-valuenow','0');
  await page.mouse.move(depthX,depthY-target.height*.32);
  await expect.poll(async()=>(await position())[1]).toBeGreaterThan(beforeRise[1]+.15);
  await expect.poll(async()=>Number(await depth.getAttribute('aria-valuenow'))).toBeGreaterThan(0);
  const afterRise=await position();
  expect(Math.hypot(afterRise[0]-beforeRise[0],afterRise[2]-beforeRise[2])).toBeLessThan(.02);
  await page.mouse.move(depthX,depthY+target.height*.32);
  await expect.poll(async()=>(await position())[1]).toBeLessThan(afterRise[1]-.15);
  await expect.poll(async()=>Number(await depth.getAttribute('aria-valuenow'))).toBeLessThan(0);
  await page.mouse.up();
  await expect(depth).toHaveAttribute('aria-valuenow','0');
  await page.waitForTimeout(450);
  const settledDepth=(await position())[1];
  await page.waitForTimeout(200);
  expect((await position())[1]).toBeCloseTo(settledDepth,2);
  if(browserName==='chromium'){
    const before=await position();
    const helmTouch={x,y:y-box.height*.32,id:0};
    const depthTouch={x:depthX,y:depthY,id:1};
    const cdp=await page.context().newCDPSession(page);
    try{
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[helmTouch]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[helmTouch,depthTouch]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[helmTouch,{...depthTouch,y:depthY-target.height*.36}]});
      await expect.poll(async()=>{
        const current=await position();
        return progress(before,current)>.4&&current[1]>before[1]+.65;
      }).toBe(true);
    }finally{
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await cdp.detach();
    }
    await expect(depth).toHaveAttribute('aria-valuenow','0');
  }
  expect(await page.evaluate(()=>getSelection().isCollapsed)).toBe(true);
  await exit.tap();
  await expect(enter).toBeVisible();
  await expect(page.getByRole('button',{name:'Snack',exact:true})).toBeVisible();
  await enter.tap();
  await expect(exit).toBeVisible();
  await page.getByRole('button',{name:'Surface'}).tap();
  await expect(page.getByRole('button',{name:'Submarine dive'})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement===null)).toBe(true);
});

test('iPad patrol buttons cancel native touch gestures and a swipe off Boost cancels the press',async({page,browserName})=>{
  await page.setViewportSize({width:1180,height:820});
  await page.goto('/');
  await page.getByRole('button',{name:'Submarine dive'}).tap();
  await page.getByRole('button',{name:'Enter fullscreen dive'}).tap();
  await expect(page.getByRole('button',{name:'Exit fullscreen dive'})).toBeVisible();

  const boost=page.getByRole('button',{name:'Boost',exact:true});
  await expect(boost).toHaveCSS('touch-action','none');
  const prevented=await boost.evaluateHandle(button=>{
    const results=[];
    button.addEventListener('touchstart',event=>results.push({cancelable:event.cancelable,prevented:event.defaultPrevented}));
    return results;
  });
  if(browserName==='chromium'){
    const {x,y,width,height}=await boost.boundingBox();
    const point={x:x+width/2,y:y+height/2,id:0};
    const cdp=await page.context().newCDPSession(page);
    try{
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      await page.waitForTimeout(650);
      await expect(boost).toBeEnabled();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,y:y-35}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await expect(boost).toBeEnabled();
    }finally{await cdp.detach();}
  }

  await boost.tap();
  await expect(page.locator('.boost')).toBeDisabled();
  const touches=await prevented.jsonValue();
  expect(touches).toHaveLength(browserName==='chromium'?2:1);
  for(const touch of touches)expect(touch.prevented).toBe(touch.cancelable);
  if(browserName==='webkit')expect(touches[0].prevented).toBe(true);
  expect(await page.evaluate(()=>getSelection().isCollapsed)).toBe(true);
});

test('Snack and Space launch multiple pellets while one delivery earns one meal',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  await page.evaluate(()=>localStorage.setItem('little-ocean-hidden',JSON.stringify(Array.from({length:8},(_,i)=>'sample-'+(i+1)))));
  await page.reload();
  await page.getByRole('button',{name:'Submarine dive'}).tap();
  await expect(page.locator('.mission strong')).toHaveText('Feed Silverside school');
  await page.evaluate(()=>{
    const {dive,time,bounds}=window.__littleOcean,a=time*.13;
    dive.sub.position.set(Math.min(10,bounds*.8)*Math.sin(a),1.5+.48*Math.sin(2*a),-7+2.4*Math.cos(a)+2);
  });
  const snack=page.getByRole('button',{name:'Snack',exact:true});
  await expect(snack).toHaveClass(/in-range/);
  const activeFood=()=>page.evaluate(()=>window.__littleOcean.scene.getObjectByName('Patrol food').count);
  await snack.tap();
  await expect.poll(activeFood,{intervals:[25]}).toBe(3);
  await expect(page.getByLabel('1 of 5 fish fed')).toBeVisible();
  await expect.poll(activeFood).toBe(0);

  const pad=await snack.boundingBox();
  await page.mouse.move(pad.x+pad.width/2,pad.y+pad.height/2);
  await page.mouse.down();
  await expect.poll(activeFood,{intervals:[25]}).toBeGreaterThanOrEqual(6);
  await page.mouse.up();
  await expect.poll(activeFood).toBe(0);
  await expect(page.getByLabel('2 of 5 fish fed')).toBeVisible();

  await page.getByLabel('Interactive 3D aquarium with your hand-coloured fish').focus();
  await page.keyboard.down('Space');
  await expect.poll(activeFood,{intervals:[25]}).toBeGreaterThanOrEqual(6);
  await page.keyboard.up('Space');
  await expect(page.getByLabel('3 of 5 fish fed')).toBeVisible();
});
