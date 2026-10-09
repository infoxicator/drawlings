import {test,expect} from '@playwright/test';

test('version-1 drawings survive the IndexedDB upgrade and stale sync acknowledgements cannot lose newer edits',async({page})=>{
 await page.route('**/src/main.jsx*',route=>route.fulfill({contentType:'application/javascript',body:''}));
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const original={id:'old-angel',type:'angel',name:'Original',artwork:'data:image/png;base64,original',createdAt:1};
  await new Promise((resolve,reject)=>{
   const request=indexedDB.open('little-ocean',1);
   request.onupgradeneeded=()=>request.result.createObjectStore('fish',{keyPath:'id'});
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{const db=request.result,tx=db.transaction('fish','readwrite');tx.objectStore('fish').put(original);tx.oncomplete=()=>{db.close();resolve();};};
  });
  const storage=await import('/src/storage.js');
  const upgraded=await storage.loadFish();
  await storage.saveFish({...original,type:'tropical',templateVersion:4},'aquarium-1');
  const first=(await storage.loadQueue('aquarium-1'))[0];
  await storage.saveFish({...original,type:'tropical',templateVersion:4,name:'Updated'},'aquarium-1');
  const second=(await storage.loadQueue('aquarium-1'))[0];
  await storage.acknowledgeOperation(first);
  const afterOldAck=await storage.loadQueue('aquarium-1');
  await storage.removeFish(original.id,'aquarium-1');
  await storage.acknowledgeOperation(second);
  const afterDelete=await storage.loadQueue('aquarium-1');
  await storage.saveSharedFish('other-aquarium',[original]);
  return {upgraded,afterOldAck:afterOldAck.map(op=>({kind:op.kind,name:op.fish.name})),afterDelete:afterDelete.map(op=>op.kind),local:await storage.loadFish(),cached:await storage.loadSharedFish('other-aquarium'),unrelated:await storage.loadQueue('another-aquarium')};
 });
 expect(result.upgraded[0]).toMatchObject({id:'old-angel',type:'tropical',legacyModel:'angel',artwork:'data:image/png;base64,original'});
 expect(result.afterOldAck).toEqual([{kind:'save',name:'Updated'}]);
 expect(result.afterDelete).toEqual(['remove']);
 expect(result.local).toEqual([]);
 expect(result.cached).toHaveLength(1);
 expect(result.unrelated).toEqual([]);
});
