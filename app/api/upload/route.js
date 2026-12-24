import { randomUUID } from 'node:crypto';
import { db } from '../../../lib/supabase';
import { guard,json } from '../../../lib/auth';
import { MAX_IMAGE_BYTES,imageType } from '../../../lib/validation.mjs';
export async function POST(req) {
  const denied=guard(req); if(denied)return denied;
  try {
    if (Number(req.headers.get('content-length')) > MAX_IMAGE_BYTES+65536) return json({error:'Maximum 3 MB per image.'},413);
    const file=(await req.formData()).get('file');
    if (!file || typeof file.arrayBuffer !== 'function' || file.size<12 || file.size>MAX_IMAGE_BYTES) return json({error:'Select a JPG, PNG, GIF or WebP under 3 MB.'},400);
    const bytes=Buffer.from(await file.arrayBuffer()), actual=imageType(bytes);
    if (!actual) return json({error:'Unsupported image content.'},415);
    const path=randomUUID()+'.'+actual[1];
    const {error}=await db().storage.from('prompt-images').upload(path,bytes,{contentType:actual[0],upsert:false});
    if(error)return json({error:'Image upload failed. Check your storage quota.'},500);
    return json({url:'vault:'+path});
  } catch {return json({error:'Image upload failed.'},400);}
}
