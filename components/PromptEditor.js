'use client';
import {useState,useEffect} from 'react';
import Dialog from './Dialog';
import {imagesOf,mediaSrc,upload,send} from '../lib/client.mjs';
const start={type:'image',title:'',prompt_text:'',tool:'Gemini',tags:[],collection:'',is_favorite:false,video_url:'',rating:0};
function Thumbnail({value,onRemove}){
 const [src,setSrc]=useState('');
 useEffect(()=>{if(typeof value==='string'){setSrc(mediaSrc(value));return;}const url=URL.createObjectURL(value);setSrc(url);return()=>URL.revokeObjectURL(url);},[value]);
 return <div className="thumb-frame"><img src={src||undefined} alt="Selected image"/><button type="button" className="btn icon-btn remove" onClick={onRemove} aria-label="Remove image">×</button></div>;
}
export default function PromptEditor({record,folders,initialFolder,onClose,onSave,onError,template=false}){
 const [form,setForm]=useState(()=>({...start,collection:initialFolder||'',...record,title:template?(record?.title||'')+' (copy)':record?.title||'',tags:(record?.tags||[]).join(', '),video_url:record?.video_url||'',is_favorite:template?false:!!record?.is_favorite}));
 const [result,setResult]=useState(()=>template?[]:imagesOf(record)),[before,setBefore]=useState(()=>template?null:record?.original_image_url||null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const set=(key,value)=>setForm(p=>({...p,[key]:value}));
 function selectFiles(e,original=false){
  const picked=[...e.target.files];e.target.value='';
  if(picked.some(f=>f.size>3*1024*1024)){setError('Select images under 3 MB each.');return;}
  if(original)setBefore(picked[0]||null);else if(result.length+picked.length>5)setError('Maximum five result images.');else setResult(old=>[...old,...picked]);
 }
 async function save(e){
  e.preventDefault();setBusy(true);setError('');
  try{
   const uploaded=[];
   for(let i=0;i<result.length;i++){
    const image=result[i];
    uploaded.push(typeof image==='string'?image:await upload(image));
    setResult([...uploaded,...result.slice(i+1)]);
   }
   // Retain successful uploads in this editor on retry.
   setResult(uploaded);
   const oldImage=before&&typeof before!=='string'?await upload(before):before;
   setBefore(oldImage);
   const payload={...form,tags:form.tags.split(',').map(v=>v.trim()).filter(Boolean),image_urls:uploaded,original_image_url:oldImage};
   delete payload.versions;delete payload.search_text;delete payload.import_key;
   const editing=record?.id&&!template;
   const saved=await send(editing?'/api/prompts/'+encodeURIComponent(record.id):'/api/prompts',editing?'PUT':'POST',payload);
   onSave(saved);
  }catch(e){setError(e.message);if(e.status===401)onError(e);}
  finally{setBusy(false);}
 }
 return <Dialog title={record?.id&&!template?'Edit prompt':'New prompt'} onClose={onClose} busy={busy} wide>
  <form className="editor" onSubmit={save}>
   <div className="form-fields">
    <label>Title<input required maxLength={250} value={form.title} onChange={e=>set('title',e.target.value)} placeholder="Premium studio portrait"/></label>
    <div className="form-pair"><label>Type<select value={form.type} onChange={e=>set('type',e.target.value)}>{['image','video','chat','other'].map(t=><option key={t}>{t}</option>)}</select></label><label>AI tool<input maxLength={120} value={form.tool||''} onChange={e=>set('tool',e.target.value)} placeholder="Gemini / ChatGPT"/></label></div>
    <label>Collection / folder<input list="vault-collections" maxLength={180} value={form.collection||''} onChange={e=>set('collection',e.target.value)} placeholder="Portraits / Paper art"/><datalist id="vault-collections">{folders.filter(f=>f.name).map(f=><option key={f.name} value={f.name}/>)}</datalist><small>Use / for nested folder paths, or leave blank.</small></label>
    <label>Prompt<textarea required rows={10} maxLength={60000} value={form.prompt_text} onChange={e=>set('prompt_text',e.target.value)} placeholder="Create an image of [subject] in {style}…"/><small>{form.prompt_text.length.toLocaleString()} characters · brackets create reusable variables</small></label>
    <label>Tags<input value={form.tags} onChange={e=>set('tags',e.target.value)} placeholder="portrait, studio, editorial"/></label>
    <label>Source link (optional)<input type="url" value={form.video_url} onChange={e=>set('video_url',e.target.value)} placeholder="https://… (website, video, post)"/></label>
    <label className="check"><input type="checkbox" checked={form.is_favorite} onChange={e=>set('is_favorite',e.target.checked)}/> Favorite this prompt</label>
   </div>
   <div className="editor-media">
    <h3>Before image</h3><p className="small">Original or reference for comparison.</p>
    {before?<Thumbnail value={before} onRemove={()=>setBefore(null)}/>:<label className="drop">+ Add original<input type="file" accept="image/jpeg,image/png,image/gif,image/webp" onChange={e=>selectFiles(e,true)}/></label>}
    <h3>Result images <span className="counter">{result.length}/5</span></h3>
    <div className="thumb-grid">{result.map((v,i)=><Thumbnail key={i} value={v} onRemove={()=>setResult(old=>old.filter((_,n)=>i!==n))}/>)}</div>
    {result.length<5&&<label className="drop">+ Add results<input type="file" multiple accept="image/jpeg,image/png,image/gif,image/webp" onChange={e=>selectFiles(e)}/></label>}
    <p className="small">JPG, PNG, GIF or WebP · 3 MB each.</p>
   </div>
   {error&&<p className="notice error" role="alert">{error}</p>}
   <footer className="dialog-foot"><button className="btn" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy?'Saving…':'Save prompt'}</button></footer>
  </form>
 </Dialog>;
}

