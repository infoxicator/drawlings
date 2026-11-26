import {test,expect} from '@playwright/test';
import fs from 'node:fs';

for(const {type,legacyModel} of [...['tropical','puffer','dolphin','jellyfish'].map(type=>({type})),{type:'tropical',legacyModel:'angel'},{type:'tropical',legacyModel:'tropical'}]){
 test(`${legacyModel?`legacy-${legacyModel}`:type}: removes printed contours and preserves coloured contours, handwriting, and faces`,async({page})=>{
  await page.goto('/');
  const result=await page.evaluate(async({type,legacyModel})=>{
   const {outlineSVG,ALL_TYPES:TYPES,toPaper}=await import('/src/fish.js');
   const {cleanTemplateTexture}=await import('/src/textureCleanup.js');
   let templateType=type;
   if(legacyModel){
    const angel=legacyModel==='angel',reef=TYPES.tropical;templateType='legacy-check';
    TYPES[templateType]={...reef,outline:reef.outline.map(([x,y])=>[x*(angel?.9:1),-y*(angel?1.04:1)]),fins:reef.fins.map((fin,i)=>fin.map(([x,y])=>[x*(angel&&i===0?.94:1),-y])),eye:angel?[.58,.42,.17]:[.64,.40,.165],mouth:angel?{x:.923,y:.536,projection:.032}:{...reef.mouth,y:-reef.mouth.y}};
   }
   const image=await new Promise(resolve=>{const image=new Image();image.onload=()=>resolve(image);image.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="640"><rect width="1000" height="640" fill="white"/>${outlineSVG(templateType)}</svg>`);});
   const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=640;
   const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
   // Coloured pencil marks run across the printed contour, including dark blue.
   const colours=['#e74765','#35475c','#1b995c'];
   colours.forEach((colour,i)=>{ctx.strokeStyle=colour;ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(20,200+i*50);ctx.lineTo(980,200+i*50);ctx.stroke();});
   ctx.strokeStyle='black';ctx.lineWidth=4;ctx.strokeText('MY FISH',450,310);
   const before=ctx.getImageData(0,0,1000,640).data,clean=cleanTemplateTexture(canvas,type,legacyModel),after=clean.getContext('2d').getImageData(0,0,1000,640).data;
   let removed=0,coloured=0,changedColoured=0,interiorChanges=0;
   const colourBytes=colours.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)));
   for(let i=0;i<before.length;i+=4){
    if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])removed++;
    if(colourBytes.some(c=>c.every((v,k)=>before[i+k]===v))){coloured++;if(![0,1,2].every(k=>before[i+k]===after[i+k]))changedColoured++;}
   }
   // Eyes are printed facial details, distinct from the silhouette guides.
   const eyes=type==='jellyfish'?[-.22,.22].map(x=>toPaper([x,.4])):[toPaper(TYPES[templateType].eye)];
   for(const [xx,yy] of eyes)for(let y=Math.round(yy)-6;y<=Math.round(yy)+6;y++)for(let x=Math.round(xx)-6;x<=Math.round(xx)+6;x++){
    const i=(y*1000+x)*4;if(![0,1,2].every(k=>before[i+k]===after[i+k]))interiorChanges++;
   }
   const stillOriginal=ctx.getImageData(0,0,1000,640).data;
   const unchangedOriginal=before.every((v,i)=>v===stillOriginal[i]);
   return {removed,coloured,changedColoured,interiorChanges,unchangedOriginal,png:clean.toDataURL()};
  },{type,legacyModel});
  expect(result.removed).toBeGreaterThan(500);
  expect(result.coloured).toBeGreaterThan(10000);
  expect(result.changedColoured).toBe(0);
  expect(result.interiorChanges).toBe(0);
  expect(result.unchangedOriginal).toBe(true);
  fs.mkdirSync('output/verification',{recursive:true});
  fs.writeFileSync(`output/verification/${type}-clean-template.png`,Buffer.from(result.png.split(',')[1],'base64'));
 });
}
