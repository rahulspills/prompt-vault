import {thumbnailBucket,thumbPath} from '../../../lib/thumbnails';
import {db} from '../../../lib/supabase';
import {guard,json} from '../../../lib/auth';
export const dynamic='force-dynamic';
export async function GET(req){
 const denied=guard(req);if(denied)return denied;
 const {data,error}=await db().rpc('vault_orphan_images');
 return error?json({error:'Could not check storage.'},500):json({names:(data||[]).map(x=>x.name)});
}
export async function DELETE(req){
 const denied=guard(req);if(denied)return denied;
 try{
  const body=await req.json();
  if(!Array.isArray(body.names)||body.names.length>100)return json({error:'Invalid cleanup request.'},400);
  const {data,error}=await db().rpc('vault_orphan_images');
  if(error)return json({error:'Could not recheck storage.'},500);
  const allowed=new Set((data||[]).map(x=>x.name));
  const paths=[...new Set(body.names)].filter(x=>allowed.has(x));
  if(!paths.length)return json({removed:0});
  const result=await db().storage.from('prompt-images').remove(paths);
  if(!result.error){try{const bucket=await thumbnailBucket();await bucket.remove(paths.map(thumbPath));}catch{}}
  return result.error?json({error:'Storage cleanup failed.'},500):json({removed:result.data?.length||0});
 }catch{return json({error:'Storage cleanup failed.'},400);}
}
