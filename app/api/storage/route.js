import {db} from '../../../lib/supabase';
import {guard,json} from '../../../lib/auth';
export const dynamic='force-dynamic';
async function bucketUsage(name,optional=false){
 const storage=db().storage;
 if(optional){const {data}=await storage.getBucket(name);if(!data)return {bytes:0,files:0};}
 let bytes=0,files=0;
 for(let offset=0;offset<50000;offset+=1000){
  const {data,error}=await storage.from(name).list('',{limit:1000,offset,sortBy:{column:'name',order:'asc'}});
  if(error)throw error;
  for(const row of data||[]){if(row.id){files++;bytes+=Number(row.metadata?.size)||0;}}
  if(data.length<1000)return {bytes,files};
 }
 return {bytes,files,partial:true};
}
export async function GET(req){
 const denied=guard(req);if(denied)return denied;
 try{
  const [originals,thumbnails,active,trash]=await Promise.all([bucketUsage('prompt-images'),bucketUsage('prompt-thumbnails',true),db().from('prompts').select('id',{count:'exact',head:true}).is('deleted_at',null),db().from('prompts').select('id',{count:'exact',head:true}).not('deleted_at','is',null)]);
  if(active.error||trash.error)throw Error();
  return json({originals,thumbnails,active:active.count,trash:trash.count});
 }catch{return json({error:'Could not calculate storage usage. Try again.'},503);}
}
