import {db} from '../../../lib/supabase';
import {guard,json} from '../../../lib/auth';
import {isResourceCollection,resourceCategory} from '../../../lib/resources.mjs';
export const dynamic='force-dynamic';
export async function GET(req){
 const denied=guard(req);if(denied)return denied;
 const {data,error}=await db().rpc('vault_folders');
 return error?json({error:'Unable to load collections.'},500):json((data||[]).filter(f=>isResourceCollection(f.name)===(new URL(req.url).searchParams.get('resource')==='1')).map(f=>({...f,name:isResourceCollection(f.name)?resourceCategory(f.name):f.name})));
}
export async function PATCH(req){
 const denied=guard(req);if(denied)return denied;
 try{
  const {from,to}=await req.json();
  if(typeof from!=='string'||!from||from.length>180||typeof to!=='string'||to.length>180)return json({error:'Invalid collection.'},400);
  if(isResourceCollection(from)||isResourceCollection(to.trim()))return json({error:'Reserved collection.'},400);
  const target=to.split('/').map(x=>x.trim()).filter(Boolean).join('/');
  if(isResourceCollection(target))return json({error:'Reserved collection.'},400);
  // Move only active prompts in the exact collection. Trash and other folders stay intact.
  const {error,count}=await db().from('prompts').update({collection:target},{count:'exact'}).eq('collection',from).is('deleted_at',null);
  return error?json({error:'Collection update failed.'},500):json({moved:count||0});
 }catch{return json({error:'Collection update failed.'},400);}
}
