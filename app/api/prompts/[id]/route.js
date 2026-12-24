import { db } from '../../../../lib/supabase';
import { guard,json } from '../../../../lib/auth';
import { validatePrompt,Invalid,ID } from '../../../../lib/validation.mjs';
export const dynamic='force-dynamic';
async function get(id){return db().from('prompts').select('*').eq('id',id).maybeSingle();}
export async function GET(req,{params}){
  const denied=guard(req);if(denied)return denied;
  const {id}=await params;if(!ID.test(id))return json({error:'Invalid ID.'},400);
  const {data,error}=await get(id);
  return error?json({error:'Unable to load prompt.'},500):data?json(data):json({error:'Prompt not found.'},404);
}
export async function PUT(req,{params}){
  const denied=guard(req);if(denied)return denied;
  const {id}=await params;if(!ID.test(id))return json({error:'Invalid ID.'},400);
  try{
    const body=await req.json(), {data:current,error}=await get(id);
    if(error)return json({error:'Unable to load prompt.'},500);
    if(!current)return json({error:'Prompt not found.'},404);
    let change;
    if(body.action==='favorite')change={is_favorite:body.is_favorite===true};
    else if(body.action==='move'){if(current.deleted_at)return json({error:'Restore from Trash first.'},409);if(typeof body.collection!=='string'||body.collection.length>180)throw new Invalid('Invalid collection.');change={collection:body.collection.split('/').map(v=>v.trim()).filter(Boolean).join('/')};}
    else if(body.action==='restore')change={deleted_at:null};
    else if(body.action==='version'){
      if(current.deleted_at)return json({error:'Restore the prompt from Trash first.'},409);
      const version=current.versions?.[body.index];
      if(!Number.isInteger(body.index)||!version)throw new Invalid('Revision not found.');
      change=validatePrompt({...version,is_favorite:current.is_favorite});
    }else{
      if(current.deleted_at)return json({error:'Restore the prompt from Trash first.'},409);
      change=validatePrompt(body);
    }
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
  if(new URL(req.url).searchParams.get('permanent')==='1'){
    const {data,error}=await db().from('prompts').delete().eq('id',id).not('deleted_at','is',null).select('id').maybeSingle();
    return error?json({error:'Permanent deletion failed.'},500):data?json({ok:true}):json({error:'Only prompts in Trash can be permanently deleted.'},409);
  }
  const {data,error}=await db().from('prompts').update({deleted_at:new Date().toISOString()}).eq('id',id).is('deleted_at',null).select('id').maybeSingle();
  if(error)return json({error:'Could not move prompt to Trash.'},500);
  return data?json({ok:true}):json({error:'Prompt unavailable or already in Trash.'},404);
}

