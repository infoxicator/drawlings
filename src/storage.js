const DATABASE='little-ocean',STORE='fish',CACHE='shared-aquariums',QUEUE='share-queue';

function open(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DATABASE,2);
  request.onupgradeneeded=()=>{
   const db=request.result;
   for(const name of [STORE,CACHE,QUEUE])if(!db.objectStoreNames.contains(name))db.createObjectStore(name,{keyPath:'id'});
  };
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
async function transact(stores,mode,run){
 const db=await open();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(stores,mode);let result;
  tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Saving was interrupted.'));
  try{run(tx,value=>{result=value;});}catch(e){tx.abort();reject(e);}
 });}finally{db.close();}
}
export function normaliseFish(f){return {...f,type:f.type==='angel'?'tropical':f.type,...(!f.templateVersion&&['angel','tropical'].includes(f.type)?{legacyModel:f.legacyModel||f.type}:{})};}
export function loadFish(){return transact([STORE],'readonly',(tx,done)=>{tx.objectStore(STORE).getAll().onsuccess=e=>done(e.target.result.map(normaliseFish));});}
function operation(aquariumId,fishId,kind){return {id:`${aquariumId}:${fishId}`,aquariumId,fishId,kind,version:crypto.randomUUID()};}
// Local changes and their cloud work are committed together, including offline deletions.
export function saveFish(fish,aquariumId){return transact(aquariumId?[STORE,QUEUE]:[STORE],'readwrite',tx=>{
 tx.objectStore(STORE).put(fish);
 if(aquariumId)tx.objectStore(QUEUE).put({...operation(aquariumId,fish.id,'save'),fish});
});}
// Import shared drawings as this device's own, leaving any it already has alone.
export function importFish(fish){return transact([STORE],'readwrite',(tx,done)=>{
 const store=tx.objectStore(STORE),added=[];done(added);
 for(const {revision,...drawing} of fish)store.getKey(drawing.id).onsuccess=e=>{if(e.target.result===undefined){store.put(drawing);added.push(drawing);}};
});}
export function removeFish(id,aquariumId){return transact(aquariumId?[STORE,QUEUE]:[STORE],'readwrite',tx=>{
 tx.objectStore(STORE).delete(id);
 if(aquariumId)tx.objectStore(QUEUE).put(operation(aquariumId,id,'remove'));
});}
export function queueFish(aquariumId,fish){return transact([QUEUE],'readwrite',tx=>{for(const f of fish)tx.objectStore(QUEUE).put({...operation(aquariumId,f.id,'save'),fish:f});});}
export function queueRemovals(aquariumId,ids){return transact([QUEUE],'readwrite',tx=>{for(const id of ids)tx.objectStore(QUEUE).put(operation(aquariumId,id,'remove'));});}
export function loadQueue(aquariumId){return transact([QUEUE],'readonly',(tx,done)=>{tx.objectStore(QUEUE).getAll().onsuccess=e=>done(e.target.result.filter(op=>op.aquariumId===aquariumId));});}
export function acknowledgeOperation(op){return transact([QUEUE],'readwrite',tx=>{
 const store=tx.objectStore(QUEUE);store.get(op.id).onsuccess=e=>{if(e.target.result?.version===op.version)store.delete(op.id);};
});}
export function loadSharedFish(id){return transact([CACHE],'readonly',(tx,done)=>{tx.objectStore(CACHE).get(id).onsuccess=e=>done(e.target.result?.fish||[]);});}
export function saveSharedFish(id,fish){return transact([CACHE],'readwrite',tx=>tx.objectStore(CACHE).put({id,fish}));}
