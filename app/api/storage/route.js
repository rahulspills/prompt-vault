import {db} from '../../../lib/supabase';
import {guard,json} from '../../../lib/auth';
import {PATH} from '../../../lib/validation.mjs';
import {largestFiles,labelLargest} from '../../../lib/storage-report.mjs';
export const dynamic='force-dynamic';
async function bucketUsage(name,optional=false){
 const storage=db().storage;
 if(optional){const {data}=await storage.getBucket(name);if(!data)return {bytes:0,files:0};}
 let bytes=0,files=0,largest=[];
 for(let offset=0;offset<50000;offset+=1000){
  const {data,error}=await storage.from(name).list('',{limit:1000,offset,sortBy:{column:'name',order:'asc'}});
  if(error)throw error;
  for(const row of data||[]){if(row.id){files++;bytes+=Number(row.metadata?.size)||0;}}
  if(!optional)largest=largestFiles(largest,data||[]);
  if(data.length<1000)return {bytes,files,largest};
 }
 return {bytes,files,largest,partial:true};
}
async function titlesFor(files){
 const rows=[];
 // Exact current-image matches only. Avoid fetching the whole library or
 // reading media/history just to display storage statistics.
 const safe=files.filter(f=>PATH.test(f.path)&&!f.path.includes('..'));
 for(let i=0;i<safe.length;i+=4){
  const filters=safe.slice(i,i+4).flatMap(f=>{
   const values=['vault:'+f.path];
   if(process.env.SUPABASE_URL)values.push(new URL('/storage/v1/object/public/prompt-images/'+f.path,process.env.SUPABASE_URL).href);
   return values.flatMap(v=>['image_urls.cs.{'+v+'}','original_image_url.eq.'+v,'result_image_url.eq.'+v]);
  });
  try{
   const found=await db().from('prompts').select('title,deleted_at,image_urls,result_image_url,original_image_url').or(filters.join(',')).limit(100);
   if(!found.error)rows.push(...(found.data||[]));
  }catch{} // A missing title must not prevent the usage report.
 }
 return labelLargest(files,rows);
}
export async function GET(req){
 const denied=guard(req);if(denied)return denied;
 try{
  const [originals,thumbnails,active,trash]=await Promise.all([bucketUsage('prompt-images'),bucketUsage('prompt-thumbnails',true),db().from('prompts').select('id',{count:'exact',head:true}).is('deleted_at',null),db().from('prompts').select('id',{count:'exact',head:true}).not('deleted_at','is',null)]);
  if(active.error||trash.error)throw Error();
  const largest=await titlesFor(originals.largest||[]);
  return json({originals,thumbnails,active:active.count,trash:trash.count,largest});
 }catch{return json({error:'Could not calculate storage usage. Try again.'},503);}
}
