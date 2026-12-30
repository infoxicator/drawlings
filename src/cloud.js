import {newShareCode} from './shareLinks.js';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloudConfigured=!!(url&&key);
// Remembered with a shared aquarium so a replaced Supabase project is set up again.
export const cloudProject=url||'';
export const ARTWORK_BUCKET='ocean-artwork';
let client;
async function timedFetch(input,options={}){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{return await fetch(input,{...options,signal:options.signal||controller.signal});}finally{clearTimeout(timer);}
}
async function supabase(){
 if(!cloudConfigured)throw new Error('Sharing is not available yet. Your drawings are still saved on this device.');
 if(!client)client=import('@supabase/supabase-js').then(({createClient})=>createClient(url,key,{auth:{detectSessionInUrl:false},global:{fetch:timedFetch}}));
 return client;
}
function unwrap(result){if(result.error)throw Object.assign(new Error(result.error.message),{code:result.error.code});return result.data;}
// Unreadable artwork and rejected values (Postgres class 23) affect one drawing, not the connection.
export function isDrawingError(error){return !!error?.drawing||/^23/.test(error?.code||'');}
function drawingError(message){return Object.assign(new Error(message),{drawing:true});}
async function connectDevice(){
 const api=await supabase();let session=unwrap(await api.auth.getSession()).session;
 if(!session)session=unwrap(await api.auth.signInAnonymously()).session;
 if(!session)throw new Error('Could not set up sharing. Please try again.');
 return session;
}
export async function createSharedAquarium(connection){
 await connectDevice();const api=await supabase();
 unwrap(await api.rpc('create_ocean_aquarium',{p_id:connection.id,p_share_token:connection.token}));
}
async function owner(connection){
 const api=await supabase(),session=unwrap(await api.auth.getSession()).session;
 if(!session)throw new Error('This browser has lost its sharing session. Your local drawings are safe.');
 const aquarium=unwrap(await api.from('ocean_aquariums').select('owner_id').eq('id',connection.id).single());
 if(aquarium.owner_id!==session.user.id)throw new Error('This browser no longer has editing access. Your local drawings are safe.');
 return session.user.id;
}
// Compress only the cloud copy. The original PNG remains in IndexedDB.
export async function cloudArtwork(artwork){
 const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(drawingError('A saved drawing could not be read.'));img.src=artwork;});
 const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=640;
 const context=canvas.getContext('2d');context.drawImage(image,0,0,1000,640);
 const encode=(type,quality)=>new Promise(resolve=>canvas.toBlob(resolve,type,quality));
 const fits=blob=>blob&&blob.size<=512*1024;
 for(const quality of [.9,.8,.65,.5]){
  const blob=await encode('image/webp',quality);
  if(fits(blob))return blob;
  if(blob?.type!=='image/webp')break;
 }
 // Safari cannot write WebP and returns a PNG, which is too large for photographed sheets.
 context.globalCompositeOperation='destination-over';context.fillStyle='white';context.fillRect(0,0,1000,640);
 for(const quality of [.9,.8,.65,.5]){
  const blob=await encode('image/jpeg',quality);
  if(fits(blob))return blob;
 }
 throw drawingError('This drawing is too large to share. It is still saved on this device.');
}
export async function applyOperation(connection,op){
 const api=await supabase(),userId=await owner(connection),path=`${userId}/${connection.id}/${op.fishId}.webp`;
 if(op.kind==='remove'){
  unwrap(await api.from('ocean_fish').delete().eq('aquarium_id',connection.id).eq('id',op.fishId));
  unwrap(await api.storage.from(ARTWORK_BUCKET).remove([path]));
  return;
 }
 const previous=unwrap(await api.from('ocean_fish').select('revision').eq('aquarium_id',connection.id).eq('id',op.fishId).maybeSingle());
 if(previous?.revision===op.version)return;
 const blob=await cloudArtwork(op.fish.artwork);
 unwrap(await api.storage.from(ARTWORK_BUCKET).upload(path,blob,{upsert:true,contentType:blob.type,cacheControl:'3600'}));
 const f=op.fish;
 unwrap(await api.from('ocean_fish').upsert({
  aquarium_id:connection.id,id:f.id,name:f.name.slice(0,24),artist:(f.artist||'').slice(0,24),type:f.type,
  template_version:f.templateVersion||null,legacy_model:f.legacyModel||null,
  model_version:f.modelVersion??null,template_lines:f.templateLines??null,
  created_at:f.createdAt||Date.now(),artwork_path:path,revision:op.version,
 },{onConflict:'aquarium_id,id'}));
}
// Keeps the owner's code when it is free, for example in a replaced project.
export async function claimShareCode(connection){
 const api=await supabase();
 for(let attempt=0;attempt<8;attempt++){
  const code=unwrap(await api.rpc('claim_ocean_share_code',{p_id:connection.id,p_code:attempt===0&&connection.code||newShareCode()}));
  if(code)return code;
 }
 throw new Error('Could not make a viewing code. Please try again.');
}
export async function sharedCatalogue(connection){
 await connectDevice();
 const api=await supabase();
 if(connection.token)return unwrap(await api.rpc('read_ocean_aquarium',{p_id:connection.id,p_share_token:connection.token}));
 const result=unwrap(await api.rpc('read_ocean_share',{p_code:connection.code}));
 if(result?.error==='limit')throw new Error('Too many codes that did not match. Please wait a while, then try again.');
 if(result?.error)throw new Error(`No drawings are shared with the code ${connection.code}. Check the 5 letters and try again.`);
 return result;
}
function blobDataURL(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not save a shared drawing.'));reader.readAsDataURL(blob);});}
export async function downloadSharedFish(row){
 const api=await supabase(),blob=unwrap(await api.storage.from(ARTWORK_BUCKET).download(row.artwork_path));
 return {id:row.id,name:row.name,artist:row.artist,type:row.type,templateVersion:row.template_version,legacyModel:row.legacy_model||undefined,modelVersion:row.model_version??undefined,templateLines:row.template_lines??undefined,createdAt:row.created_at,revision:row.revision,artwork:await blobDataURL(blob)};
}
