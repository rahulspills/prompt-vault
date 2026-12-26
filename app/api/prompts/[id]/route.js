import { db } from '../../../../lib/supabase';
import { guard,json } from '../../../../lib/auth';
import { validatePrompt,Invalid,ID } from '../../../../lib/validation.mjs';
import {resourceScope,isResourceCollection,validateResource} from '../../../../lib/resources.mjs';
export const dynamic='force-dynamic';
async function get(id){return db().from('prompts').select('*').eq('id',id).maybeSingle();}
export async function GET(req,{params}){
  const denied=guard(req);if(denied)return denied;
  const {id}=await params;if(!ID.test(id))return json({error:'Invalid ID.'},400);
  const q=new URL(req.url).searchParams,resource=q.get('resource')==='1';
  let result;
  if(q.get('lookup')==='1'&&!resource){
    result=await resourceScope(db().from('prompts').select('*').eq('import_key',id),false).is('deleted_at',null).maybeSingle();
    if(!result.error&&!result.data)result=await get(id);
  }else result=await get(id);
  const {error}=result;let {data}=result;
  if(data&&(isResourceCollection(data.collection)!==resource||(q.get('lookup')==='1'&&data.deleted_at)))data=null;
  return error?json({error:'Unable to load prompt.'},500):data?json(data):json({error:'Prompt not found.'},404);
}
export async function PUT(req,{params}){
  const denied=guard(req);if(denied)return denied;
  const {id}=await params;if(!ID.test(id))return json({error:'Invalid ID.'},400);
  try{
    const body=await req.json(),resource=new URL(req.url).searchParams.get('resource')==='1', {data:current,error}=await get(id);
    if(error)return json({error:'Unable to load prompt.'},500);
    if(!current||isResourceCollection(current.collection)!==resource)return json({error:'Prompt not found.'},404);
    let change;
    if(body.action==='favorite')change={is_favorite:body.is_favorite===true};
    else if(body.action==='move'){if(resource||isResourceCollection(body.collection))throw new Invalid('Reserved collection.');if(current.deleted_at)return json({error:'Restore from Trash first.'},409);if(typeof body.collection!=='string'||body.collection.length>180)throw new Invalid('Invalid collection.');change={collection:body.collection.split('/').map(v=>v.trim()).filter(Boolean).join('/')};}
    else if(body.action==='restore')change={deleted_at:null};
    else if(body.action==='version'){if(resource)throw new Invalid('Use the resource editor.');
      if(current.deleted_at)return json({error:'Restore the prompt from Trash first.'},409);
      const version=current.versions?.[body.index];
      if(!Number.isInteger(body.index)||!version)throw new Invalid('Revision not found.');
      change=validatePrompt({...version,is_favorite:current.is_favorite});
    }else{
      if(current.deleted_at)return json({error:'Restore the prompt from Trash first.'},409);
      if(!resource&&isResourceCollection(body.collection))throw new Invalid('Reserved collection.');
      change=resource?validateResource({...body,is_favorite:current.is_favorite}):validatePrompt(body);
      if(resource&&change.video_url&&change.video_url!==current.video_url){
        const {data:duplicate,error:dupError}=await resourceScope(db().from('prompts').select('id,deleted_at').eq('video_url',change.video_url).neq('id',id),true).limit(1);
        if(dupError)throw dupError;
        if(duplicate?.length)return json({error:'This link is already saved in Resources or Resource Trash.'},409);
      }
    }
    if(!resource&&isResourceCollection(change.collection))throw new Invalid('Reserved collection.');
    let query=db().from('prompts').update(change).eq('id',id);
    // Reject stale editor/version writes rather than overwriting newer work.
    if(body.updated_at && body.updated_at!==current.updated_at)return json({error:'Prompt changed in another tab. Reopen it and retry.'},409);
    if(current.updated_at)query=query.eq('updated_at',current.updated_at);
    const result=await query.select().maybeSingle();
    if(result.error)return json({error:'Could not update prompt.'},500);
    if(!result.data)return json({error:'Prompt changed. Refresh and retry.'},409);
    return json(result.data);
  }catch(e){return json({error:e instanceof Invalid?e.message:'Could not update prompt.'},e instanceof Invalid?400:500);}
}
export async function DELETE(req,{params}){
  const denied=guard(req);if(denied)return denied;
  const {id}=await params;if(!ID.test(id))return json({error:'Invalid ID.'},400);
  const q=new URL(req.url).searchParams,resource=q.get('resource')==='1';
  if(q.get('permanent')==='1'){
    const {data,error}=await resourceScope(db().from('prompts').delete().eq('id',id),resource).not('deleted_at','is',null).select('id').maybeSingle();
    return error?json({error:'Permanent deletion failed.'},500):data?json({ok:true}):json({error:'Only prompts in Trash can be permanently deleted.'},409);
  }
  const {data,error}=await resourceScope(db().from('prompts').update({deleted_at:new Date().toISOString()}).eq('id',id),resource).is('deleted_at',null).select('id').maybeSingle();
  if(error)return json({error:'Could not move prompt to Trash.'},500);
  return data?json({ok:true}):json({error:'Prompt unavailable or already in Trash.'},404);
}

