'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import Dialog from './Dialog';
import dynamic from 'next/dynamic';
const AILab=dynamic(()=>import('./AILab'));
import ImageViewer from './ImageViewer';
import {previewSrc} from '../lib/gallery.mjs';
import {MobileIcon} from './MobileNav';
import {imagesOf,mediaSrc,variables,fillPrompt,dateLabel} from '../lib/client.mjs';
function highlighted(text){
 return (text||'').split(/(\[[^\]\n]+\]|\{[^}\n]+\})/g).map((part,i)=>/^(\[.+\]|\{.+\})$/.test(part)?<mark className="classic-prompt-var" key={i}>{part}</mark>:part);
}
export default function PromptDetail({p,onClose,onEdit,onTemplate,onFavorite,onTrash,onRestore,onPurge,onVersion,onCopy,busy,loading=false,detailError,onRetry,onLoadHistory,onError}){
 const images=imagesOf(p);
 const [index,setIndex]=useState(0),[compare,setCompare]=useState(false),[split,setSplit]=useState(50),[mode,setMode]=useState('prompt'),[values,setValues]=useState({});
 const [viewer,setViewer]=useState(false),swipe=useRef(null);
 const [aiBuilder,setAiBuilder]=useState(null),[aiTemplate,setAiTemplate]=useState(null);
 const [copyState,setCopyState]=useState(''),copyTimer=useRef(null);
 useEffect(()=>()=>clearTimeout(copyTimer.current),[]);
 async function copyLocal(text){const ok=await onCopy(text);setCopyState(ok?'Copied!':'Copy unavailable');clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopyState(''),2200);}
 const template=aiTemplate??p.prompt_text;
 const vars=useMemo(()=>variables(template),[template]);
 const after=images[Math.min(index,images.length-1)], before=p.original_image_url;
 const preview=previewSrc(p,after||before);
 function previewFailed(e){
  const img=e.currentTarget,thumb=mediaSrc(after||before,true),original=mediaSrc(after||before);
  if(img.getAttribute('src')!==thumb&&img.getAttribute('src')!==original)img.src=thumb;
  else if(img.getAttribute('src')!==original)img.src=original;
 }
 const built=fillPrompt(template,values);
 const viewImages=images.length?images:before?[before]:[];
 const safeIndex=Math.max(0,Math.min(index,viewImages.length-1));
 const copyText=mode==='builder'?built:p.prompt_text;
 function swipeEnd(e){const g=swipe.current;swipe.current=null;if(!g||images.length<2)return;const t=e.changedTouches[0],dx=t.clientX-g.x,dy=t.clientY-g.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.4){g.swiped=true;setIndex(n=>(n+(dx<0?1:-1)+images.length)%images.length);swipe.current=g;setTimeout(()=>{if(swipe.current===g)swipe.current=null;},250);}}
 return <Dialog title={p.title} onClose={onClose} busy={busy&&!loading&&!detailError} wide kind="detail" footer={<footer className="mobile-detail-footer"><button className="btn primary block" onClick={()=>copyLocal(copyText)}><MobileIcon name="copy" size={18}/>{copyState||(mode==='builder'?'Copy customized prompt':'Copy prompt')}</button>{!p.deleted_at&&<button className={'btn icon-btn '+(p.is_favorite?'favorite':'')} disabled={busy} aria-label={p.is_favorite?'Remove favorite':'Add favorite'} aria-pressed={!!p.is_favorite} onClick={onFavorite}><MobileIcon name="favorite" size={21}/></button>}{!p.deleted_at&&<button className="btn icon-btn" disabled={busy} aria-label="Edit prompt" onClick={onEdit}><MobileIcon name="edit" size={21}/></button>}</footer>}>
  <div className="detail-layout">
   <div className="visual-panel">
    {compare&&before&&after?<div className="comparison">
      <div className="compare-frame"><img src={mediaSrc(after)} alt="After"/><img src={mediaSrc(before)} alt="Before" style={{clipPath:'inset(0 '+(100-split)+'% 0 0)'}}/><div className="compare-divider" style={{left:split+'%'}}/><span className="compare-before">BEFORE</span><span className="compare-after">AFTER</span></div>
      <label>Comparison position<input type="range" min="0" max="100" value={split} onChange={e=>setSplit(+e.target.value)}/></label>
    </div>:after||before?<button className="detail-image-button" aria-label="Open full-screen image viewer" onTouchStart={e=>{const t=e.touches[0];swipe.current={x:t.clientX,y:t.clientY};}} onTouchEnd={swipeEnd} onClick={()=>{if(!swipe.current?.swiped)setViewer(true);}}><img className="detail-image" key={preview} src={preview} decoding="async" onError={previewFailed} alt={p.title}/><span className="expand-image"><MobileIcon name="image" size={17}/> View image{images.length>1?' · '+(safeIndex+1)+'/'+images.length:''}</span></button>:<div className="detail-text-type"><MobileIcon name={p.type==='chat'?'chat':'file'} size={26}/><span>{p.type==='chat'?'Chat prompt':p.type[0].toUpperCase()+p.type.slice(1)+' prompt'}</span></div>}
    {before&&after&&<button className={'btn '+(compare?'primary':'')} onClick={()=>setCompare(x=>!x)}>{compare?'Exit comparison':'Before / after comparison'}</button>}
    {images.length>1&&<div className="thumb-strip">{images.map((image,i)=><button className={'thumb-button '+(i===index?'chosen':'')} key={i} aria-label={'Result '+(i+1)} onClick={()=>setIndex(i)}><img src={previewSrc(p,image)} loading="lazy" decoding="async" alt={'Result '+(i+1)}/></button>)}</div>}
    <div className="meta"><span className={'type-tag '+p.type}>{p.type}</span><span>{p.tool||'No tool'}</span><span>{p.collection||'Unfiled'}</span><span>{dateLabel(p.created_at)}</span></div>
    {p.deleted_at&&<p className="notice">In Trash since {dateLabel(p.deleted_at)}.</p>}
   </div>
   <div className="detail-content">
    <nav className="detail-tabs" aria-label="Prompt details">{[['prompt','Prompt'],['builder','Builder'],['history','History']].map(([key,label])=><button key={key} className={'btn '+(mode===key?'primary':'')} aria-pressed={mode===key} disabled={key==='history'&&busy&&!loading} onClick={()=>{setMode(key);if(key==='history')onLoadHistory?.();}}>{label}{key==='history'&&Array.isArray(p.versions)?' ('+p.versions.length+')':''}</button>)}</nav>
    {mode==='prompt'&&<>{!p.deleted_at&&<div className="builder-ai-actions"><button className="btn detail-ai-builder" onClick={()=>setAiBuilder('builder')}>✦ AI Builder</button><button className="btn detail-ai-more" onClick={()=>setAiBuilder('tools')}>AI Tools</button></div>}<div className="classic-prompt-box"><div className={'classic-prompt-head badge-'+p.type}>PROMPT</div><pre className="prompt-text">{highlighted(p.prompt_text)}</pre></div><button className="btn primary desktop-detail-copy" onClick={()=>copyLocal(p.prompt_text)}>{copyState||'Copy prompt'}</button></>}
    {mode==='builder'&&<>{!p.deleted_at&&<div className="builder-ai-actions"><button className="btn detail-ai-builder" onClick={()=>setAiBuilder('builder')}>✦ AI Builder</button><button className="btn detail-ai-more" onClick={()=>setAiBuilder('tools')}>AI Tools</button>{aiTemplate!==null&&<button className="btn" onClick={()=>{setAiTemplate(null);setValues({});}}>Use original</button>}</div>}<p className="small">{aiTemplate!==null?'AI preview · original prompt unchanged.':'Fill in variables without changing the original saved prompt.'}</p>{vars.length?vars.map(v=><label key={v}>{v}<input value={values[v]||''} onChange={e=>setValues(old=>({...old,[v]:e.target.value}))} placeholder={'Enter '+v}/></label>):(aiTemplate===null&&<p className="notice">Add [subject] or {'{style}'} to a prompt to create variables.</p>)}<pre className="prompt-text">{built}</pre><button className="btn primary desktop-detail-copy" onClick={()=>copyLocal(built)}>{copyState||'Copy customized prompt'}</button></>}
    {mode==='history'&&<div className="history">{loading&&<p className="small" role="status">Loading history…</p>}{detailError&&<div className="notice error">{detailError} <button className="btn" onClick={onRetry}>Retry</button></div>}{Array.isArray(p.versions)&&!p.versions.length&&<p className="notice">No previous versions yet. Editing this prompt automatically preserves its previous version.</p>}{(p.versions||[]).map((v,i)=><details className="revision" key={i}><summary>Revision {p.versions.length-i} · {dateLabel(v.saved_at)}</summary><b>{v.title}</b><pre className="prompt-text">{v.prompt_text}</pre><button className="btn" disabled={busy||!!p.deleted_at} onClick={()=>{if(window.confirm('Restore this revision? Your current version will be kept in history.'))onVersion(i);}}>Restore revision</button></details>)}</div>}
    <div className="tags">{(p.tags||[]).map((t,i)=><span key={i} className="tag">{t}</span>)}</div>
    {typeof p.video_url==='string'&&/^https?:\/\//i.test(p.video_url)&&<a className="source-link" href={p.video_url} target="_blank" rel="noreferrer"><MobileIcon name="external" size={18}/> Open source link</a>}
    <div className="detail-actions">{p.deleted_at?<><button className="btn primary" disabled={busy} onClick={onRestore}>Restore from Trash</button><button className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('Permanently delete this prompt and its revision history? This cannot be undone without a backup.'))onPurge();}}>Delete permanently</button></>:<><button className="btn desktop-detail-action" disabled={busy} onClick={onFavorite}>{p.is_favorite?'★ Favorited':'☆ Favorite'}</button><button className="btn" disabled={busy} onClick={onTemplate}>Use template</button><button className="btn desktop-detail-action" disabled={busy} onClick={onEdit}>Edit</button><button className="btn danger" disabled={busy} onClick={()=>{if(window.confirm('Move this prompt to Trash? You can restore it later.'))onTrash();}}>Move to Trash</button></>}</div>
   </div>
  </div>
  {aiBuilder&&<AILab dialogTitle={aiBuilder==='builder'?'AI Builder':'AI Tools'} initialTask={aiBuilder==='builder'?'builder':'customize'} allowedTasks={aiBuilder==='builder'?['builder']:['customize','variations','optimize','improve']} initialText={(aiBuilder==='builder'?template:mode==='builder'?built:p.prompt_text)||''} onError={onError} onClose={()=>setAiBuilder(null)} onApply={(target,value)=>{if(target==='prompt'){setAiTemplate(value);setValues({});setMode('builder');}}} applyLabel={aiBuilder==='builder'?'Use in Builder':'Use in preview'} applyConfirmation="Use this AI suggestion in the Builder preview? Your saved prompt will not change."/>}
  {viewer&&viewImages.length>0&&<ImageViewer images={viewImages} index={safeIndex} onIndex={setIndex} onClose={()=>setViewer(false)} title={p.title}/>}
 </Dialog>;
}


