'use client';
import {useEffect,useId,useRef} from 'react';
import {MobileIcon} from './MobileNav';
let openDialogs=0, previousOverflow='', previousScroll=0,restoreFrame=0;
export default function Dialog({title,children,onClose,busy=false,wide=false,kind='',footer=null}){
  const ref=useRef(null), titleId=useId();
  useEffect(()=>{
    const el=ref.current;
    if(openDialogs===0){previousOverflow=document.body.style.overflow;if(restoreFrame){cancelAnimationFrame(restoreFrame);restoreFrame=0;}else previousScroll=window.scrollY;document.body.style.overflow='hidden';}
    openDialogs++;
    el.showModal();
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
      viewport?.removeEventListener('resize',syncViewport);viewport?.removeEventListener('scroll',syncViewport);cancelAnimationFrame(viewportFrame);
      if(el.open)el.close();
      openDialogs=Math.max(0,openDialogs-1);
      if(openDialogs===0){document.body.style.overflow=previousOverflow;const y=previousScroll;restoreFrame=requestAnimationFrame(()=>{restoreFrame=0;if(openDialogs===0)window.scrollTo(0,y);});}
    };
  },[]);
  return <dialog ref={ref} className={'dialog '+(wide?'wide ':'')+(kind?'dialog-'+kind:'')} onCancel={e=>{e.preventDefault();e.stopPropagation();if(!busy)onClose();}} onClick={e=>{if(e.target===ref.current&&!busy)onClose();}} aria-labelledby={titleId}>
    <div className="dialog-inner">
      <header className="dialog-head"><h2 id={titleId}>{title}</h2><button className="btn icon-btn" disabled={busy} onClick={onClose} aria-label="Close dialog"><MobileIcon name="close" size={21}/></button></header>
      {children}
    </div>
    {footer}
  </dialog>;
}
