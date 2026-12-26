'use client';
import {createContext,useContext,useEffect,useId,useRef,useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {MobileIcon} from './MobileNav';
let previousOverflow='', previousScroll=0,restoreFrame=0;
const dialogs=[],listeners=new Set();
const subscribe=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
const snapshot=()=>dialogs.at(-1)?.querySelector('.dialog-head')||null;
const publish=()=>listeners.forEach(fn=>fn());
const CloseContext=createContext(null);
export function DialogCloseButton({children,...props}){
 const close=useContext(CloseContext);
 return <button {...props} type="button" onClick={close}>{children}</button>;
}
export function VaultToast({text}){
 const target=useSyncExternalStore(subscribe,snapshot,()=>null);
 if(!text)return null;
 const toast=<div className={'toast'+(target?' dialog-toast':'')} role="status">{text}</div>;
 return target?createPortal(toast,target):toast;
}
export default function Dialog({title,children,onClose,busy=false,wide=false,kind='',footer=null}){
  const ref=useRef(null), titleId=useId(),timer=useRef(null),closing=useRef(false),drag=useRef(null),latest=useRef({busy,onClose});
  latest.current={busy,onClose};
  const sheet=['detail','editor','panel'].includes(kind);
  function requestClose(){
    if(latest.current.busy||closing.current)return;
    const el=ref.current;
    if(!el)return;
    closing.current=true;
    el.dataset.closing='true';
    const finish=async()=>{
      if(!ref.current)return;
      try{if(!latest.current.busy)await latest.current.onClose();}
      finally{if(ref.current){delete ref.current.dataset.closing;closing.current=false;}}
    };
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)void finish();
    else timer.current=setTimeout(finish,150);
  }
  function startDrag(e){
    if(latest.current.busy||closing.current||!e.isPrimary||e.button!==0)return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);
  }
  function endDrag(e,cancel=false){
    const start=drag.current;drag.current=null;
    if(cancel||!start||start.id!==e.pointerId)return;
    const dy=e.clientY-start.y,dx=e.clientX-start.x;
    if(dy>=48&&dy>Math.abs(dx)*1.3)requestClose();
  }
  useEffect(()=>{
    const el=ref.current;
    if(dialogs.length===0){previousOverflow=document.body.style.overflow;if(restoreFrame){cancelAnimationFrame(restoreFrame);restoreFrame=0;}else previousScroll=window.scrollY;document.body.style.overflow='hidden';}
    el.showModal();dialogs.push(el);publish();
    const viewport=window.visualViewport;
    let viewportFrame=0;
    function syncViewport(){cancelAnimationFrame(viewportFrame);viewportFrame=requestAnimationFrame(()=>{
     if(!viewport||window.innerWidth>850)return;
     const keyboard=Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop);
     if(keyboard>90){el.style.setProperty('--vault-keyboard-offset',keyboard+'px');el.style.setProperty('--vault-keyboard-height',Math.max(180,viewport.height-8)+'px');}
     else{el.style.removeProperty('--vault-keyboard-offset');el.style.removeProperty('--vault-keyboard-height');}
    });}
    viewport?.addEventListener('resize',syncViewport);viewport?.addEventListener('scroll',syncViewport);syncViewport();
    return()=>{
      clearTimeout(timer.current);closing.current=false;delete el.dataset.closing;
      viewport?.removeEventListener('resize',syncViewport);viewport?.removeEventListener('scroll',syncViewport);cancelAnimationFrame(viewportFrame);
      if(el.open)el.close();
      const index=dialogs.indexOf(el);if(index>=0)dialogs.splice(index,1);publish();
      if(dialogs.length===0){document.body.style.overflow=previousOverflow;const y=previousScroll;restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;if(dialogs.length===0)window.scrollTo(0,y);});}
    };
  },[]);
  return <CloseContext.Provider value={requestClose}><dialog ref={ref} className={'dialog '+(wide?'wide ':'')+(kind?'dialog-'+kind:'')} onCancel={e=>{e.preventDefault();e.stopPropagation();requestClose();}} onClick={e=>{if(e.target===ref.current)requestClose();}} onClickCapture={e=>{if(closing.current){e.preventDefault();e.stopPropagation();}}} onKeyDownCapture={e=>{if(closing.current&&e.key!=='Escape'){e.preventDefault();e.stopPropagation();}}} aria-labelledby={titleId}>
    <div className="dialog-inner">
      <header className="dialog-head">{sheet&&<div className="sheet-handle" aria-hidden="true" onPointerDown={startDrag} onPointerUp={endDrag} onPointerCancel={e=>endDrag(e,true)} onLostPointerCapture={()=>{drag.current=null;}}/>}<h2 id={titleId}>{title}</h2><button className="btn icon-btn" disabled={busy} onClick={requestClose} aria-label="Close dialog"><MobileIcon name="close" size={21}/></button></header>
      {children}
    </div>
    {footer}
  </dialog></CloseContext.Provider>;
}
