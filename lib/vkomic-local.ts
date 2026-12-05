import {parsePublishedCatalog,norm,type Entry} from './vkomic-index'
const DB='visual-search-2-vkomic',STORE='catalog',KEY='local'
function open():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
export async function readLocal():Promise<Entry[]>{
 const db=await open()
 try{return await new Promise((resolve,reject)=>{const r=db.transaction(STORE).objectStore(STORE).get(KEY);r.onsuccess=()=>resolve(Array.isArray(r.result)?r.result:[]);r.onerror=()=>reject(r.error)})}finally{db.close()}
}
export async function saveLocal(entries:Entry[]){
 const db=await open()
 try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');if(entries.length)tx.objectStore(STORE).put(entries,KEY);else tx.objectStore(STORE).delete(KEY);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}finally{db.close()}
}
export function parseLocal(raw:unknown){
 const data=Array.isArray(raw)?{schemaVersion:1,items:raw}:raw
 const result=parsePublishedCatalog(data)
 if(result.status!=='published')throw Error('Aucune série exploitable dans ce fichier. Synchronisez le catalogue complet dans Vkomic puis exportez-le.')
 return result.entries.map(e=>({...e,key:e.key.replace(/^vkomic:/,'local-vkomic:'),source:'Catalogue Vkomic importé localement'}))
}
export function findLocal(entries:Entry[],query:string){const terms=norm(query).split(' ').filter(Boolean);return entries.filter(b=>terms.every(t=>norm([b.title,...b.genres,...b.titles].join(' ')).includes(t)))}
