import {request} from './client.mjs';
let keyPromise;
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
export function forgetPrivateKey(){keyPromise=null;}
async function key(){
 if(!keyPromise)keyPromise=request('/api/draft-key').then(r=>crypto.subtle.importKey('raw',decode(r.key),'AES-GCM',false,['encrypt','decrypt'])).catch(e=>{keyPromise=null;throw e;});
 return keyPromise;
}
function database(){
 return new Promise((resolve,reject)=>{const req=indexedDB.open('prompt-vault-private-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('records');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
async function transact(mode,fn){
 const db=await database();
 try{return await new Promise((resolve,reject)=>{const tx=db.transaction('records',mode),req=fn(tx.objectStore('records'));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}finally{db.close();}
}
export async function readPrivate(name){
 const entry=await transact('readonly',s=>s.get(name));if(!entry)return null;
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv,additionalData:new TextEncoder().encode(name)},await key(),entry.data);
 return JSON.parse(new TextDecoder().decode(bytes));
}
export async function writePrivate(name,value){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(name)},await key(),new TextEncoder().encode(JSON.stringify(value)));
 await transact('readwrite',s=>s.put({iv,data},name));
}
export const removePrivate=name=>transact('readwrite',s=>s.delete(name));
export const warmPrivateKey=()=>key();
function encodeFile(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,type:file.type,data:reader.result.split(',')[1]});reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);});}
export async function packMedia(value){return typeof value==='string'||!value?value:encodeFile(value);}
export function unpackMedia(value){return typeof value==='string'||!value?value:new File([decode(value.data)],value.name,{type:value.type});}
