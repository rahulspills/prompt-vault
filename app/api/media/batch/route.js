import {db} from '../../../../lib/supabase';
import {guard,json} from '../../../../lib/auth';
import {PATH} from '../../../../lib/validation.mjs';
import {THUMB_BUCKET,thumbPath} from '../../../../lib/thumbnails';
export const dynamic='force-dynamic';
export async function POST(req){
 const denied=guard(req);if(denied)return denied;
 try{
  const {paths}=await req.json();
  if(!Array.isArray(paths)||paths.length>24||paths.some(p=>typeof p!=='string'||!PATH.test(p)||p.includes('..')))return json({error:'Invalid preview request.'},400);
  const names=[...new Set(paths)],mapped=new Map(names.map(p=>[thumbPath(p),p]));
  if(!names.length)return json({urls:{}});
  // One storage request per gallery page, without exposing public objects or keys.
  const {data,error}=await db().storage.from(THUMB_BUCKET).createSignedUrls([...mapped.keys()],300);
  if(error)return json({urls:{}});
  const urls=Object.create(null);
  for(const row of data||[]){const original=mapped.get(row.path);if(original&&row.signedUrl&&!row.error)urls[original]=row.signedUrl;}
  return json({urls});
 }catch{return json({urls:{}});}
}
