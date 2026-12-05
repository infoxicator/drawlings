import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {CHRISTMAS_TYPES} from '../src/templateCodes.js';

async function openVillage(page){
 await page.goto('/');await page.getByRole('button',{name:'Christmas',exact:true}).click();
 await page.waitForFunction(()=>window.__littleChristmas?.ready);
}
test('four candy cane rounds visit the Christmas friends before returning to the workshop',async({page},info)=>{
 test.setTimeout(240000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await openVillage(page);
 const stage=page.getByRole('region',{name:'Snowy village'});
 const portrait=name=>stage.screenshot({path:info.outputPath(name+'.png')});
 await portrait('village');
 const chimes=page.getByRole('button',{name:'Play winter chimes'});
 await chimes.click();await expect(page.getByRole('button',{name:'Mute winter chimes'})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Mute winter chimes'}).click();
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Save christmas picture'}).click();
 expect((await download).suggestedFilename()).toMatch(/\.png$/);
 await page.getByRole('button',{name:'Gather for treats'}).click();
 expect(await page.evaluate(()=>window.__littleChristmas.feedCount)).toBe(1);
 await page.getByRole('button',{name:'Pause christmas'}).click();
 const point=await page.evaluate(()=>{
  const s=window.__littleChristmas,p=s.animals[0].group.position.clone();p.y+=1;
  p.project(s.camera);const b=s.renderer.domElement.getBoundingClientRect();
  return [b.left+(p.x+1)*b.width/2,b.top+(1-p.y)*b.height/2];
 });
 await page.mouse.click(...point);await expect(page.getByRole('button',{name:'Pause christmas'})).toBeVisible();
 expect(await page.evaluate(()=>window.__littleChristmas.petCount)).toBe(1);
 await page.getByRole('button',{name:'Sleigh patrol'}).click();
 await expect(page.getByRole('button',{name:'Leave sleigh'})).toBeVisible();
 const canvas=page.getByLabel('Interactive 3D North Pole'),pos=()=>page.evaluate(()=>window.__littleChristmas.patrol.vehicle.position.x);
 await portrait('course');
 const initial=await pos();await canvas.focus();await page.keyboard.down('w');await page.keyboard.press('Shift');
 await expect(page.locator('.gate-points').first()).toContainText('+4');
 await expect(page.locator('.mission .safari-stop')).toHaveText(/Grove|Meadow|Green/);
 await portrait('star-ring');
 await expect(page.locator('.coin-points').first()).toContainText('+1');
 await page.keyboard.up('w');await portrait('pickup');expect(await pos()).toBeGreaterThan(initial+1.5);
 const helm=await page.getByRole('button',{name:/Steer sleigh/}).boundingBox();
 const heading=()=>page.evaluate(()=>window.__littleChristmas.patrol.vehicle.rotation.y);
 const yaw=await heading();await page.mouse.move(helm.x+helm.width*.8,helm.y+helm.height*.24);await page.mouse.down();
 await expect.poll(heading).toBeLessThan(yaw-.12);await page.mouse.up();
 expect(Number(await page.locator('.wallet b').innerText())).toBeGreaterThan(0);
 async function finishTrip(capture){
  const names=[],progress=page.getByRole('progressbar',{name:'Candy canes given'});
  await expect(progress).toHaveAttribute('max','12');
  for(let i=1;i<=12;i++){
   names.push(await page.locator('.mission strong').innerText());
   await expect(page.locator('.safari-stop')).toContainText('Round '+Math.ceil(i/3)+'/4');
   const treat=page.getByRole('button',{name:'Feed',exact:true});
   if(!await page.locator('.snack.in-range').count())await page.locator('.mission-guide').click();
   await expect(treat).toHaveClass(/in-range/,{timeout:30000});
   if(capture&&i===1){await canvas.focus();await page.keyboard.press('Space');await portrait('candy-cane-in-flight');}
   else await treat.click();
   await expect(progress).toHaveAttribute('value',String(i));
   if(capture&&i===1)await portrait('delivery');
  }
  expect(new Set(names.slice(0,8)).size).toBe(8);
  await page.getByRole('button',{name:'Dock',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Feeding route complete!'})).toBeVisible({timeout:30000});
  await expect.poll(()=>page.evaluate(()=>window.__littleChristmas.patrol.vehicle.position.y)).toBeLessThan(.06);
 }
 await finishTrip(true);
 await expect(page.locator('.sleigh-tally')).toHaveText(/12 candy canes given · [1-9]\d* rings? flown/);
 await portrait('workshop');
 await page.getByRole('button',{name:/Star sprite/}).click();
 await page.getByRole('button',{name:/Polished runners/}).click();
 await expect(page.getByRole('button',{name:/Polished runners/})).toBeDisabled();
 await portrait('upgrades');
 await expect(page.getByRole('button',{name:/Star sprite/})).toBeDisabled();
 expect(await page.evaluate(()=>{
  const scene=window.__littleChristmas;
  return scene.scene.getObjectByName('Star sprite').position.distanceTo(scene.patrol.vehicle.position);
 })).toBeLessThan(1.5);
 await page.getByRole('button',{name:'Leave sleigh'}).click();await openVillage(page);
 await page.getByRole('button',{name:'Sleigh patrol'}).click();
 await expect(page.locator('.mission-type')).toContainText('02');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('little-north-pole-sleigh-v1')).buddy)).toBe(true);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('little-north-pole-sleigh-v1')).motor)).toBe(true);
 await finishTrip(false);
 await page.getByRole('button',{name:/Candy cane sack/}).click();
 await expect(page.getByRole('button',{name:/Candy cane sack/})).toBeDisabled();
 await portrait('all-upgrades');
 await page.getByRole('button',{name:'Next patrol'}).click();
 await expect(page.locator('.mission-type')).toContainText('03');
 await expect(page.getByRole('progressbar',{name:'Candy canes given'})).toHaveAttribute('max','16');
 await openVillage(page);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('little-north-pole-sleigh-v1'))))
  .toMatchObject({trips:2,motor:true,buddy:true,feeder:true});
 expect(errors).toEqual([]);
});
test('a coloured, rotated Christmas photo aligns, persists and reopens in the orbit inspector',async({page})=>{
 await openVillage(page);await page.getByRole('button',{name:'Colouring sheets'}).click();
 await expect(page.getByRole('button',{name:'Print sheet'})).toHaveCount(8);
 await expect(page.getByRole('link',{name:/^Download .* PNG$/})).toHaveCount(8);
 for(const [label,filename] of [['All sheets (PDF)','little-north-pole-colouring-pack.pdf'],['All PNGs (ZIP)','little-north-pole-png-pack.zip']]){
  const download=page.waitForEvent('download');await page.getByRole('link',{name:label}).click();
  const file=await download;expect(await file.failure()).toBeNull();expect(file.suggestedFilename()).toBe(filename);
 }
 const data=await page.evaluate(async()=>{
  const {markerPhoto}=await import('/tests/fixtures/markerPhotos.js');
  return (await markerPhoto('snowman',{tilted:true,turns:1,scale:2,mime:'image/jpeg'})).data;
 });
 await page.getByRole('button',{name:'Bring a friend to life'}).click();
 await page.evaluate(()=>{
  const proto=CanvasRenderingContext2D.prototype,read=proto.getImageData;
  let photoReads=0,openedCornerEditor=false;
  const observer=new MutationObserver(()=>{if(document.querySelector('.scan-image'))openedCornerEditor=true;});
  observer.observe(document.querySelector('.creator-modal'),{childList:true,subtree:true});
  proto.getImageData=function(...args){if(args[2]*args[3]>=100000)photoReads++;return read.apply(this,args);};
  window.endScanReadCheck=()=>{proto.getImageData=read;observer.disconnect();return {photoReads,openedCornerEditor};};
 });
 await page.getByLabel('Upload coloured Christmas template').setInputFiles({name:'Frost.jpg',mimeType:'image/jpeg',buffer:Buffer.from(data.split(',')[1],'base64')});
 await page.locator('.modal-backdrop').click({position:{x:6,y:6}});
 await expect(page.getByText('Automatically aligned from all four corner markers.')).toBeVisible();
 await expect(page.locator('.review-preview [data-ready=true]')).toBeVisible();
 expect(await page.evaluate(()=>window.endScanReadCheck())).toEqual({photoReads:0,openedCornerEditor:false});
 await page.locator('#fish-name').fill('Mia’s snowman');await page.getByRole('button',{name:'Add to the village'}).click();
 await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.waitForFunction(()=>window.__littleChristmas?.animals.length===9);
 expect(await page.evaluate(()=>new Set(window.__littleChristmas.animals.map(a=>a.home.toArray().join(','))).size)).toBe(9);
 const marks=await page.evaluate(async()=>{
  const img=new Image();img.src=window.__littleChristmas.animals.find(a=>a.f.name==='Mia’s snowman').f.artwork;await img.decode();
  const paper=document.createElement('canvas');paper.width=img.width;paper.height=img.height;
  const ctx=paper.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0);
  return [[460,350],[620,350]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
 });
 expect(marks[0][0]).toBeGreaterThan(marks[0][1]*1.3);
 expect(marks[1][1]).toBeGreaterThan(marks[1][0]*1.5);
 await openVillage(page);await page.getByRole('button',{name:'Collection',exact:true}).click();
 await expect(page.getByRole('region',{name:'Christmas collection'}).getByRole('button')).toHaveCount(9);
 await page.getByRole('button',{name:/Mia’s snowman/}).click();
 await expect(page.getByRole('dialog').locator('[data-ready=true]')).toBeVisible();
 await page.getByLabel('Close friend details').click();
 await page.getByRole('navigation',{name:'Worlds'}).getByRole('button',{name:'Aquarium'}).click();
 await page.getByRole('navigation',{name:'Aquarium views'}).getByRole('button',{name:'Collection'}).click();
 await expect(page.getByRole('button',{name:/Mia’s snowman/})).toHaveCount(0);
});
test('all eight isolated coats carry the scanned handwriting into WebGL',async({page},info)=>{
 await openVillage(page);await page.getByRole('button',{name:'Colouring sheets'}).click();
 const result=await page.evaluate(async types=>{
  const {createChristmasScene}=await import('/src/christmasScene.js');
  const {markerPhoto,imageFrom}=await import('/tests/fixtures/markerPhotos.js');
  const {identifyTemplate}=await import('/src/identifyTemplate.js');
  const {rectify}=await import('/src/scan.js');
  const {ALL_TYPES}=await import('/src/fish.js');
  const {christmasOutlineSVG}=await import('/src/christmasArt.js');
  const host=document.createElement('div');Object.assign(host.style,{width:'380px',height:'300px',position:'fixed',top:'0',left:'0'});document.body.append(host);
  const engine=createChristmasScene(host,{preview:true,onError:e=>{throw e;}});
  const gallery=document.createElement('canvas');gallery.width=4*380;gallery.height=4*330;const ctx=gallery.getContext('2d');
  ctx.fillStyle='#e8eff2';ctx.fillRect(0,0,gallery.width,gallery.height);
  const rear=document.createElement('canvas');rear.width=gallery.width;rear.height=gallery.height;
  const back=rear.getContext('2d');back.fillStyle='#e8eff2';back.fillRect(0,0,rear.width,rear.height);
  const findings=[];let i=0;
  async function portrait(){
   const url=URL.createObjectURL(await engine.captureBlob());
   try{return await imageFrom(url);}finally{URL.revokeObjectURL(url);}
  }
  try{
   for(const type of types){
    const def=ALL_TYPES[type],palette={...def.palette};
    for(const key of Object.keys(palette))if(key!=='ink'&&key!=='skin')palette[key]=({body:'#61bbac',suit:'#bd76ae',fur:'#9cd2cc',trim:'#ffdb9d'})[key]??palette[key];
    const art=await imageFrom('data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="640">'+christmasOutlineSVG(type,{...def,palette},{coloured:true})+'</svg>'));
    const marks={santa:[450,420],reindeer:[345,331],snowman:[449,510],elf:[466,343],penguin:[446,465],polarbear:[240,340],gingerbread:[450,423],snowyowl:[234,170]};
    const [mx,my]=marks[type];
    const fixture=await markerPhoto(type,{tilted:true,paint(g){
     g.drawImage(art,0,0);g.save();g.translate(mx,my);g.strokeStyle='#be187b';g.lineWidth=7;g.lineCap=g.lineJoin='round';
     g.stroke(new Path2D('M20 -24V6Q20 21 7 18Q1 16 0 11 M41 -3C25 -7 23 21 39 17C52 14 53 -2 41 -3 M58 -5Q60 19 73 3L79 -7L67 24Q62 38 52 26'));g.restore();
    }});
    const fit=identifyTemplate(fixture.image);if(fit.alignment!=='automatic')throw Error(type+' alignment failed');
    const photo=rectify(fixture.image,fit.corners).toDataURL();
    const residual=Math.max(...fit.corners.map((p,k)=>Math.hypot((p[0]-fixture.expected[k][0])*fixture.image.width,(p[1]-fixture.expected[k][1])*fixture.image.height)));
    const counts=[];
    for(const painted of [false,true]){
     await engine.setFish([{id:type,type,...(painted?{artwork:photo}:{})}]);
     await new Promise(requestAnimationFrame);
     const front=await portrait();
     const ox=i%4*380,oy=(Math.floor(i/4)*2+Number(painted))*330;
     ctx.drawImage(front,ox,oy,380,300);ctx.fillStyle='#263b4d';ctx.font='16px system-ui';ctx.fillText(def.label+(painted?' · Joy':''),ox+12,oy+319);
     const rgba=ctx.getImageData(ox,oy,380,300).data;let ink=0;
     for(let p=0;p<rgba.length;p+=4)if(rgba[p]>110&&rgba[p]>rgba[p+1]*1.9&&rgba[p+2]>rgba[p+1]*1.65)ink++;
     counts.push(ink);
     const group=engine.state.animals[0].group;group.rotation.y=Math.PI*.96;
     back.drawImage(await portrait(),ox,oy,380,300);group.rotation.y=0;
     back.fillStyle='#263b4d';back.font='16px system-ui';back.fillText(def.label+(painted?' · reverse of drawing':' · reverse'),ox+12,oy+319);
    }
    findings.push({type,residual,ink:counts[1]});i++;
   }
  }finally{engine.dispose();host.remove();}
  return {findings,image:gallery.toDataURL(),reverse:rear.toDataURL()};
 },CHRISTMAS_TYPES);
 await fs.writeFile(info.outputPath('christmas-coats.png'),Buffer.from(result.image.split(',')[1],'base64'));
 await fs.writeFile(info.outputPath('christmas-reverse.png'),Buffer.from(result.reverse.split(',')[1],'base64'));
 for(const finding of result.findings){expect(finding.residual,finding.type).toBeLessThan(3);expect(finding.ink,finding.type).toBeGreaterThan(9);}
});

test('the digital pencil keeps its strokes when the artist returns from the 3D preview',async({page})=>{
 await openVillage(page);await page.getByRole('button',{name:'Bring a friend to life'}).click();
 await page.getByRole('button',{name:'Draw on screen'}).click();
 await page.getByRole('button',{name:/Gingerbread Friend/}).click();await page.getByRole('button',{name:'Start colouring'}).click();
 const sheet=page.getByLabel('Draw colours and handwriting on your friend'),b=await sheet.boundingBox();
 await page.mouse.move(b.x+b.width*.47,b.y+b.height*.52);await page.mouse.down();
 await page.mouse.move(b.x+b.width*.55,b.y+b.height*.60,{steps:8});await page.mouse.up();
 const sample=()=>sheet.evaluate(c=>Array.from(c.getContext('2d').getImageData(510,358,1,1).data));
 const pixel=await sample();expect(pixel[0]).toBeGreaterThan(pixel[1]*1.5);
 await page.getByRole('button',{name:'See my friend in 3D'}).click();
 await expect(page.getByRole('button',{name:'Add to the village'})).toBeEnabled();
 await page.getByRole('button',{name:'Back to my drawing'}).click();await expect.poll(sample).toEqual(pixel);
 await page.getByRole('button',{name:'See my friend in 3D'}).click();
 await page.getByRole('button',{name:'Add to the village'}).click();
 await page.waitForFunction(()=>window.__littleChristmas?.animals.length===9);
 expect(await page.evaluate(()=>new Set(window.__littleChristmas.animals.map(a=>a.slot)).size)).toBe(9);
});

test('a hidden panel inherits its own ink, and the reverse of a head excludes its printed eyes',async({page})=>{
 await openVillage(page);
 const colors=await page.evaluate(async()=>{
  const {colourZooPanels}=await import('/src/zooDrawing.js');
  const {ALL_TYPES,toPaper}=await import('/src/fish.js');
  const santa=window.__littleChristmas.animals.find(a=>a.f.type==='santa');
  const layout=JSON.parse(santa.model.getObjectByName('Animal_santa').userData.drawingPanels),def=ALL_TYPES.santa;
  const c=document.createElement('canvas');c.width=1000;c.height=640;const g=c.getContext('2d');
  for(const p of def.parts){
   g.beginPath();p.points.forEach((q,i)=>g[i?'lineTo':'moveTo'](...toPaper(q)));
   g.fillStyle=({Head:'#19aa84',CoatCenterTrim:'#159eac',Belt:'#e2ab44'})[p.name]??'#9b32a5';g.fill();
  }
  const e=def.eyes[0],[x,y]=toPaper([e.x,e.y]);g.fillStyle='black';g.beginPath();g.ellipse(x,y,e.rx*1000/3.3,e.ry*1000/3.3,0,0,Math.PI*2);g.fill();
  const result=colourZooPanels(c,'santa',layout).getContext('2d');
  const pixel=(p,x,y)=>Array.from(result.getImageData(Math.round(x-p.source[0]+p.at[0]),Math.round(y-p.source[1]+p.at[1]),1,1).data).slice(0,3);
  const head=layout.panels.find(p=>p.names[0]==='Head'&&!p.reverse),rear=layout.panels.find(p=>p.names[0]==='Head'&&p.reverse);
  const body=layout.panels.find(p=>p.names[0]==='Body'&&!p.reverse);
  const back=layout.panels.find(p=>p.names[0]==='Body'&&p.reverse);
  return [pixel(head,x,y),pixel(rear,x,y),pixel(head,head.source[0]+4,head.source[1]+4),
   pixel(body,500,387),pixel(back,500,387),pixel(body,420,441),pixel(back,420,441),pixel(back,500,441)];
 });
 expect(colors.slice(0,4)).toEqual([[0,0,0],[25,170,132],[25,170,132],[21,158,172]]);
 for(const [i,v] of [155,50,165].entries())expect(Math.abs(colors[4][i]-v)).toBeLessThan(16);
 expect(colors.slice(5)).toEqual([[226,171,68],[226,171,68],[226,171,68]]);
});

test.describe('phone sleigh controls',()=>{
 test.use({viewport:{width:390,height:844},hasTouch:true,isMobile:async({browserName},use)=>use(browserName!=="firefox")});
 test('a held touch steers through the course and fullscreen keeps the helm reachable',async({page,browserName},info)=>{
  await openVillage(page);
  await page.getByRole('button',{name:'Sleigh patrol'}).tap();
  const helm=page.getByRole('button',{name:/Steer sleigh/});
  await page.getByRole('button',{name:'Enter fullscreen sleigh'}).tap();
  await expect(page.getByRole('button',{name:'Exit fullscreen sleigh'})).toBeVisible();
  await helm.waitFor();await helm.scrollIntoViewIfNeeded();
  const box=await helm.boundingBox();
  const read=()=>page.evaluate(()=>{
   const v=window.__littleChristmas.patrol.vehicle;
   return {x:v.position.x,z:v.position.z,heading:v.rotation.y};
  });
  const start=await read(),cdp=browserName==='chromium'?await page.context().newCDPSession(page):null;
  const finger={x:box.x+box.width*.69,y:box.y+box.height*.24,id:1};
  try{
   if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});
   else{await page.touchscreen.tap(finger.x,finger.y);await page.mouse.move(finger.x,finger.y);await page.mouse.down();}
   await expect.poll(async()=>(await read()).heading).toBeLessThan(start.heading-.16);
   await expect.poll(async()=>{const p=await read();return Math.hypot(p.x-start.x,p.z-start.z);}).toBeGreaterThan(.35);
  }finally{if(cdp){await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}else await page.mouse.up();}
  await expect(helm.locator('.helm-thumb')).toHaveCSS('transform','none');
  expect(await page.evaluate(()=>getSelection().isCollapsed)).toBe(true);
  await page.evaluate(()=>{
   const {patrol}=window.__littleChristmas,friend=patrol.activeTarget();
   patrol.vehicle.position.x=friend.group.position.x;
   patrol.vehicle.position.z=friend.group.position.z+2;
  });
  const feed=page.getByRole('button',{name:'Feed',exact:true});
  await expect(feed).toHaveClass(/in-range/);
  await feed.evaluate(button=>{
   // Touch can still arrive when the browser omits the corresponding pointer press.
   button.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch')event.stopPropagation();
   },{once:true});
  });
  await feed.tap();
  await expect(page.getByRole('progressbar',{name:'Candy canes given'})).toHaveAttribute('value','1');
  await page.getByRole('button',{name:'Boost',exact:true}).tap();
  await expect(page.locator('.boost')).toBeDisabled();
  await expect(helm).toBeInViewport();
  await page.screenshot({path:info.outputPath('touch-helm.png')});
  await page.getByRole('button',{name:'Exit fullscreen sleigh'}).tap();
  await page.getByRole('button',{name:'Leave sleigh'}).tap();
  await expect(page.getByRole('button',{name:'Sleigh patrol'})).toBeVisible();
 });
});

test('visiting characters receive candy canes when the family has hidden every sample',async({page})=>{
 await page.goto('/');
 await page.evaluate(types=>localStorage.setItem('little-christmas-hidden',JSON.stringify(types.map(t=>'christmas-sample-'+t))),CHRISTMAS_TYPES);
 await openVillage(page);
 await page.getByRole('button',{name:'Sleigh patrol'}).click();
 await expect(page.locator('.mission')).toContainText('Feed Workshop elf');
 const exists=()=>page.evaluate(()=>!!window.__littleChristmas.scene.getObjectByName('Visiting workshop elf'));
 expect(await exists()).toBe(true);
 await page.locator('.mission-guide').click();
 await expect(page.locator('.snack')).toHaveClass(/in-range/,{timeout:30000});
 await page.getByRole('button',{name:'Feed',exact:true}).click();
 await expect(page.getByRole('progressbar',{name:'Candy canes given'})).toHaveAttribute('value','1');
 await expect(page.locator('.mission strong')).not.toHaveText('Feed Workshop elf');
 expect(await page.evaluate(()=>window.__littleChristmas.petCount)).toBe(1);
 await page.getByRole('button',{name:'Leave sleigh'}).click();
 expect(await exists()).toBe(false);
 expect(await page.evaluate(()=>window.__littleChristmas.animals.length)).toBe(0);
});
