import {randomUUID} from 'node:crypto';
import {storeThumbnail} from '../../../lib/thumbnails';
import {db} from '../../../lib/supabase';
import {guard,json} from '../../../lib/auth';
import {MAX_IMAGE_BYTES,imageType} from '../../../lib/validation.mjs';
import {contentImagePath,retryImagePath,freshUpload} from '../../../lib/storage-saver.mjs';
async function reusable(path,bucket){
 const {data,error}=await bucket.info(path);
 if(error||!data)return false;
 if(freshUpload(data))return true;
 const value='vault:'+path;
 // Reuse older content only while an existing record protects it from cleanup.
 // Trash is intentionally included; history-only/unreferenced files get a fresh upload.
 const rows=await db().from('prompts').select('id').or('image_urls.cs.{'+value+'},original_image_url.eq.'+value+',result_image_url.eq.'+value).limit(1);
 return !rows.error&&!!rows.data?.length;
}
export async function POST(req){
 const denied=guard(req);if(denied)return denied;
 try{
  if(Number(req.headers.get('content-length'))>MAX_IMAGE_BYTES+65536)return json({error:'Maximum 3 MB per image.'},413);
  const form=await req.formData(),file=form.get('file'),token=form.get('upload_id');
  if(!file||typeof file.arrayBuffer!=='function'||file.size<12||file.size>MAX_IMAGE_BYTES)return json({error:'Select a JPG, PNG, GIF or WebP under 3 MB.'},400);
  const bytes=Buffer.from(await file.arrayBuffer()),actual=imageType(bytes);
  if(!actual)return json({error:'Unsupported image content.'},415);
  const id=typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token)?token:randomUUID();
  const bucket=db().storage.from('prompt-images'),options={contentType:actual[0],upsert:false};
  let path=contentImagePath(bytes,actual[1]);
  const result=await bucket.upload(path,bytes,options);
  if(result.error){
   if(await reusable(path,bucket))return json({url:'vault:'+path,reused:true});
   // Preserve original retry semantics when deduplication is unavailable or
   // the old content has no active reference. Never overwrite another object.
   path=retryImagePath(id,bytes,actual[1]);
   const retry=await bucket.upload(path,bytes,options);
   if(retry.error){const exists=await bucket.info(path);if(exists.error||!exists.data)return json({error:'Image upload failed. Check your storage quota.'},500);}
  }
  try{await storeThumbnail(path,bytes);}catch{}
  return json({url:'vault:'+path});
 }catch{return json({error:'Image upload failed.'},400);}
}
