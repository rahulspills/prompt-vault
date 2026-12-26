import {createHash} from 'node:crypto';
export function contentImagePath(bytes,extension){
 return 'sha256-'+createHash('sha256').update(bytes).digest('hex')+'.'+extension;
}
export function retryImagePath(id,bytes,extension){
 return createHash('sha256').update(id).update(bytes).digest('hex')+'.'+extension;
}
// Cleanup protects freshly uploaded files for 24h. Leave a safety margin
// rather than reusing an old unreferenced file in a new editor.
export function freshUpload(info,now=Date.now()){
 const created=Date.parse(info?.createdAt||info?.created_at||'');
 return Number.isFinite(created)&&created<=now&&now-created<23*60*60*1000;
}
