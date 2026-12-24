'use client';
import {useEffect,useRef} from 'react';
export default function Dialog({title,children,onClose,busy=false,wide=false}){
  const ref=useRef(null);
  useEffect(()=>{const el=ref.current;el.showModal();return()=>{if(el.open)el.close();};},[]);
  return <dialog ref={ref} className={'dialog '+(wide?'wide':'')} onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onClick={e=>{if(e.target===ref.current&&!busy)onClose();}} aria-labelledby="dialog-title">
    <div className="dialog-inner">
      <header className="dialog-head"><h2 id="dialog-title">{title}</h2><button className="btn icon-btn" disabled={busy} onClick={onClose} aria-label="Close dialog">×</button></header>
      {children}
    </div>
  </dialog>;
}
