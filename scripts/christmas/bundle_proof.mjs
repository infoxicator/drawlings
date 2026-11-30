// Run against a local Vite production preview of dist. Each stage reports newly
// requested JS/JSON, plus the gzip size of those same files for comparison.
import {chromium} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {CHRISTMAS_TYPES} from '../../src/templateCodes.js';

const base=process.env.PLAYWRIGHT_BASE_URL||'http://localhost:4173';
const browser=await chromium.launch({channel:'chrome'}),report={};
const christmasFiles=/christmas(?:Scene|-definitions)|sleighPatrol|santa-sleigh/i;
const christmasModels=CHRISTMAS_TYPES.map(t=>'/models/'+t+'.glb');
const zooFiles=/\/Zoo-[^/]+\.js|zoo-definitions|zoo-habitat\.glb/;
try{
 for(const direct of [false,true]){
  const page=await browser.newPage(),errors=[];let seen=new Set();
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&m.text().includes('WebGL'))errors.push(m.text());});
  page.on('response',r=>{if(new URL(r.url()).origin===new URL(base).origin&&r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.goto(base);
  async function record(stage,ready){
   await page.locator(ready).waitFor();await page.waitForLoadState('networkidle');
   const urls=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname));
   const additions=[...new Set(urls.filter(p=>!seen.has(p)&&/^\/(assets|models)\//.test(p)))];
   seen=new Set(urls);
   const modules=[];
   for(const url of additions.filter(p=>/\.(js|json)$/.test(p))){
    const bytes=await readFile('dist'+url);
    modules.push({url,bytes:bytes.length,gzip:gzipSync(bytes).length});
   }
   report[stage]={jsAndJson:modules.reduce((n,m)=>n+m.bytes,0),gzip:modules.reduce((n,m)=>n+m.gzip,0),
    modules,models:additions.filter(p=>p.endsWith('.glb'))};
   return additions;
  }
  const ocean=await record(direct?'aquariumFresh':'aquarium','[data-ready=true]');
  assert(!ocean.some(p=>christmasFiles.test(p)||christmasModels.includes(p)||zooFiles.test(p)));
  if(!direct){
   await page.getByRole('button',{name:'Zoo',exact:true}).click();
   const zoo=await record('zoo','[data-animal-count="8"][data-ready=true]');
   assert(zoo.some(p=>p.includes('zoo-definitions')));assert(!zoo.some(p=>christmasFiles.test(p)||christmasModels.includes(p)));
  }
  await page.getByRole('button',{name:'Christmas',exact:true}).click();
  await page.getByRole('region',{name:'Your Little North Pole habitat'}).waitFor();
  const winter=await record(direct?'christmasDirect':'christmas','[data-animal-count="8"][data-ready=true]');
  assert(winter.some(p=>p.includes('christmas-definitions'))&&winter.some(p=>p.includes('christmasScene')));
  assert(christmasModels.every(p=>winter.includes(p)));assert(!winter.some(p=>/sleighPatrol|santa-sleigh/.test(p)||zooFiles.test(p)));
  await page.getByRole('button',{name:'Sleigh patrol'}).click();await page.getByRole('button',{name:'Leave sleigh'}).waitFor();
  const sleigh=await record(direct?'sleighDirect':'sleigh','.mission');
  assert(sleigh.some(p=>p.includes('sleighPatrol'))&&sleigh.includes('/models/santa-sleigh.glb'));assert.deepEqual(errors,[]);
  await page.close();
 }
 await writeFile(process.argv[2]||'output/verification/christmas/network-after.json',JSON.stringify(report,null,2)+'\n');
}finally{await browser.close();}
