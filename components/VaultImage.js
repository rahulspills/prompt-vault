'use client';
import {useEffect,useRef,useState} from 'react';
import {MobileIcon} from './MobileNav';
import {mediaSrc,pathOf} from '../lib/client.mjs';
import {edgeMatte} from '../lib/image-matte.mjs';

// In-memory colors only. No image copies, extra storage, or server requests
// are needed for a successful CORS-enabled preview.
const palette=new Map(),jobs=new Set();
let scheduled=false;
function schedule(){
 if(scheduled||!jobs.size)return;
 scheduled=true;
 const run=()=>{scheduled=false;const job=jobs.values().next().value;if(job){jobs.delete(job);job();}schedule();};
 if(typeof window.requestIdleCallback==='function')window.requestIdleCallback(run,{timeout:800});
 else setTimeout(run,24);
}
function enqueue(job){jobs.add(job);schedule();return()=>jobs.delete(job);}
function remember(key,color){
 if(!key||!color)return;
 palette.delete(key);palette.set(key,color);
 if(palette.size>160)palette.delete(palette.keys().next().value);
}
function extract(img){
 if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>12000000)return null;
 try{
  const size=12,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const context=canvas.getContext('2d',{willReadFrequently:true});if(!context)return null;
  context.drawImage(img,0,0,size,size);
  const axis=img.naturalWidth/img.naturalHeight<(img.clientWidth/Math.max(1,img.clientHeight))?'sides':'top';
  return edgeMatte(context.getImageData(0,0,size,size).data,size,axis);
 }catch{return null;} // CORS, unsupported canvas, etc.: keep the neutral matte.
}
export function ImageUnavailable(){
 return <span className="vault-image-unavailable" role="img" aria-label="Image unavailable"><MobileIcon name="image" size={22}/><span>Image unavailable</span></span>;
}
// Adaptive previews first use anonymous CORS so the loaded bitmap can be sampled.
// If a server rejects CORS, the same URL gets one ordinary image attempt before
// moving to the next source. Non-adaptive viewers keep their original behavior.
export default function VaultImage({value,preview,thumbnail=true,adaptive=false,alt,className='',loading='lazy',fetchPriority,style,draggable}){
 const sources=[...new Set([preview,thumbnail?mediaSrc(value,true):null,mediaSrc(value)].filter(Boolean))].flatMap(src=>adaptive?[{src,cors:true},{src,cors:false}]:[{src,cors:false}]);
 return <ImageAttempt key={JSON.stringify(sources)} sources={sources} paletteKey={pathOf(value)} {...{adaptive,alt,className,loading,fetchPriority,style,draggable}}/>;
}
function ImageAttempt({sources,paletteKey,adaptive,alt,className,loading,fetchPriority,style,draggable}){
 const [attempt,setAttempt]=useState(0),[matte,setMatte]=useState(()=>adaptive?palette.get(paletteKey):null);
 const cancel=useRef(null);
 useEffect(()=>()=>cancel.current?.(),[]);
 const source=sources[attempt];
 if(!source)return <ImageUnavailable/>;
 function loaded(e){
  const img=e.currentTarget;img.dataset.previewLoaded='true';
  if(!adaptive||matte)return;
  const known=palette.get(paletteKey);if(known){setMatte(known);return;}
  cancel.current?.();
  cancel.current=enqueue(()=>{if(!img.isConnected)return;const color=extract(img);if(color){remember(paletteKey,color);setMatte(color);}});
 }
 function failed(){cancel.current?.();setAttempt(n=>n===attempt?n+1:n);}
 return <img key={attempt} className={className+(adaptive?' adaptive-preview':'')} crossOrigin={source.cors?'anonymous':undefined} src={source.src} alt={alt} loading={loading} fetchPriority={fetchPriority} decoding="async" draggable={draggable} style={matte?{...style,'--image-matte':matte}:style} onLoad={loaded} onError={failed}/>;
}
