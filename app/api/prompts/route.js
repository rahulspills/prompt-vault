import { db } from '../../../lib/supabase';
import { guard,json } from '../../../lib/auth';
import { signPreviews } from '../../../lib/preview-signing';
import { previewPaths } from '../../../lib/gallery.mjs';
import { validatePrompt,versions,Invalid,ID,createKey } from '../../../lib/validation.mjs';
import {resourceScope,isResourceCollection,validateResource,validateStoredResource} from '../../../lib/resources.mjs';
export const dynamic='force-dynamic';
const FIELDS='id,import_key,title,prompt_text,type,tool,tags,collection,image_urls,result_image_url,original_image_url,video_url,is_favorite,rating,created_at,updated_at,deleted_at';
export async function GET(req) {
  const denied=guard(req);if(denied)return denied;
  try {
    const q=new URL(req.url).searchParams, page=Math.max(0,Math.min(99999,Number.parseInt(q.get('page')||'0',10)||0)), limit=24;
    const backup=q.get('backup')==='1',resource=q.get('resource')==='1';
    let query=db().from('prompts').select(backup?'*':FIELDS,{count:'exact'});
    if(!backup){
      query=resourceScope(query,resource);
      query=q.get('trash')==='1'?query.not('deleted_at','is',null):query.is('deleted_at',null);
      if(q.get('favorite')==='1')query=query.eq('is_favorite',true);
      if(['image','video','chat','other'].includes(q.get('type')))query=query.eq('type',q.get('type'));
      if(q.has('collection'))query=query.eq('collection',q.get('collection').slice(0,180));
      if(q.get('tool'))query=query.eq('tool',q.get('tool').slice(0,120));
      if(q.get('tag'))query=query.contains('tags',[q.get('tag').slice(0,80)]);
      if(q.get('rating')&&/^[1-5]$/.test(q.get('rating')))query=query.gte('rating',Number(q.get('rating')));
      if(q.get('since')&&/^\d{4}-\d{2}-\d{2}$/.test(q.get('since')))query=query.gte('created_at',q.get('since')+'T00:00:00Z');
      if(q.get('ids')){const ids=q.get('ids').split(',').filter(v=>ID.test(v)).slice(0,100);if(!ids.length)return json({items:[],total:0,page,limit});query=query.in('id',ids);}
      const search=(q.get('q')||'').trim().slice(0,180);
      if(search)query=query.ilike('search_text','%'+search.replace(/[\\%_]/g,'\\$&')+'%');
    }
    const sort=q.get('sort');
    if(sort==='rating')query=query.order('rating',{ascending:false}).order('created_at',{ascending:false});
    else if(sort==='az')query=query.order('title');
    else if(sort==='favorites')query=query.order('is_favorite',{ascending:false}).order('created_at',{ascending:false});
    else query=query.order('created_at',{ascending:sort==='oldest'});
    const {data,error,count}=await query.order('id').range(page*limit,(page+1)*limit-1);
    if(error)return json({error:'Cannot load prompts. Confirm database migration.'},503);
    // Keep backup payloads unchanged. A bounded signing step avoids a second browser round trip.
    const previewUrls=!backup&&q.get('previews')==='1'?await signPreviews(previewPaths(data||[])):undefined;
    return json({items:data,total:count,page,limit,...(previewUrls?{previewUrls}:{})});
  } catch {return json({error:'Could not load prompts.'},500);}
}
export async function POST(req) {
  const denied=guard(req);if(denied)return denied;
  try {
    const body=await req.json(), resource=new URL(req.url).searchParams.get('resource')==='1';
    if(!body||typeof body!=='object'||Array.isArray(body))throw new Invalid('Invalid prompt.');
    if(body.create_id!=null&&body.import_id!=null)throw new Invalid('Invalid save request.');
    const key=body.create_id==null?null:createKey(body.create_id);
    async function replay(){
      if(!key)return null;
      const {data,error}=await db().from('prompts').select('*').eq('import_key',key).maybeSingle();
      if(error)throw error;
      if(data&&isResourceCollection(data.collection)!==resource)throw new Invalid('Save request belongs to a different record type.');
      return data;
    }
    const previous=await replay();
    if(previous)return json({...previous,replayed:true});
    const importedResource=!!body.import_id&&isResourceCollection(body.collection);
    if(!resource&&!importedResource&&isResourceCollection(body.collection))throw new Invalid('Reserved collection.');
    const payload=resource?validateResource(body):importedResource?validateStoredResource(body):validatePrompt(body);
    if(!resource&&!importedResource&&isResourceCollection(payload.collection))throw new Invalid('Reserved collection.');
    if(key)payload.import_key=key;
    if(resource&&payload.video_url&&!body.import_id){
      const {data:duplicate,error:dupError}=await resourceScope(db().from('prompts').select('id,deleted_at').eq('video_url',payload.video_url),true).limit(1);
      if(dupError)throw dupError;
      if(duplicate?.length){const repeated=await replay();if(repeated)return json({...repeated,replayed:true});return json({error:duplicate[0].deleted_at?'Link already exists in Resource Trash. Restore it there.':'This link is already saved in Resources.'},409);}
    }
    if(body.import_id){
      if(typeof body.import_id!=='string'||!ID.test(body.import_id))throw new Invalid('Invalid backup ID.');
      const {data:existing,error:lookupError}=await db().from('prompts').select('id').eq('import_key',body.import_id).maybeSingle();
      if(lookupError)throw lookupError;
      if(existing)return json({id:existing.id,skipped:true});
      // Original IDs may be UUIDs or integers; compare their textual value only when valid.
      if (/^[0-9]+$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.import_id)) {
        const {data:original}=await db().from('prompts').select('id').eq('id',body.import_id).maybeSingle();
        if(original)return json({id:original.id,skipped:true});
      }
      payload.import_key=body.import_id;
      if(body.created_at && !isNaN(Date.parse(body.created_at)))payload.created_at=new Date(body.created_at).toISOString();
      payload.versions=versions(body.versions||[]);
      if(body.deleted_at && !isNaN(Date.parse(body.deleted_at)))payload.deleted_at=new Date(body.deleted_at).toISOString();
    }
    const {data,error}=await db().from('prompts').insert(payload).select().single();
    if(error?.code==='23505'&&key){const repeated=await replay();if(repeated)return json({...repeated,replayed:true});}
    if(error?.code==='23505' && body.import_id)return json({skipped:true});
    if(error)return json({error:'Could not save prompt.'},500);
    return json(data,201);
  } catch(e){return json({error:e instanceof Invalid?e.message:'Could not save prompt.'},e instanceof Invalid?400:500);}
}
