'use client';
import {useRef,useState} from 'react';
import Dialog from './Dialog';
import VaultImage from './VaultImage';
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export default function ImageViewer({images,index,onIndex,onClose,title}){
 const [zoom,setZoom]=useState(1),[offset,setOffset]=useState({x:0,y:0});
 const points=useRef(new Map()),gesture=useRef(null),stage=useRef(null),tap=useRef(0);
 const reset=()=>{setZoom(1);setOffset({x:0,y:0});};
 function go(delta){if(images.length<2)return;onIndex((index+delta+images.length)%images.length);reset();}
 function setScale(value){const z=clamp(value,1,4);setZoom(z);if(z===1)setOffset({x:0,y:0});else setOffset(old=>bounded(old.x,old.y,z));}
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function bounded(x,y,z){const rect=stage.current?.getBoundingClientRect();return {x:clamp(x,-(rect?.width||0)*(z-1)/2,(rect?.width||0)*(z-1)/2),y:clamp(y,-(rect?.height||0)*(z-1)/2,(rect?.height||0)*(z-1)/2)};}
 function down(e){
  e.currentTarget.setPointerCapture(e.pointerId);
  points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const all=[...points.current.values()];
  if(all.length===1)gesture.current={kind:'single',start:all[0],offset,zoom,moved:false};
  else if(all.length===2)gesture.current={kind:'pinch',distance:distance(all[0],all[1]),zoom,offset};
 }
 function move(e){
  if(!points.current.has(e.pointerId))return;
  points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const all=[...points.current.values()],g=gesture.current;if(!g)return;
  if(g.kind==='pinch'&&all.length===2){const z=clamp(g.zoom*distance(all[0],all[1])/Math.max(1,g.distance),1,4);setZoom(z);setOffset(bounded(g.offset.x,g.offset.y,z));}
  else if(g.kind==='single'&&all.length===1){const dx=all[0].x-g.start.x,dy=all[0].y-g.start.y;if(Math.abs(dx)+Math.abs(dy)>10)g.moved=true;if(g.zoom>1)setOffset(bounded(g.offset.x+dx,g.offset.y+dy,g.zoom));}
 }
 function up(e,canceled=false){
  const g=gesture.current;points.current.delete(e.pointerId);
  if(points.current.size)return;
  gesture.current=null;if(canceled||!g||g.kind==='pinch')return;
  const dx=e.clientX-g.start.x,dy=e.clientY-g.start.y;
  if(g.zoom===1&&Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.4){go(dx<0?1:-1);tap.current=0;return;}
  if(!g.moved&&Math.abs(dx)+Math.abs(dy)<12){const now=Date.now();if(now-tap.current<320){setScale(zoom>1?1:2);tap.current=0;}else tap.current=now;}
 }
 return <Dialog title={title+' · '+(index+1)+' / '+images.length} onClose={onClose} wide kind="viewer">
  <div className="image-viewer" onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();go(-1);}if(e.key==='ArrowRight'){e.preventDefault();go(1);}}}>
   <div className="viewer-stage" ref={stage} tabIndex={0} aria-label="Image viewer; swipe or use arrow keys to navigate, pinch or use zoom controls" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={e=>up(e,true)}>
    <VaultImage value={images[index]} thumbnail={false} loading="eager" alt={'Image '+(index+1)} draggable={false} style={{transform:'translate('+offset.x+'px,'+offset.y+'px) scale('+zoom+')'}}/>
   </div>
   <div className="viewer-controls">
    <button className="btn icon-btn" aria-label="Previous image" disabled={images.length<2} onClick={()=>go(-1)}>←</button>
    <button className="btn icon-btn" aria-label="Zoom out" disabled={zoom<=1} onClick={()=>setScale(zoom-.5)}>−</button>
    <button className="btn" onClick={reset} aria-label="Reset zoom">{Math.round(zoom*100)}%</button>
    <button className="btn icon-btn" aria-label="Zoom in" disabled={zoom>=4} onClick={()=>setScale(zoom+.5)}>+</button>
    <button className="btn icon-btn" aria-label="Next image" disabled={images.length<2} onClick={()=>go(1)}>→</button>
   </div>
   <p className="small viewer-hint">Swipe to browse · Pinch or double-tap to zoom</p>
  </div>
 </Dialog>;
}
