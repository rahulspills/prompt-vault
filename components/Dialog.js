'use client';
import {useEffect,useId,useRef} from 'react';
import {MobileIcon} from './MobileNav';
let openDialogs=0, previousOverflow='', previousScroll=0;
export default function Dialog({title,children,onClose,busy=false,wide=false,kind='',footer=null}){
  const ref=useRef(null), titleId=useId();
  useEffect(()=>{
    const el=ref.current;
    if(openDialogs===0){previousOverflow=document.body.style.overflow;previousScroll=window.scrollY;document.body.style.overflow='hidden';}
    openDialogs++;
    el.showModal();
    return()=>{
      if(el.open)el.close();
      openDialogs=Math.max(0,openDialogs-1);
      if(openDialogs===0){document.body.style.overflow=previousOverflow;const y=previousScroll;requestAnimationFrame(()=>{if(openDialogs===0)window.scrollTo(0,y);});}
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
