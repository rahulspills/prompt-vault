import { db } from '../../../lib/supabase';
import { guard,json } from '../../../lib/auth';
import { PATH } from '../../../lib/validation.mjs';
export const dynamic='force-dynamic';
export async function GET(req) {
  const denied=guard(req);if(denied)return denied;
  const q=new URL(req.url).searchParams, path=q.get('path')||'';
  if(!PATH.test(path)||path.includes('..'))return json({error:'Invalid image path.'},400);
  const {data,error}=await db().storage.from('prompt-images').createSignedUrl(path,300);
  if(error||!data?.signedUrl)return json({error:'Image unavailable.'},404);
  if(q.get('signed')==='1')return json({url:data.signedUrl});
  return new Response(null,{status:302,headers:{Location:data.signedUrl,'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}});
}
