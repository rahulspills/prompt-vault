'use client';
import {useState,useEffect,useRef} from 'react';
import Dialog,{DialogCloseButton} from './Dialog';
import dynamic from 'next/dynamic';
const AILab=dynamic(()=>import('./AILab'));
import ReferenceLibrary from './ReferenceLibrary';
import {readPrivate,writePrivate,removePrivate,packMedia,unpackMedia,warmPrivateKey} from '../lib/private-state.mjs';
import {imagesOf,mediaSrc,upload,send,newCreateId} from '../lib/client.mjs';
import {prepareImage} from '../lib/image-compression.mjs';
const start={type:'image',title:'',prompt_text:'',tool:'Gemini',tags:[],collection:'',is_favorite:false,video_url:'',rating:0};
function Thumbnail({value,onRemove}){
 const [src,setSrc]=useState('');
 useEffect(()=>{if(typeof value==='string'){setSrc(mediaSrc(value));return;}const url=URL.createObjectURL(value);setSrc(url);return()=>URL.revokeObjectURL(url);},[value]);
 return <div className="thumb-frame"><img src={src||undefined} alt="Selected image"/><button type="button" className="btn icon-btn remove" onClick={onRemove} aria-label="Remove image">×</button></div>;
}
export default function PromptEditor({record,folders,initialFolder,onClose,onSave,onError,template=false}){
 const [form,setForm]=useState(()=>({...start,collection:initialFolder||'',...record,title:template?(record?.title||'')+' (copy)':record?.title||'',tags:(record?.tags||[]).join(', '),video_url:record?.video_url||'',is_favorite:template?false:!!record?.is_favorite}));
 const [result,setResult]=useState(()=>template?[]:imagesOf(record)),[before,setBefore]=useState(()=>template?null:record?.original_image_url||null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[processing,setProcessing]=useState(false),[compress,setCompress]=useState(true),[imageNotice,setImageNotice]=useState('');
 const [draftStatus,setDraftStatus]=useState('Checking draft…'),[draftReady,setDraftReady]=useState(false),[dirty,setDirty]=useState(false),[reference,setReference]=useState(null),[aiLab,setAiLab]=useState(null);
 const draftName='draft:'+ (template?'copy:'+record?.id:record?.id?'edit:'+record.id:'new');
 const queue=useRef(Promise.resolve()), timer=useRef(null), snapshot=useRef(null), ceased=useRef(false), metadataPanel=useRef(null), mediaPanel=useRef(null), saving=useRef(false), alive=useRef(true), saveController=useRef(null), createId=useRef(null);
 snapshot.current={form,result,before};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;saveController.current?.abort();};},[]);
 useEffect(()=>{let live=true;warmPrivateKey().then(()=>readPrivate(draftName)).then(d=>{if(!live)return;if(d&&window.confirm('Recover your unfinished prompt draft?')){if(typeof d.createId==='string')createId.current=d.createId;setForm(d.form);setResult(d.result.map(unpackMedia));setBefore(unpackMedia(d.before));setDirty(true);setDraftStatus('Draft recovered');}else if(d){return removePrivate(draftName).then(()=>{if(live)setDraftStatus('Draft discarded');});}else setDraftStatus('Draft recovery enabled');}).catch(()=>{if(live)setDraftStatus('Draft recovery unavailable on this device');}).finally(()=>{if(live)setDraftReady(true);});return()=>{live=false;clearTimeout(timer.current);};},[draftName]);
 function persist(){
  clearTimeout(timer.current);if(!dirty||!draftReady||ceased.current)return queue.current;
  const data=snapshot.current;
  queue.current=queue.current.catch(()=>{}).then(async()=>{const {versions,search_text,import_key,previewUrl,...safe}=data.form;await writePrivate(draftName,{form:safe,result:await Promise.all(data.result.map(packMedia)),before:await packMedia(data.before),createId:createId.current});if(alive.current&&!ceased.current)setDraftStatus('Draft saved on this device');}).catch(()=>{if(alive.current&&!ceased.current)setDraftStatus('Draft not saved — device storage unavailable');});
  return queue.current;
 }
 useEffect(()=>{if(!dirty||!draftReady)return;setDraftStatus('Saving draft…');timer.current=setTimeout(persist,350);return()=>clearTimeout(timer.current);},[form,result,before,dirty,draftReady]);
 useEffect(()=>{function hide(){if(document.visibilityState==='hidden')persist();}document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide);});
 async function close(){if(saving.current||processing)return;await persist();if(alive.current)onClose();}
 const set=(key,value)=>{setDirty(true);setForm(p=>({...p,[key]:value}));};
 async function addFiles(picked,original=false){
  if(busy||processing||!picked.length)return;
  setError('');setImageNotice('');if(mediaPanel.current)mediaPanel.current.open=true;
  if(!original&&result.length+picked.length>5){setError('Maximum five result images.');return;}
  setProcessing(true);
  try{
   const ready=[];
   for(const file of original?picked.slice(0,1):picked){
    if(!['image/jpeg','image/png','image/gif','image/webp'].includes(file.type))throw new Error('Choose a JPG, PNG, GIF or WebP image.');
    ready.push(await prepareImage(file,compress));
   }
   setDirty(true);if(original)setBefore(ready[0]);else setResult(old=>[...old,...ready].slice(0,5));
   if(ready.some((f,i)=>f!==picked[i]))setImageNotice('Images optimized locally to save storage. Originals on your phone are unchanged.');
  }catch(e){setError(e.message);}finally{setProcessing(false);}
 }
 function selectFiles(e,original=false){const picked=[...e.target.files];e.target.value='';addFiles(picked,original);}
 function pasteImage(e){
  const files=[...(e.clipboardData?.items||[])].filter(item=>item.kind==='file'&&item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
  if(files.length){e.preventDefault();addFiles(files);}
 }
 async function readClipboard(){
  try{
   if(!navigator.clipboard?.read)throw new Error('Clipboard images are not supported by this browser. Use your photo picker or Paste.');
   const clipboard=await navigator.clipboard.read(),files=[];
   for(const item of clipboard){const type=item.types.find(t=>['image/png','image/jpeg','image/webp','image/gif'].includes(t));if(type){const blob=await item.getType(type);files.push(new File([blob],'clipboard-'+Date.now()+'.'+type.split('/')[1],{type}));}}
   if(!files.length)throw new Error('No supported image found on the clipboard.');
   await addFiles(files);
  }catch(e){setError(e.message);}
 }
 async function save(e){
  e.preventDefault();if(processing||saving.current||!draftReady)return;saving.current=true;const abort=new AbortController();saveController.current=abort;setBusy(true);setError('');
  try{
   const editing=record?.id&&!template;if(!editing&&!createId.current)createId.current=newCreateId();
   await persist();if(!alive.current)return;
   const uploaded=[];
   for(let i=0;i<result.length;i++){
    const image=result[i];
    uploaded.push(typeof image==='string'?image:await upload(image,abort.signal));
    if(!alive.current)return;setResult([...uploaded,...result.slice(i+1)]);
   }
   // Retain successful uploads in this editor on retry.
   setResult(uploaded);
   const oldImage=before&&typeof before!=='string'?await upload(before,abort.signal):before;
   if(!alive.current)return;setBefore(oldImage);
   const payload={...form,tags:form.tags.split(',').map(v=>v.trim()).filter(Boolean),image_urls:uploaded,original_image_url:oldImage};
   delete payload.previewUrl;delete payload.versions;delete payload.search_text;delete payload.import_key;
   if(!editing)payload.create_id=createId.current;
   const saved=await send(editing?'/api/prompts/'+encodeURIComponent(record.id):'/api/prompts',editing?'PUT':'POST',payload,{signal:abort.signal});
   if(!alive.current)return;
   ceased.current=true;clearTimeout(timer.current);await queue.current;await removePrivate(draftName).catch(()=>{});onSave(saved);
  }catch(e){if(alive.current&&!abort.signal.aborted){setError(e.message);if(e.status===401)onError(e);}}
  finally{saving.current=false;if(alive.current)setBusy(false);}
 }
 return <Dialog title={record?.id&&!template?'Edit prompt':'New prompt'} onClose={close} busy={busy||processing||!draftReady} wide kind="editor">
  <form className="editor compact-prompt-editor" aria-busy={busy} onSubmit={save} onPaste={pasteImage} onInvalidCapture={e=>{const panel=e.target.closest('details');if(panel)panel.open=true;}}>
   <div className="form-fields" inert={busy||!draftReady}>
    <p className="editor-draft-line small" role="status">{draftStatus}</p>
    <label>Title<input required maxLength={250} value={form.title} onChange={e=>set('title',e.target.value)} placeholder="Premium studio portrait"/></label>
    <label>Prompt<textarea required rows={6} maxLength={60000} value={form.prompt_text} onChange={e=>set('prompt_text',e.target.value)} placeholder="Create an image of [subject] in {style}…"/><small>{form.prompt_text.length.toLocaleString()} characters · [variables] work in Builder</small></label>
    <section className="editor-ai-tools" aria-label="AI tools">
     <div className="editor-ai-heading"><strong>✦ AI tools</strong><small>NVIDIA · testing</small></div>
     <div className="editor-ai-actions">
      <button type="button" className="btn" disabled={busy||processing||!draftReady} onClick={()=>setAiLab('smartfill')}>Smart Fill</button>
      <button type="button" className="btn" disabled={busy||processing||!draftReady} onClick={()=>setAiLab('builder')}>AI Builder</button>
      <button type="button" className="btn" disabled={busy||processing||!draftReady} onClick={()=>setAiLab('all')}>More AI</button>
     </div>
    </section>
    <details className="editor-disclosure" ref={metadataPanel}>
     <summary><span>Prompt details<small>{[form.type,form.tool,form.collection||'No folder'].filter(Boolean).join(' · ')}</small></span><span className="disclosure-chevron" aria-hidden="true">⌄</span></summary>
     <div className="editor-disclosure-content">
      <div className="form-pair"><label>Type<select value={form.type} onChange={e=>set('type',e.target.value)}>{['image','video','chat','other'].map(t=><option key={t}>{t}</option>)}</select></label><label>AI tool<input maxLength={120} value={form.tool||''} onChange={e=>set('tool',e.target.value)} placeholder="Gemini / ChatGPT"/></label></div>
      <label>Collection / folder<input list="vault-collections" maxLength={180} value={form.collection||''} onChange={e=>set('collection',e.target.value)} placeholder="Portraits / Paper art"/><datalist id="vault-collections">{folders.filter(f=>f.name).map(f=><option key={f.name} value={f.name}/>)}</datalist><small>Use / for nested folder paths, or leave blank.</small></label>
      <label>Tags<input value={form.tags} onChange={e=>set('tags',e.target.value)} placeholder="portrait, studio, editorial"/></label>
      <label>Source link (optional)<input type="url" value={form.video_url} onChange={e=>set('video_url',e.target.value)} placeholder="https://… (website, video, post)"/></label>
      <label>Rating<select value={form.rating||0} onChange={e=>set('rating',Number(e.target.value))}>{[0,1,2,3,4,5].map(n=><option key={n} value={n}>{n?'★'.repeat(n):'Not rated'}</option>)}</select></label>
      <label className="check"><input type="checkbox" checked={form.is_favorite} onChange={e=>set('is_favorite',e.target.checked)}/> Favorite this prompt</label>
     </div>
    </details>
   </div>
   <details className="editor-disclosure editor-media-disclosure" ref={mediaPanel} inert={busy||!draftReady}>
    <summary><span>Images<small>{result.length}/5 results · {before?'Before image added':'No before image'}{processing?' · Preparing…':''}</small></span><span className="disclosure-chevron" aria-hidden="true">⌄</span></summary>
    <div className="editor-media">
    <label className="check compress-option"><input type="checkbox" checked={compress} onChange={e=>setCompress(e.target.checked)} disabled={processing||busy}/> Save storage · optimize new images</label><h3>Before image</h3><p className="small">Original or reference for comparison.</p>
    {before?<Thumbnail value={before} onRemove={()=>{setDirty(true);setBefore(null);}}/>:<label className="drop compact-upload">+ Add original<input aria-label="Add original image" type="file" accept="image/jpeg,image/png,image/gif,image/webp" disabled={processing||busy} onChange={e=>selectFiles(e,true)}/></label>}
    <button type="button" className="btn" disabled={busy||processing} onClick={()=>setReference('before')}>Choose saved reference</button><h3>Result images <span className="counter">{result.length}/5</span></h3>
    <div className="thumb-grid">{result.map((v,i)=><Thumbnail key={i} value={v} onRemove={()=>{setDirty(true);setResult(old=>old.filter((_,n)=>i!==n));}}/>)}</div>
    {result.length<5&&<label className="drop compact-upload">+ Add results<input aria-label="Add result images" type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" disabled={processing||busy} onChange={e=>selectFiles(e)}/></label>}
    {result.length<5&&<button className="btn" type="button" disabled={busy||processing} onClick={()=>setReference('result')}>Reuse saved image</button>}{result.length<5&&<button className="btn" type="button" disabled={busy||processing} onClick={readClipboard}>Paste image from clipboard</button>}<p className="small">JPG, PNG, GIF or WebP · 3 MB each. Save storage targets 500 KB in WebP, up to 2048px for optimized images. Turn off before adding an image to keep full quality. Animated images are preserved.</p>{imageNotice&&<p className="notice" role="status">{imageNotice}</p>}{processing&&<p role="status" className="small">Preparing images…</p>}
    </div>
   </details>
   {error&&<p className="notice error" role="alert">{error}</p>}
   <footer className="dialog-foot"><DialogCloseButton className="btn" disabled={busy||processing||!draftReady}>Close</DialogCloseButton><button className="btn primary" disabled={busy||processing||!draftReady}>{busy?'Saving…':'Save prompt'}</button></footer>
  </form>{aiLab&&<AILab initialText={form.prompt_text} initialTask={aiLab==='all'?'customize':aiLab} allowedTasks={aiLab==='all'?['customize','variations','optimize','smartfill','title','tags','category','improve','builder','image','ideas']:[aiLab]} dialogTitle={aiLab==='builder'?'AI Builder':aiLab==='smartfill'?'Smart Fill':'AI Tools'} onClose={()=>setAiLab(null)} onError={onError} onApply={(target,value)=>{
 if(target==='metadata'){
  const patch={};
  if(typeof value.title==='string')patch.title=value.title.slice(0,250);
  if(Array.isArray(value.tags))patch.tags=value.tags.map(t=>t.trim()).join(', ');
  if(typeof value.category==='string')patch.collection=value.category.slice(0,180);
  if(typeof value.tool==='string')patch.tool=value.tool.slice(0,120);
  if(Object.keys(patch).length){setDirty(true);setForm(old=>({...old,...patch}));if(metadataPanel.current)metadataPanel.current.open=true;}
  return;
 }
 const key=({title:'title',tags:'tags',category:'collection',prompt:'prompt_text'})[target];
 if(!key)return;
 if(key==='title')value=value.slice(0,250);
 if(key==='collection')value=value.slice(0,180);
 if(key==='tags')value=value.split(',').map(t=>t.trim().slice(0,80)).filter(Boolean).slice(0,25).join(', ');
 set(key,value);if(key==='title'||key==='tags'||key==='collection')if(metadataPanel.current)metadataPanel.current.open=true;
 }}/>}
   {reference&&<ReferenceLibrary onClose={()=>setReference(null)} onPick={value=>{setDirty(true);if(reference==='before')setBefore(value);else setResult(old=>[...old,value].slice(0,5));setReference(null);}}/>}
 </Dialog>;
}


