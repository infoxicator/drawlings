import {christmasOutlineSVG} from './christmasArt.js';
import React,{useId,useMemo} from 'react';
import {ALL_TYPES as TYPES,outlineSVG,demoCanvas,toPaper,bodyOutline} from './artCatalogue.js';
export default function FishArt({fish,plain=false,className='',definition}){
 const id=useId().replace(/:/g,'');const t=definition||TYPES[fish.type];
 const art=useMemo(()=>fish.artwork||(!plain&&t.habitat!=='christmas'?demoCanvas(fish.type,fish.palette||0,fish.name).toDataURL():null),[fish.artwork,fish.type,fish.palette,fish.name,plain]);
 if(t.habitat==='christmas'){
  const shapes=t.parts.filter(p=>!p.clipTo);
  return <svg className={`fish-art ${className}`} viewBox="0 0 1000 640" role="img" aria-label={t.label}>
   {art?<><defs><clipPath id={id}>{shapes.map(p=><polygon key={p.name} points={p.points.map(x=>toPaper(x).join(',')).join(' ')}/>)}</clipPath></defs><image href={art} width="1000" height="640" clipPath={`url(#${id})`}/></>:
    <g dangerouslySetInnerHTML={{__html:christmasOutlineSVG(id,t,{coloured:!plain})}}/>}
  </svg>;
 }
 return <svg className={`fish-art ${className}`} viewBox="0 0 1000 640" role="img" aria-label={plain?`${t.label} colouring template`:`${fish.name||t.label}, a hand-coloured ${t.label.toLowerCase()}`}><defs><clipPath id={id}><polygon points={(t.outline||bodyOutline(fish.type)).map(p=>toPaper(p).join(',')).join(' ')}/>{t.nose&&<ellipse cx={toPaper([t.nose.x,t.nose.y])[0]} cy={toPaper([t.nose.x,t.nose.y])[1]} rx={t.nose.width*1000/3.3} ry={t.nose.height*1000/3.3}/>}{t.fins.map((p,i)=><polygon key={i} points={p.map(p=>toPaper(p).join(',')).join(' ')}/>)}</clipPath></defs>{art&&<image href={art} width="1000" height="640" clipPath={`url(#${id})`}/>}{plain&&<g dangerouslySetInnerHTML={{__html:outlineSVG(fish.type,'#fffefa','#345257')}}/>}</svg>;
}
export function downloadTemplate(type){const a=document.createElement('a');a.href=`/templates/${type}.svg`;a.download=`${TYPES[type].habitat==='christmas'?'little-north-pole':'little-ocean'}-${type}-template.svg`;a.click();}
export function printTemplate(type){
 const w=window.open('','_blank','width=1000,height=760');if(!w)throw new Error('Allow pop-ups to open the printable template, or use Download.');
 w.document.write(`<!doctype html><html><head><title>${TYPES[type].habitat==='christmas'?'Little North Pole':'Little Ocean'} — ${TYPES[type].label} template</title><style>@page{size:A4 landscape;margin:8mm}body{margin:0;background:white}img{display:block;width:100%;max-height:185mm;object-fit:contain}button{margin:12px;padding:10px 20px;cursor:pointer}@media print{button{display:none}}</style></head><body><button onclick="window.print()">Print this template</button><img src="${location.origin}/templates/${type}.svg" alt="${TYPES[type].label} colouring template"/></body></html>`);w.document.close();
 w.document.querySelector('img').onload=()=>{w.focus();w.print();};
}
