// Rasterise and print the approved SVGs with the same SVG clipping engine used by the app.
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {chromium} from '@playwright/test';
import {CHRISTMAS_TYPES} from '../../src/templateCodes.js';
const root=path.resolve(import.meta.dirname,'../..'), dest=path.join(root,'public/templates');
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1208,height:848},deviceScaleFactor:2});
 const pages=[];
 for(const kind of CHRISTMAS_TYPES){
  const svg=await fs.readFile(path.join(root,'output/christmas-sheets/svg',kind+'.svg'),'utf8');
  await fs.writeFile(path.join(dest,kind+'.svg'),svg);
  await page.setContent('<style>*{margin:0}svg{display:block}</style>'+svg);
  await page.screenshot({path:path.join(dest,kind+'.png')});
  pages.push('<section>'+svg+'</section>');
 }
 execFileSync('python3',['-m','zipfile','-c','little-north-pole-png-pack.zip',...CHRISTMAS_TYPES.map(kind=>kind+'.png')],{cwd:dest});
 await page.setContent('<title>Little North Pole colouring sheets</title><style>@page{size:A4 landscape;margin:8mm}*{margin:0}section{break-after:page}section:last-child{break-after:auto}svg{width:100%;height:193mm;display:block}</style>'+pages.join(''));
 await page.pdf({path:path.join(dest,'little-north-pole-colouring-pack.pdf'),preferCSSPageSize:true,printBackground:true});
}finally{await browser.close();}
