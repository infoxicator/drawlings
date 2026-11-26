import lionV2 from './lion-v2-clip.json' with {type:'json'};
import buffaloV2 from './buffalo-v2-clip.json' with {type:'json'};
import LEGACY_ZOO from './zoo-legacy-definitions.json' with {type:'json'};
import React,{useId,useMemo} from 'react';
import {ALL_TYPES as TYPES,outlineSVG,demoCanvas,toPaper,bodyOutline} from './fish.js';
export default function FishArt({fish,plain=false,className=''}){
 const id=useId().replace(/:/g,'');let t=TYPES[fish.type];
 if(fish.artwork&&t.habitat==='zoo'){
  if((fish.modelVersion??1)===1)t=LEGACY_ZOO[fish.type];
  else if(fish.type==='lion'&&fish.modelVersion===2)t=lionV2;
  else if(fish.type==='buffalo'&&fish.modelVersion===2)t=buffaloV2;
 }
 const art=useMemo(()=>fish.artwork||(!plain?demoCanvas(fish.type,fish.palette||0,fish.name).toDataURL():null),[fish.artwork,fish.type,fish.palette,fish.name,plain]);
 return <svg className={`fish-art ${className}`} viewBox="0 0 1000 640" role="img" aria-label={plain?`${t.label} colouring template`:`${fish.name||t.label}, a hand-coloured ${t.label.toLowerCase()}`}><defs><clipPath id={id}><polygon points={(t.outline||bodyOutline(fish.type)).map(p=>toPaper(p).join(',')).join(' ')}/>{t.nose&&<ellipse cx={toPaper([t.nose.x,t.nose.y])[0]} cy={toPaper([t.nose.x,t.nose.y])[1]} rx={t.nose.width*1000/3.3} ry={t.nose.height*1000/3.3}/>}{t.fins.map((p,i)=><polygon key={i} points={p.map(p=>toPaper(p).join(',')).join(' ')}/>)}</clipPath></defs>{art&&<image href={art} width="1000" height="640" clipPath={`url(#${id})`}/>}{plain&&<g dangerouslySetInnerHTML={{__html:outlineSVG(fish.type,'#fffefa','#345257')}}/>}</svg>;
}
export function downloadTemplate(type){const a=document.createElement('a');a.href=`/templates/${type}.svg`;a.download=`little-ocean-${type}-template.svg`;a.click();}
export function printTemplate(type){
 const w=window.open('','_blank','width=1000,height=760');if(!w)throw new Error('Allow pop-ups to open the printable template, or use Download.');
 w.document.write(`<!doctype html><html><head><title>Little Ocean — ${TYPES[type].label} template</title><style>@page{size:A4 landscape;margin:8mm}body{margin:0;background:white}img{display:block;width:100%;max-height:185mm;object-fit:contain}button{margin:12px;padding:10px 20px;cursor:pointer}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Print this template</button><img src="${location.origin}/templates/${type}.svg" alt="${TYPES[type].label} colouring template"/></body></html>`);w.document.close();
 w.document.querySelector('img').onload=()=>{w.focus();w.print();};
}
