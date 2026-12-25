'use client';
import {memo,useRef} from 'react';
import {imagesOf,mediaSrc} from '../lib/client.mjs';
import {MobileIcon} from './MobileNav';
export default memo(function PromptCard({p,selected,selecting,blocked,pending,wide,priority,handlers}){
 const image=imagesOf(p)[0]||p.original_image_url;
 const fallback=mediaSrc(image,true), original=mediaSrc(image);
 const src=p.previewUrl||fallback;
 const stage=useRef(null);
 function fail(e){
  const img=e.currentTarget;
  if(p.previewUrl&&img.getAttribute('src')===p.previewUrl){img.src=fallback;return;}
  if(img.getAttribute('src')===fallback){img.src=original;return;}
  img.style.visibility='hidden';stage.current?.classList.add('image-unavailable');
 }
 return <article className={'card '+(image?'image-card':'text-card')+(wide?' wide-card':'')+(selected?' selected-card':'')} onPointerDown={e=>handlers.current.pressStart(e,p)} onPointerMove={e=>handlers.current.pressMove(e)} onPointerUp={()=>handlers.current.pressEnd()} onPointerCancel={()=>handlers.current.pressEnd()} onContextMenu={e=>{if(!p.deleted_at){e.preventDefault();handlers.current.pressEnd();handlers.current.quick(p);}}}>
 {image&&<button ref={stage} className="card-media" onClick={()=>handlers.current.open(p)} aria-label={'Open '+p.title}><span className="preview-placeholder" aria-hidden="true"><MobileIcon name="image" size={24}/></span>{src&&<img key={src} src={src} onLoad={e=>{e.currentTarget.dataset.previewLoaded="true";}} onError={fail} loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} decoding="async" alt={p.title}/>} {imagesOf(p).length>1&&<span className="image-badge"><MobileIcon name="image" size={12}/> {imagesOf(p).length}</span>}</button>}
 <div className="card-body" onClick={e=>{if(!e.target.closest("button,a,input")&&!window.getSelection()?.toString())handlers.current.open(p);}}>
  <div className="card-labels"><span className={'type-tag '+p.type}>{!image&&<MobileIcon name={p.type==='chat'?'chat':p.type==='video'?'video':'file'} size={14}/>} {p.type}</span>{!p.deleted_at&&<button className="card-more" aria-label={'Actions for '+p.title} onClick={()=>handlers.current.quick(p)}><MobileIcon name="more" size={19}/></button>}</div>
  <button className="card-title" onClick={()=>handlers.current.open(p)}>{p.title}</button>
  <p className="small card-meta">{p.tool||'No tool'}{p.collection?' · '+p.collection:''}</p>
  <p className="card-preview">{p.prompt_text}</p>
  <div className="tags">{(p.tags||[]).slice(0,2).map((t,i)=><span className="tag" key={i}>{t}</span>)}</div>
  <div className="card-actions">{selecting?<button className="btn block" onClick={()=>handlers.current.select(p.id)} aria-pressed={selected}>{selected?'✓ Selected':'Select'}</button>:p.deleted_at?<button className="btn primary block" disabled={blocked} onClick={()=>handlers.current.restore(p)}>Restore</button>:<><button className="btn card-copy" onClick={()=>handlers.current.copy(p.prompt_text,p.id)}><MobileIcon name="copy" size={16}/> Copy</button><button className={'btn icon-btn card-favorite '+(p.is_favorite?'favorite':'')} disabled={blocked||pending} aria-label={p.is_favorite?'Remove favorite':'Add favorite'} aria-pressed={!!p.is_favorite} aria-busy={pending} onClick={()=>handlers.current.favorite(p)}><MobileIcon name="favorite" size={19}/></button></>}</div>
 </div>
 </article>;
});
