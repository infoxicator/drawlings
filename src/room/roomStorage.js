function open() {
 return new Promise((resolve, reject) => {
  const request = indexedDB.open('drawlings-room', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('photos', {keyPath:'id'});
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
 });
}

async function transaction(mode, action) {
 const db = await open();
 try {
  return await new Promise((resolve, reject) => {
   const tx = db.transaction('photos', mode);
   const request = action(tx.objectStore('photos'));
   tx.oncomplete = () => resolve(request.result);
   tx.onabort = () => reject(tx.error ?? new Error('Room storage was interrupted.'));
  });
 } finally {db.close();}
}

export async function loadPhotos() {
 return (await transaction('readonly', store => store.getAll())).sort((a, b) => b.createdAt - a.createdAt);
}
export const savePhoto = photo => transaction('readwrite', store => store.put(photo));
export const deletePhoto = id => transaction('readwrite', store => store.delete(id));
