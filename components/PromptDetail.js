'use client';
import {useMemo,useState} from 'react';
import Dialog from './Dialog';
import {imagesOf,mediaSrc,variables,fillPrompt,dateLabel} from '../lib/client.mjs';
export default function PromptDetail({p,onClose,onEdit,onTemplate,onFavorite,onTrash,onRestore,onPurge,onVersion,onCopy,busy}){
 const images=imagesOf(p);
 const [index,setIndex]=useState(0),[compare,setCompare]=useState(false),[split,setSplit]=useState(50),[mode,setMode]=useState('prompt'),[values,setValues]=useState({});
 const vars=useMemo(()=>variables(p.prompt_text),[p.prompt_text]);
 const after=images[Math.min(index,images.length-1)], before=p.original_image_url;
 const built=fillPrompt(p.prompt_text,values);
 return <Dialog title={p.title} onClose={onClose} busy={busy} wide>
  <div className="detail-layout">
   <div className="visual-panel">
    {compare&&before&&after?<div className="comparison">
      <div className="compare-frame"><img src={mediaSrc(after)} alt="After"/><img src={mediaSrc(before)} alt="Before" style={{clipPath:'inset(0 '+(100-split)+'% 0 0)'}}/><div className="compare-divider" style={{left:split+'%'}}/><span className="compare-before">BEFORE</span><span className="compare-after">AFTER</span></div>
      <label>Comparison position<input type="range" min="0" max="100" value={split} onChange={e=>setSplit(+e.target.value)}/></label>
    </div>:after||before?<img className="detail-image" src={mediaSrc(after||before)} alt={p.title}/>:<div className="no-image big">{p.type==='chat'?'CHAT':p.type.toUpperCase()}</div>}
    {before&&after&&<button className={'btn '+(compare?'primary':'')} onClick={()=>setCompare(x=>!x)}>{compare?'Exit comparison':'Before / after comparison'}</button>}
    {images.length>1&&<div className="thumb-strip">{images.map((image,i)=><button className={'thumb-button '+(i===index?'chosen':'')} key={i} aria-label={'Result '+(i+1)} onClick={()=>setIndex(i)}><img src={mediaSrc(image)} alt={'Result '+(i+1)}/></button>)}</div>}
    <div className="meta"><span className={'type-tag '+p.type}>{p.type}</span><span>{p.tool||'No tool'}</span><span>{p.collection||'Unfiled'}</span><span>{dateLabel(p.created_at)}</span></div>
    {p.deleted_at&&<p className="notice">In Trash since {dateLabel(p.deleted_at)}.</p>}
   </div>
   <div className="detail-content">
    <nav className="detail-tabs" aria-label="Prompt details">{[['prompt','Prompt'],['builder','Builder'],['history','History']].map(([key,label])=><button key={key} className={'btn '+(mode===key?'primary':'')} aria-pressed={mode===key} onClick={()=>setMode(key)}>{label}{key==='history'?' ('+(p.versions?.length||0)+')':''}</button>)}</nav>
    {mode==='prompt'&&<><pre className="prompt-text">{p.prompt_text}</pre><button className="btn primary" onClick={()=>onCopy(p.prompt_text)}>Copy prompt</button></>}
    {mode==='builder'&&<><p className="small">Fill in variables without changing the original saved prompt.</p>{vars.length?vars.map(v=><label key={v}>{v}<input value={values[v]||''} onChange={e=>setValues(old=>({...old,[v]:e.target.value}))} placeholder={'Enter '+v}/></label>):<p className="notice">Add [subject] or {'{style}'} to a prompt to create variables.</p>}<pre className="prompt-text">{built}</pre><button className="btn primary" onClick={()=>onCopy(built)}>Copy customized prompt</button></>}
    {mode==='history'&&<div className="history">{!p.versions?.length&&<p className="notice">No previous versions yet. Editing this prompt automatically preserves its previous version.</p>}{(p.versions||[]).map((v,i)=><details className="revision" key={i}><summary>Revision {p.versions.length-i} · {dateLabel(v.saved_at)}</summary><b>{v.title}</b><pre className="prompt-text">{v.prompt_text}</pre><button className="btn" disabled={busy||!!p.deleted_at} onClick={()=>{if(window.confirm('Restore this revision? Your current version will be kept in history.'))onVersion(i);}}>Restore revision</button></details>)}</div>}
    <div className="tags">{(p.tags||[]).map((t,i)=><span key={i} className="tag">{t}</span>)}</div>
    {typeof p.video_url==='string'&&/^https?:\/\//i.test(p.video_url)&&<a href={p.video_url} target="_blank" rel="noreferrer">Open source link ↗</a>}
    <div className="detail-actions">{p.deleted_at?<><button className="btn primary" disabled={busy} onClick={onRestore}>Restore from Trash</button><button className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('Permanently delete this prompt and its revision history? This cannot be undone without a backup.'))onPurge();}}>Delete permanently</button></>:<><button className="btn" disabled={busy} onClick={onFavorite}>{p.is_favorite?'★ Favorited':'☆ Favorite'}</button><button className="btn" disabled={busy} onClick={onTemplate}>Use template</button><button className="btn" disabled={busy} onClick={onEdit}>Edit</button><button className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('Move this prompt to Trash? You can restore it later.'))onTrash();}}>Move to Trash</button></>}</div>
   </div>
  </div>
 </Dialog>;
}

