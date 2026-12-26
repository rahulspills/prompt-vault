'use client';
import {useEffect,useRef,useState} from 'react';
import Dialog from './Dialog';
import dynamic from 'next/dynamic';
const AILab=dynamic(()=>import('./AILab'));
const ImageViewer=dynamic(()=>import('./ImageViewer'));
import VaultImage from './VaultImage';
import {MobileIcon} from './MobileNav';
import {request,send,upload,imagesOf,newCreateId} from '../lib/client.mjs';
import {prepareImage} from '../lib/image-compression.mjs';
import {resourceInfo,resourceCategory,RESOURCE_PREFIX,normalizedResourceUrl} from '../lib/resources.mjs';
import {RESOURCE_AI_TASKS,resourceAiInput} from '../lib/ai-lab.mjs';

const endpoint='/api/prompts?resource=1';
const recordUrl=id=>'/api/prompts/'+encodeURIComponent(id)+'?resource=1';
const host=value=>{try{return new URL(value).hostname;}catch{return '';}};

function resourcePatch(target,value){
 if(target==='metadata')return { ...(typeof value.title==='string'?{title:value.title.slice(0,250)}:{}),...(Array.isArray(value.tags)?{tags:value.tags.join(', ')}:{}),...(typeof value.category==='string'?{category:value.category.slice(0,120)}:{})};
 if(target==='title')return {title:value.slice(0,250)};
 if(target==='tags')return {tags:value.split(',').map(t=>t.trim().slice(0,80)).filter(Boolean).slice(0,25).join(', ')};
 if(target==='category')return {category:value.slice(0,120)};
 if(target==='notes')return {notes:value.slice(0,50000)};
 return {};
}
function ResourceEditor({record,shared,aiPatch={},categories,onClose,onSaved,onError}){
 const info=record?resourceInfo(record):{}, [title,setTitle]=useState(aiPatch.title??record?.title??shared?.title??''),[url,setUrl]=useState(record?.video_url||shared?.url||''),[notes,setNotes]=useState(aiPatch.notes??info.notes??shared?.text??''),[category,setCategory]=useState(aiPatch.category??(record?resourceCategory(record.collection):'')),[tags,setTags]=useState(aiPatch.tags??(record?.tags||[]).join(', ')),[linked,setLinked]=useState(info.linkedPrompt||null);
 const [images,setImages]=useState(record?imagesOf(record):[]),[files,setFiles]=useState([]),[compress,setCompress]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[linkSearch,setLinkSearch]=useState(''),[picks,setPicks]=useState(null),[aiLab,setAiLab]=useState(null);
 const live=useRef(true),controller=useRef(null),saving=useRef(false),saveController=useRef(null),createId=useRef(null);
 useEffect(()=>{live.current=true;return()=>{live.current=false;controller.current?.abort();saveController.current?.abort();};},[]);
 async function findPrompts(){
  controller.current?.abort();const c=new AbortController();controller.current=c;setPicks([]);setError('');
  try{const rows=await request('/api/prompts?'+new URLSearchParams({q:linkSearch}),{signal:c.signal});if(!c.signal.aborted)setPicks(rows.items);}
  catch(e){if(e.name!=='AbortError'){setError(e.message);if(e.status===401)onError(e);}}
 }
 async function save(e){
  e.preventDefault();if(saving.current)return;saving.current=true;const abort=new AbortController();saveController.current=abort;setError('');setBusy(true);
  let uploaded=[...images],remaining=[...files];
  try{
   const safeUrl=normalizedResourceUrl(url);
   if(!title.trim()&&!safeUrl)throw Error('Add a title.');
   if(!safeUrl&&!notes.trim()&&!uploaded.length&&!remaining.length)throw Error('Add a link, note or image.');
   for(const file of files){const prepared=await prepareImage(file,compress);uploaded.push(await upload(prepared,abort.signal));remaining.shift();if(!live.current)return;setImages([...uploaded]);setFiles([...remaining]);}
   if(!record&&!createId.current)createId.current=newCreateId();
   const saved=await send(record?recordUrl(record.id):endpoint,record?'PUT':'POST',{title,url:safeUrl,notes,category,tags:tags.split(',').map(t=>t.trim()).filter(Boolean),image_urls:uploaded,linkedPrompt:linked,updated_at:record?.updated_at,...(!record?{create_id:createId.current}:{})},{signal:abort.signal});
   if(live.current)onSaved(saved);
  }catch(e){if(live.current){setError(e.message);if(e.status===401)onError(e);}}
  finally{saving.current=false;if(live.current)setBusy(false);}
 }
 return <Dialog title={record?'Edit resource':'Add resource'} kind="panel" busy={busy} onClose={onClose}>
 <form className="resource-editor mobile-panel" onSubmit={save} aria-busy={busy}>
 <div className="resource-editor-fields" inert={busy}>
 <label>Link (optional)<input type="url" inputMode="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…" maxLength={2048}/></label>
 <label>Title<input value={title} onChange={e=>setTitle(e.target.value)} placeholder={host(url)||'Name your resource'} maxLength={250}/></label>
 <label>Notes<textarea rows={5} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="What is useful about this?" maxLength={50000}/></label>
 <section className="editor-ai-tools" aria-label="Resource AI tools"><div className="editor-ai-heading"><strong>✦ Resource AI</strong><small>NVIDIA · testing</small></div><div className="resource-ai-actions"><button className="btn" type="button" disabled={busy} onClick={()=>setAiLab('resourcefill')}>Smart Fill</button><button className="btn" type="button" disabled={busy} onClick={()=>setAiLab('summary')}>Summarize</button><button className="btn" type="button" disabled={busy} onClick={()=>setAiLab('all')}>More AI</button></div></section>
 <label>Category<input value={category} onChange={e=>setCategory(e.target.value)} list="resource-categories" placeholder="AI tools, learning, ideas…" maxLength={120}/></label>
 <datalist id="resource-categories">{categories.map(c=><option key={c.name} value={c.name}/>)}</datalist>
 <label>Tags<input value={tags} onChange={e=>setTags(e.target.value)} placeholder="Free, AI, tutorial (comma separated)" maxLength={2000}/></label>
 <fieldset><legend>Images (optional)</legend><div className="resource-attachments">{images.map((v,i)=><div key={v+i}><VaultImage value={v} alt={'Attachment '+(i+1)}/><button type="button" className="btn" disabled={busy} onClick={()=>setImages(old=>old.filter((_,n)=>n!==i))} aria-label={'Remove attachment '+(i+1)}>×</button></div>)}</div>
 {files.map((f,i)=><div className="resource-file" key={f.name+i}><span>{f.name}</span><button className="btn" type="button" disabled={busy} onClick={()=>setFiles(old=>old.filter((_,n)=>n!==i))}>Remove</button></div>)}
 <input aria-label="Attach images" type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy||images.length+files.length>=5} onChange={e=>{setFiles(old=>[...old,...Array.from(e.target.files||[])].slice(0,5-images.length));e.target.value='';}}/>
 <label className="check"><input type="checkbox" checked={compress} onChange={e=>setCompress(e.target.checked)}/> Save storage · optimize new images</label>
 <p className="small">Targets 500 KB in WebP. Turn off to keep original quality. Animated images stay unchanged.</p>
 </fieldset>
 <fieldset><legend>Link to a saved prompt (optional)</legend>{linked?<div className="resource-file"><span>{linked.title}</span><button type="button" className="btn" onClick={()=>setLinked(null)}>Remove</button></div>:<><div className="resource-lookup"><input aria-label="Find a saved prompt" value={linkSearch} onChange={e=>setLinkSearch(e.target.value)} placeholder="Search saved prompts"/><button className="btn" type="button" onClick={findPrompts}>Find</button></div>{picks&&<div className="resource-picks">{picks.length?picks.map(p=><button key={p.id} type="button" className="panel-row" onClick={()=>{setLinked({id:String(p.import_key||p.id),title:p.title});setPicks(null);}}>{p.title}</button>):<p className="small">No matching prompts.</p>}</div>}</>}</fieldset>
 </div>
 {error&&<p className="notice error" role="alert">{error}</p>}
 <button type="submit" className="btn primary block" disabled={busy}>{busy?'Saving…':'Save resource'}</button>
 </form>{aiLab&&<AILab initialText={resourceAiInput({title,notes,url})} initialTask={aiLab==='all'?'resourceorganize':aiLab} allowedTasks={aiLab==='all'?RESOURCE_AI_TASKS:[aiLab]} resourceMode dialogTitle={aiLab==='resourcefill'?'Resource Smart Fill':aiLab==='summary'?'Summarize notes':'Resource AI'} onClose={()=>setAiLab(null)} onError={onError} onApply={(target,value)=>{const patch=resourcePatch(target,value);if(patch.title!==undefined)setTitle(patch.title);if(patch.tags!==undefined)setTags(patch.tags);if(patch.category!==undefined)setCategory(patch.category);if(patch.notes!==undefined)setNotes(patch.notes);}}/>}</Dialog>;
}

export default function ResourceVault({backupRefresh,search,shared,onConsumeShare,notify,onError,onOpenPrompt}){
 const [items,setItems]=useState([]),[categories,setCategories]=useState([]),[mode,setMode]=useState('all'),[category,setCategory]=useState(''),[query,setQuery]=useState(search),[page,setPage]=useState(0),[total,setTotal]=useState(0),[reload,setReload]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(''),[editor,setEditor]=useState(null),[detail,setDetail]=useState(null),[resourceAI,setResourceAI]=useState(null),[viewerIndex,setViewerIndex]=useState(null),[pending,setPending]=useState(new Set());
 const active=useRef(true),inflight=useRef(new Set()),lastView=useRef(null),lastSync=useRef(0),handler=useRef({notify,onError,onOpenPrompt});handler.current={notify,onError,onOpenPrompt};
 useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{const t=setTimeout(()=>{setQuery(search);setPage(0);},250);return()=>clearTimeout(t);},[search]);
 useEffect(()=>{if(shared){setEditor({shared});onConsumeShare();}},[shared,onConsumeShare]);
 useEffect(()=>{const c=new AbortController(),key=JSON.stringify([query,mode,category]),same=lastView.current===key;lastView.current=key;lastSync.current=Date.now();if(!same){setItems([]);setTotal(0);}setLoading(true);setError('');
  const q=new URLSearchParams({resource:'1',page:String(page),q:query});if(mode==='favorite')q.set('favorite','1');if(mode==='trash')q.set('trash','1');if(category&&mode!=='trash')q.set('collection',RESOURCE_PREFIX+category);
  request('/api/prompts?'+q,{signal:c.signal}).then(r=>{if(c.signal.aborted)return;setItems(old=>page?Array.from(new Map([...old,...r.items].map(x=>[x.id,x])).values()):r.items);setTotal(r.total);}).catch(e=>{if(c.signal.aborted)return;setError(e.message);if(e.status===401)handler.current.onError(e);}).finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();
 },[query,mode,category,page,reload,backupRefresh]);
 useEffect(()=>{const c=new AbortController();request('/api/folders?resource=1',{signal:c.signal}).then(rows=>{if(!c.signal.aborted)setCategories(rows);}).catch(e=>{if(e.status===401&&!c.signal.aborted)handler.current.onError(e);});return()=>c.abort();},[reload,backupRefresh]);
 function refresh(){setPage(0);setReload(n=>n+1);}
 useEffect(()=>{function resync(e){if(document.visibilityState!=='visible'||page!==0||editor||detail||resourceAI||loading||inflight.current.size)return;if(e.type!=='online'&&Date.now()-lastSync.current<30000)return;setReload(n=>n+1);}document.addEventListener('visibilitychange',resync);window.addEventListener('online',resync);return()=>{document.removeEventListener('visibilitychange',resync);window.removeEventListener('online',resync);};},[page,editor,detail,resourceAI,loading]);
 function changeMode(value){setMode(value);setPage(0);setCategory('');setDetail(null);}
 async function favorite(row){
  if(inflight.current.has(row.id))return;inflight.current.add(row.id);setPending(old=>new Set(old).add(row.id));
  const desired=!row.is_favorite;
  const patch=(p,value)=>p?.id===row.id?{...p,is_favorite:value}:p;
  setItems(old=>old.map(p=>patch(p,desired)));setDetail(old=>patch(old,desired));
  try{const saved=await send(recordUrl(row.id),'PUT',{action:'favorite',is_favorite:desired,updated_at:row.updated_at});if(!active.current)return;setItems(old=>old.map(p=>p.id===row.id?saved:p).filter(p=>mode!=='favorite'||p.is_favorite));setDetail(old=>old?.id===row.id?saved:old);if(mode==='favorite'&&!saved.is_favorite){setTotal(n=>Math.max(0,n-1));}}
  catch(e){if(active.current){setItems(old=>old.map(p=>patch(p,row.is_favorite)));setDetail(old=>patch(old,row.is_favorite));handler.current.onError(e);}}
  finally{inflight.current.delete(row.id);if(active.current)setPending(old=>{const next=new Set(old);next.delete(row.id);return next;});}
 }
 async function action(row,kind){
  if(inflight.current.has(row.id))return;
  if(kind==='trash'&&!window.confirm('Move this resource to Trash?'))return;
  if(kind==='purge'&&!window.confirm('Permanently delete this resource? This cannot be undone.'))return;
  inflight.current.add(row.id);setPending(old=>new Set(old).add(row.id));
  try{await (kind==='restore'?send(recordUrl(row.id),'PUT',{action:'restore',updated_at:row.updated_at}):send(recordUrl(row.id)+(kind==='purge'?'&permanent=1':''),'DELETE'));if(active.current){setDetail(null);refresh();handler.current.notify(kind==='restore'?'Resource restored':kind==='trash'?'Moved to Resource Trash':'Resource deleted');}}
  catch(e){if(active.current)handler.current.onError(e);}
  finally{inflight.current.delete(row.id);if(active.current)setPending(old=>{const next=new Set(old);next.delete(row.id);return next;});}
 }
 async function copy(value){try{await navigator.clipboard.writeText(value);handler.current.notify('Copied');}catch{handler.current.notify('Clipboard unavailable. Open the resource to select text.');}}
 async function openLinked(link){try{const p=await request('/api/prompts/'+encodeURIComponent(link.id)+'?lookup=1');if(active.current){setDetail(null);handler.current.onOpenPrompt(p);}}catch(e){if(active.current)handler.current.onError(e.status===404?Error('The linked prompt is missing or in Trash.'):e);}}
 function buttons(row){const info=resourceInfo(row),disabled=pending.has(row.id);return row.deleted_at?<><button className="btn primary" disabled={disabled} onClick={()=>action(row,'restore')}>Restore</button><button className="btn danger" disabled={disabled} onClick={()=>action(row,'purge')}>Delete forever</button></>:<>{row.video_url&&<a className="btn resource-link" href={row.video_url} target="_blank" rel="noopener noreferrer"><MobileIcon name="external" size={16}/> Open link</a>}{(row.video_url||info.notes)&&<button className="btn" onClick={()=>copy(row.video_url||info.notes)}><MobileIcon name="copy" size={16}/> Copy</button>}<button className={'btn icon-btn resource-favorite '+(row.is_favorite?'favorite':'')} aria-label={row.is_favorite?'Remove resource favorite':'Favorite resource'} aria-pressed={!!row.is_favorite} aria-busy={disabled} disabled={disabled} onClick={()=>favorite(row)}><MobileIcon name="favorite" size={19}/></button></>;}
 return <section className="resource-vault" aria-label="Resource Vault">
  <div className="resource-toolbar"><h1>Resources <small>{loading?'':total}</small></h1><div className="resource-toolbar-actions"><button className="btn resource-ai-entry" onClick={()=>setResourceAI({})}>✦ AI Tools</button><button className="btn primary" onClick={()=>setEditor({})}>+ Add resource</button></div></div>
  <div className="resource-filters"><select aria-label="Filter resources" value={mode} onChange={e=>changeMode(e.target.value)}><option value="all">All resources</option><option value="favorite">★ Favorites</option><option value="trash">Trash</option></select><select aria-label="Resource category" disabled={mode==='trash'} value={category} onChange={e=>{setCategory(e.target.value);setPage(0);}}><option value="">All categories</option>{categories.map(c=><option key={c.name} value={c.name}>{c.name}</option>)}</select></div>
  {error&&<div className="notice error" role="alert">{error} <button className="btn" onClick={refresh}>Retry</button></div>}
  {loading&&!items.length&&!page?<p role="status" className="notice">Loading resources…</p>:!items.length&&!error?<div className="empty"><div className="empty-icon"><MobileIcon name="file"/></div><h2>{mode==='trash'?'Resource Trash is empty':mode==='favorite'?'No resource favorites':query?'No matching resources':'Save something useful'}</h2><p>{mode==='all'&&!query?'Links, notes, images and useful information, all in one place.':''}</p>{mode==='all'&&<button className="btn primary" onClick={()=>setEditor({})}>Add resource</button>}</div>:<div className="resource-grid">{items.map(row=>{const info=resourceInfo(row),image=imagesOf(row)[0];return <article className="resource-card" key={row.id}><div className="resource-card-heading"><span className="resource-icon"><MobileIcon name={row.video_url?'external':image?'image':'file'}/></span><button className="resource-title" onClick={()=>setDetail(row)}><strong>{row.title}</strong><small>{host(row.video_url)||resourceCategory(row.collection)}</small></button><button className="btn icon-btn" aria-label={'View '+row.title} onClick={()=>setDetail(row)}><MobileIcon name="more" size={18}/></button></div>
  {image&&<button className="resource-preview" onClick={()=>setDetail(row)} aria-label={'Open images for '+row.title}><VaultImage adaptive value={image} alt={row.title}/></button>}
  {info.notes&&<p className="resource-notes">{info.notes}</p>}
  <div className="tags"><span className="tag">{resourceCategory(row.collection)}</span>{(row.tags||[]).slice(0,3).map(t=><span className="tag" key={t}>{t}</span>)}</div>
  {info.linkedPrompt&&<button className="resource-linked" onClick={()=>openLinked(info.linkedPrompt)}>↗ {info.linkedPrompt.title}</button>}
  <div className="resource-actions">{buttons(row)}</div></article>;})}</div>}
  {!error&&items.length<total&&<button className="btn block" disabled={loading} onClick={()=>setPage(p=>p+1)}>{loading?'Loading…':'Load more resources'}</button>}
  {detail&&!editor&&<Dialog title={detail.title} kind="panel" onClose={()=>{setViewerIndex(null);setDetail(null);}}><div className="mobile-panel">
   <span className="tag">{resourceCategory(detail.collection)}</span>{detail.video_url&&<p className="resource-url">{detail.video_url}</p>}
   {resourceInfo(detail).notes&&<p className="resource-full-notes">{resourceInfo(detail).notes}</p>}
   {imagesOf(detail).map((v,i)=><button className="resource-image-button" key={v+i} type="button" aria-label={'View attachment '+(i+1)} onClick={()=>setViewerIndex(i)}><VaultImage className="resource-full-image" value={v} alt={'Attachment '+(i+1)}/></button>)}
   <div className="tags">{(detail.tags||[]).map(t=><span key={t} className="tag">{t}</span>)}</div>
   {resourceInfo(detail).linkedPrompt&&<button className="btn" onClick={()=>openLinked(resourceInfo(detail).linkedPrompt)}>Open linked prompt</button>}
   <div className="resource-actions">{buttons(detail)}</div>
   {!detail.deleted_at&&<><button className="btn resource-ai-entry" onClick={()=>setResourceAI({record:detail})}>✦ AI Tools</button><button className="btn" onClick={()=>setEditor({record:detail})}>Edit resource</button><button className="btn danger" onClick={()=>action(detail,'trash')}>Move to Trash</button></>}
  </div>{viewerIndex!==null&&<ImageViewer images={imagesOf(detail)} index={viewerIndex} onIndex={setViewerIndex} onClose={()=>setViewerIndex(null)} title={detail.title}/>}</Dialog>}
  {resourceAI&&<AILab resourceMode dialogTitle="Resource AI" initialTask="resourcefill" allowedTasks={RESOURCE_AI_TASKS} initialText={resourceAI.record?resourceAiInput({title:resourceAI.record.title,notes:resourceInfo(resourceAI.record).notes,url:resourceAI.record.video_url||''}):''} onError={onError} onClose={()=>setResourceAI(null)} applyLabel="Use in resource draft" applyConfirmation="Use this suggestion in a resource draft? Nothing will be saved until you tap Save resource." onApply={(target,value,context)=>setEditor({record:resourceAI.record,aiPatch:{...(!resourceAI.record&&target!=='notes'?{notes:context.text}:{}),...resourcePatch(target,value)}})}/>}
  {editor&&<ResourceEditor record={editor.record} shared={editor.shared} aiPatch={editor.aiPatch} categories={categories} onClose={()=>setEditor(null)} onError={onError} onSaved={saved=>{const previous=editor.record;if(!previous)changeMode('all');setEditor(null);setDetail(null);if(previous&&previous.collection===saved.collection&&!query&&(mode!=='favorite'||previous.is_favorite===saved.is_favorite)){setItems(old=>old.map(row=>row.id===saved.id?saved:row));}else refresh();notify(saved.replayed?'Already saved. No duplicate created.':'Resource saved');}}/>}
 </section>;
}
