import { createHash,randomUUID } from 'node:crypto';
import {storeThumbnail} from '../../../lib/thumbnails';
import { db } from '../../../lib/supabase';
import { guard,json } from '../../../lib/auth';
import { MAX_IMAGE_BYTES,imageType } from '../../../lib/validation.mjs';
export async function POST(req) {
  const denied=guard(req); if(denied)return denied;
  try {
    if (Number(req.headers.get('content-length')) > MAX_IMAGE_BYTES+65536) return json({error:'Maximum 3 MB per image.'},413);
    const form=await req.formData(),file=form.get('file'),token=form.get('upload_id');
    if (!file || typeof file.arrayBuffer !== 'function' || file.size<12 || file.size>MAX_IMAGE_BYTES) return json({error:'Select a JPG, PNG, GIF or WebP under 3 MB.'},400);
    const bytes=Buffer.from(await file.arrayBuffer()), actual=imageType(bytes);
    if (!actual) return json({error:'Unsupported image content.'},415);
    const id=typeof token==='string'&&/^[a-f0-9-]{36}$/.test(token)?token:randomUUID();
    const path=createHash('sha256').update(id).update(bytes).digest('hex')+'.'+actual[1];
    const {error}=await db().storage.from('prompt-images').upload(path,bytes,{contentType:actual[0],upsert:false});
    if(error){const existing=await db().storage.from('prompt-images').createSignedUrl(path,60);if(!existing.data?.signedUrl)return json({error:'Image upload failed. Check your storage quota.'},500);}
    try{await storeThumbnail(path,bytes);}catch{}
    return json({url:'vault:'+path});
  } catch {return json({error:'Image upload failed.'},400);}
}
