import {pathOf,imagesOf} from './client.mjs';
export const FREE_STORAGE_BYTES=1_000_000_000;
export function quotaStatus(bytes){
 const percent=Math.max(0,Number(bytes)||0)/FREE_STORAGE_BYTES*100;
 return {percent,level:percent>=95?'critical':percent>=90?'danger':percent>=75?'warning':'ok'};
}
export function largestFiles(previous,rows,limit=10){
 return [...previous,...rows.filter(row=>row.id&&typeof row.name==='string').map(row=>({path:row.name,bytes:Math.max(0,Number(row.metadata?.size)||0)}))].sort((a,b)=>b.bytes-a.bytes||a.path.localeCompare(b.path)).slice(0,limit);
}
export function labelLargest(files,rows){
 const owners=new Map();
 for(const row of rows){
  for(const value of [...imagesOf(row),row.result_image_url,row.original_image_url]){
   const path=pathOf(value);
   if(path&&!owners.has(path))owners.set(path,{title:row.title,trash:!!row.deleted_at});
  }
 }
 return files.map(file=>({...file,owner:owners.get(file.path)||null}));
}
