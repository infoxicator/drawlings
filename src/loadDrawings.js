import {ALL_TYPES} from './artCatalogue.js';

const assets={
 zoo:new URL('./zoo-definitions.json',import.meta.url),
 christmas:new URL('./christmas-definitions.json',import.meta.url),
};
const pending=new Map();

// Both an edition tab and a standalone studio can request the same paper atlas.
export function loadDrawings(habitat){
 if(pending.has(habitat))return pending.get(habitat);
 // Development tools may also import this JSON as an ES module. Keep the
 // browser cache key for the data response distinct from that module URL.
 const dataUrl=new URL(assets[habitat]);
 dataUrl.searchParams.set('format','json');
 const ready=fetch(dataUrl,{headers:{Accept:'application/json'}}).then(async response=>{
  if(!response.ok)throw Error('Could not load the colouring sheets.');
  Object.assign(ALL_TYPES,await response.json());
 }).catch(error=>{pending.delete(habitat);throw error;});
 pending.set(habitat,ready);
 return ready;
}
