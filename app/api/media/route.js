import { db } from '../../../lib/supabase';
import { guard,json } from '../../../lib/auth';
import { PATH } from '../../../lib/validation.mjs';
import {thumbnailBucket,thumbPath,storeThumbnail} from '../../../lib/thumbnails';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const redirect=url=>new Response(null,{status:302,headers:{Location:url,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
export async function GET(req) {
 const denied=guard(req);if(denied)return denied;
 const q=new URL(req.url).searchParams,path=q.get('path')||'';
 if(!PATH.test(path)||path.includes('..'))return json({error:'Invalid image path.'},400);
 const original=db().storage.from('prompt-images');
 if(q.get('thumb')==='1'&&q.get('signed')!=='1'){
  try{
   const bucket=await thumbnailBucket(), name=thumbPath(path);
   const existing=await bucket.createSignedUrl(name,300);
   if(existing.data?.signedUrl)return redirect(existing.data.signedUrl);
   const {data}=await original.download(path);
   if(data&&data.size<=20*1024*1024){
    const tiny=await storeThumbnail(path,Buffer.from(await data.arrayBuffer()));
    if(tiny)return new Response(tiny,{headers:{'Content-Type':'image/webp','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
   }
  }catch{} // thumbnail is optional; always fall back to original
 }
 const {data,error}=await original.createSignedUrl(path,300);
 if(error||!data?.signedUrl)return json({error:'Image unavailable.'},404);
 if(q.get('signed')==='1')return json({url:data.signedUrl});
 return redirect(data.signedUrl);
}
