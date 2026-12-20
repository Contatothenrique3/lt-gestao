// Browser snapshot is a read-only copy. SQLite remains the authoritative store.
const DB_NAME='icomm-offline-v1',STORE='snapshots',KEY='last-confirmed-state';
let opening=null;
function database(){
  if(!('indexedDB'in globalThis))return Promise.reject(new Error('Armazenamento offline indisponível neste navegador.'));
  if(!opening)opening=new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE)};
    request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();opening=null};resolve(db)};
    request.onerror=()=>{opening=null;reject(request.error)};
    request.onblocked=()=>{opening=null;reject(new Error('Feche outras janelas para preparar a consulta offline.'))};
  });
  return opening;
}
export async function saveSnapshot(data){
  const db=await database();const snapshot={data,savedAt:new Date().toISOString(),schema:1};
  await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(snapshot,KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Não foi possível guardar a cópia offline.'))});
  return snapshot;
}
export async function readSnapshot(){
  const db=await database();return new Promise((resolve,reject)=>{const request=db.transaction(STORE,'readonly').objectStore(STORE).get(KEY);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error)});
}
export async function clearSnapshot(){
  const db=await database();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
}
