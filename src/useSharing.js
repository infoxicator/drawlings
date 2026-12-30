import {useEffect,useRef,useState} from 'react';
import {cloudConfigured,cloudProject,createSharedAquarium,claimShareCode,applyOperation,isDrawingError,sharedCatalogue,downloadSharedFish} from './cloud.js';
import {TYPES} from './artCatalogue.js';
import {importFish,loadFish,loadQueue,queueFish,queueRemovals,acknowledgeOperation,loadSharedFish,saveSharedFish} from './storage.js';
import {makeShareLink,newShareToken,parseShareLink,sameShare} from './shareLinks.js';

const ACTIVE='little-ocean-sharing',OWNER='little-ocean-share-owner';
function read(key){try{const value=JSON.parse(localStorage.getItem(key));return value&&parseShareLink(makeShareLink(value,location.href))&&['owner','viewer'].includes(value.mode)?value:null;}catch{return null;}}
// Opening your own link resumes editing, including drawings saved while sharing was off.
function connectionFor(link){
 const owner=read(OWNER);
 if(!sameShare(owner,link))return link;
 const active=read(ACTIVE);
 return active?.id===owner.id&&active.mode==='owner'?active:{...owner,upload:true};
}
function initialConnection(){
 const link=parseShareLink(location.href);
 return link?connectionFor(link):read(ACTIVE);
}
// Connections made before Zoo and Christmas could be shared keep to Aquarium
// drawings until their owner chooses to include the other worlds.
const shareable=(connection,fish)=>fish.filter(f=>connection.allWorlds||TYPES[f.type]);
async function drawingsToShare(connection){return shareable(connection,await loadFish());}
function remember(connection){if(connection)localStorage.setItem(ACTIVE,JSON.stringify(connection));else localStorage.removeItem(ACTIVE);}

export default function useSharing(localLoaded){
 const [connection,setConnection]=useState(initialConnection),[sharedFish,setSharedFish]=useState([]),[status,setStatus]=useState('idle'),[error,setError]=useState(''),[pending,setPending]=useState(0);
 const current=useRef(connection),cache=useRef([]),running=useRef(false),again=useRef(false),mounted=useRef(true),loaded=useRef(localLoaded);
 current.current=connection;loaded.current=localLoaded;
 useEffect(()=>()=>{mounted.current=false;},[]);
 useEffect(()=>{
  if(connection)try{remember(connection);}catch{setError('This browser could not remember the shared drawings. Keep the viewing link to open it again.');}
 },[connection]);
 function connect(next){remember(next);current.current=next;setConnection(next);setError('');setStatus('idle');setPending(0);}
 function updateOwner(next){localStorage.setItem(OWNER,JSON.stringify(next));if(current.current?.id===next.id&&current.current.mode==='owner'){remember(next);current.current=next;setConnection(next);}}
 async function refresh(){
  const active=current.current;
  if(!active||!loaded.current)return;
  if(running.current){again.current=true;return;}
  running.current=true;setStatus('syncing');setError('');
  const stillActive=()=>mounted.current&&current.current?.id===active.id&&current.current.mode===active.mode;
  try{
   if(!cloudConfigured)throw new Error('Sharing is not available yet. Your local drawings are safe.');
   if(active.mode==='owner'){
    // A new or replaced project has none of this device's drawings yet.
    if(active.project!==cloudProject){active.provisioned=false;active.upload=true;}
    // Owners who shared before short codes existed get one on their next sync.
    if(!active.provisioned||!active.code){
     if(!active.provisioned)await createSharedAquarium(active);
     // Without a code (for example before the short-code migration is applied)
     // the long link still works, and the code is requested again next sync.
     try{active.code=await claimShareCode(active);}catch{active.code=undefined;}
     active.provisioned=true;active.project=cloudProject;
     if(stillActive())updateOwner({...active});
    }
    if(!stillActive())return;
    if(active.upload){
     await queueFish(active.id,await drawingsToShare(active));
     active.upload=false;updateOwner({...active});
    }
    if(active.reconcile){
     const remote=await sharedCatalogue(active);
     // Resuming is an explicit request to publish this device's current collection.
     if(!stillActive())return;
     const ids=new Set((await drawingsToShare(active)).map(f=>f.id));
     await queueRemovals(active.id,remote.fish.filter(f=>!ids.has(f.id)).map(f=>f.id));
     active.reconcile=false;updateOwner({...active});
    }
    const operations=await loadQueue(active.id);if(stillActive())setPending(operations.length);
    let done=0,failed=null;
    for(const op of operations){
     if(!stillActive())return;
     // One damaged drawing stays queued without holding back the others.
     try{await applyOperation(active,op);await acknowledgeOperation(op);if(stillActive())setPending(operations.length-++done);}
     catch(e){if(!isDrawingError(e))throw e;failed=e;}
    }
    const remaining=await loadQueue(active.id);
    if(stillActive()){setPending(remaining.length);setStatus(remaining.length?'waiting':'synced');if(failed)setError(`Some drawings could not be shared. ${failed.message}`);}
   }else{
    const remote=await sharedCatalogue(active);
    if(!stillActive())return;
    const existing=new Map(cache.current.map(f=>[f.id,f])),next=[];
    // Limit simultaneous image work on TV browsers and avoid downloading unchanged artwork.
    for(const row of remote.fish){
     if(!stillActive())return;
     const prior=existing.get(row.id);next.push(prior?.revision===row.revision?prior:await downloadSharedFish(row));
    }
    if(!stillActive())return;
    const changed=next.length!==cache.current.length||next.some((f,i)=>f.id!==cache.current[i]?.id||f.revision!==cache.current[i]?.revision);
    if(changed){cache.current=next;setSharedFish(next);}
    try{if(changed)await saveSharedFish(active.id,next);setStatus('synced');}
    catch{setStatus('synced');setError('This browser could not keep an offline copy of the shared drawings.');}
   }
  }catch(e){if(stillActive()){setStatus('waiting');setError(e.message||'Sharing is unavailable. We will try again.');}}
  finally{
   running.current=false;
   if(again.current){again.current=false;queueMicrotask(()=>{if(mounted.current)void refresh();});}
  }
 }
 useEffect(()=>{
  let alive=true;
  cache.current=[];setSharedFish([]);
  const initialise=async()=>{
   if(connection?.mode==='viewer'){
    try{const saved=await loadSharedFish(connection.id);if(alive){cache.current=saved;setSharedFish(saved);}}catch{}
   }
   if(alive)void refresh();
  };
  void initialise();
  const retry=()=>{if(!document.hidden)void refresh();};
  const interval=setInterval(retry,30000);
  window.addEventListener('online',retry);document.addEventListener('visibilitychange',retry);
  return()=>{alive=false;clearInterval(interval);window.removeEventListener('online',retry);document.removeEventListener('visibilitychange',retry);};
 },[connection?.id,connection?.mode,localLoaded]);
 useEffect(()=>{
  const open=()=>{const link=parseShareLink(location.href);if(link)connect(connectionFor(link));};
  window.addEventListener('hashchange',open);return()=>window.removeEventListener('hashchange',open);
 },[]);
 async function start(){
  if(!localLoaded)throw new Error('Please wait for your saved drawings to load.');
  if(!cloudConfigured)throw new Error('Sharing is not available yet. Your drawings are still saved on this device.');
  const next={...(read(OWNER)||{id:crypto.randomUUID(),token:newShareToken(),mode:'owner'}),provisioned:false,reconcile:true,allWorlds:true};
  // Persist the identity before network requests, so failed setup can resume safely.
  localStorage.setItem(OWNER,JSON.stringify(next));
  await queueFish(next.id,await drawingsToShare(next));connect(next);void refresh();
 }
 // A mistyped code is reported here instead of becoming a connection that never loads.
 async function join(value){
  const link=parseShareLink(value);if(!link)throw new Error('Please enter the 5-letter code or the viewing link.');
  const next=connectionFor(link);
  if(next.mode==='viewer')await sharedCatalogue(next);
  connect(next);void refresh();
 }
 function leave(){connect(null);cache.current=[];setSharedFish([]);if(parseShareLink(location.href)){const url=new URL(location.href);url.hash='';history.replaceState(null,'',url);}}
 // Copies become this device's own drawings; the shared originals stay as they are.
 async function importShared(){const added=await importFish(cache.current);leave();return added.length;}
 async function importLink(value){
  const link=parseShareLink(value);
  if(!link)throw new Error('Please enter the 5-letter code or the viewing link.');
  if(sameShare(read(OWNER),link))throw new Error('This is the link to your own drawings. Paste the link from your other device or address.');
  const remote=await sharedCatalogue(link),fish=[];
  for(const row of remote.fish)fish.push(await downloadSharedFish(row));
  const added=await importFish(fish),active=current.current;
  if(active?.mode==='owner'){await queueFish(active.id,shareable(active,added));void refresh();}
  return added.length;
 }
 return {configured:cloudConfigured,connection,sharedFish,status,error,pending,start,join,leave,refresh,importShared,importLink,
  ownerAquarium:connection?.mode==='owner'?connection.id:undefined,
  // Set only once the owner has chosen to share Zoo and Christmas drawings.
  ownerWorlds:connection?.mode==='owner'&&connection.allWorlds?connection.id:undefined,
  isViewer:connection?.mode==='viewer',
  link:connection&&makeShareLink(connection,location.href),
  code:connection?.code,
 };
}
