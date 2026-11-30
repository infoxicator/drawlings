import {chromium} from '@playwright/test';
import {writeFile} from 'node:fs/promises';

// Paired scanner outputs for the exact same synthetic camera bytes.
const out=process.argv[2]||'output/verification/christmas/round-six',browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();await page.goto(process.env.PLAYWRIGHT_BASE_URL||'http://localhost:5173');
 await page.getByRole('button',{name:'Colouring sheets',exact:true}).click();
 const rows=[];
 for(const type of ['santa','reindeer','snowman','elf','penguin','polarbear','gingerbread','snowyowl']){
  for(const exposure of (type==='santa'?['combined','curl','shadow','warm']:['combined'])){
  const result=await page.evaluate(async({type,exposure})=>{
   const {winterPhonePhoto,measurePhoneColour}=await import('/tests/fixtures/winterPhone.js');
   const {imageFrom}=await import('/tests/fixtures/markerPhotos.js');
   const {identifyTemplate}=await import('/src/identifyTemplate.js'),{rectify}=await import('/src/scan.js');
   const {rectifyChristmasPhoto}=await import('/src/christmasPhoto.js');
   const {jpeg,reference}=await winterPhonePhoto(type,exposure),photo=await imageFrom(jpeg),fit=identifyTemplate(photo);
   if(fit.type!==type||fit.alignment!=='automatic')throw Error('Unaligned '+type);
   const old=rectify(photo,fit.corners),updated=await rectifyChristmasPhoto(photo,fit.corners,type);
   const before=await measurePhoneColour(type,reference,old.toDataURL()),after=await measurePhoneColour(type,reference,updated.toDataURL());
   const strip=document.createElement('canvas');strip.width=720;strip.height=200;const g=strip.getContext('2d');
   const first=await imageFrom(before.crop),second=await imageFrom(after.crop);g.imageSmoothingEnabled=false;
   g.drawImage(first,0,0,120,100,0,0,240,200);g.drawImage(first,120,0,120,100,240,0,240,200);g.drawImage(second,120,0,120,100,480,0,240,200);
   delete before.crop;delete after.crop;
   return {type,exposure,before,after,strip:strip.toDataURL(),photo:jpeg};
  },{type,exposure});
  for(const [key,extension] of [['strip','png'],['photo','jpg']]){
   await writeFile(out+'/'+type+(exposure==='combined'?'':'-'+exposure)+'-'+key+'.'+extension,Buffer.from(result[key].split(',')[1],'base64'));delete result[key];
  }
  rows.push(result);
  }
 }
 await writeFile(out+'/paired-colour.json',JSON.stringify(rows,null,2)+'\n');
}finally{await browser.close();}
