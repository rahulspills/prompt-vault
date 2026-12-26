'use client';
import {memo,useRef,useState,useEffect} from 'react';
import {imagesOf,mediaSrc} from '../lib/client.mjs';
import {MobileIcon} from './MobileNav';
export default memo(function PromptCard({p,selected,selecting,blocked,pending,wide,priority,handlers}){
 const image=imagesOf(p)[0]||p.original_image_url;
 const fallback=mediaSrc(image,true), original=mediaSrc(image);
 const src=p.previewUrl||fallback;
 const stage=useRef(null),copyTimer=useRef(null);
 const [copied,setCopied]=useState(false);
 useEffect(()=>()=>clearTimeout(copyTimer.current),[]);
 async function copyCard(){if(await handlers.current.copy(p.prompt_text,p.id)){setCopied(true);clearTimeout(copyTimer.current);copyTimer.current=setTimeout(()=>setCopied(false),1600);}}
 function fail(e){
  const img=e.currentTarget;
  if(p.previewUrl&&img.getAttribute('src')===p.previewUrl){img.src=fallback;return;}
  if(img.getAttribute('src')===fallback){img.src=original;return;}
  img.style.visibility='hidden';stage.current?.classList.add('image-unavailable');
 }
 return <article className={'card '+(image?'image-card':'text-card')+(wide?' wide-card':'')+(selected?' selected-card':'')} onPointerDown={e=>handlers.current.pressStart(e,p)} onPointerMove={e=>handlers.current.pressMove(e)} onPointerUp={()=>handlers.current.pressEnd()} onPointerCancel={()=>handlers.current.pressEnd()} onContextMenu={e=>{if(e.target.closest(".card-actions,.card-more")){e.preventDefault();handlers.current.pressEnd();return;}if(!p.deleted_at&&!selecting){e.preventDefault();handlers.current.pressEnd();handlers.current.quick(p);}}}>
 <button ref={stage} className="card-media" onClick={()=>handlers.current.open(p)} aria-label={'Open '+p.title}>
  {image?<><span className="preview-placeholder" aria-hidden="true"><MobileIcon name="image" size={24}/></span>{src&&<img key={src} src={src} onLoad={e=>{e.currentTarget.dataset.previewLoaded="true";}} onError={fail} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} decoding="async" alt={p.title}/>}</>:<div className="classic-snippet"><span>{p.prompt_text}</span></div>}
  <span className={'classic-type-badge badge-'+p.type} title={p.type} aria-label={p.type}><MobileIcon name={p.type==='image'?'image':p.type==='video'?'video':p.type==='chat'?'chat':'file'} size={16}/></span>
  {imagesOf(p).length>1&&<span className="classic-image-count">+{imagesOf(p).length-1}</span>}
 </button>
 <div className="card-body" onClick={e=>{if(!e.target.closest("button,a,input")&&!window.getSelection()?.toString())handlers.current.open(p);}}>
  <div className="classic-card-title-row"><button className="card-title" title={p.title} onClick={()=>handlers.current.open(p)}>{p.title}</button>{!p.deleted_at&&<button className="card-more" aria-label={'Actions for '+p.title} onClick={e=>{e.stopPropagation();handlers.current.quick(p);}}><MobileIcon name="more" size={17}/></button>}</div>
  <p className="small card-meta">{p.tool||'No tool'}{p.collection?' · '+p.collection:''}</p>
  <p className="card-preview">{p.prompt_text}</p>
  <div className="classic-card-footer">
   {(p.tags||[]).length>0&&<div className="tags">{(p.tags||[]).slice(0,2).map((t,i)=><span className="tag" key={i}>{t}</span>)}{p.tags.length>2&&<span className="tag">+{p.tags.length-2}</span>}</div>}
   <div className="card-actions" onClick={e=>e.stopPropagation()}>{selecting?<button className="btn block" onClick={()=>handlers.current.select(p.id)} aria-pressed={selected}>{selected?'✓ Selected':'Select'}</button>:p.deleted_at?<button className="btn primary block" disabled={blocked} onClick={()=>handlers.current.restore(p)}>Restore</button>:<><button className={'btn card-copy '+(copied?'classic-copied':'')} onClick={copyCard}>{copied?'Copied ✓':'Copy'}</button><button className={'btn icon-btn card-favorite '+(p.is_favorite?'favorite':'')} disabled={blocked||pending} aria-label={p.is_favorite?'Remove favorite':'Add favorite'} aria-pressed={!!p.is_favorite} aria-busy={pending} onClick={()=>handlers.current.favorite(p)}><MobileIcon name="favorite" size={17}/></button></>}</div>
  </div>
 </div>
 </article>;
});
