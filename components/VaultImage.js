'use client';
import {useState} from 'react';
import {MobileIcon} from './MobileNav';
import {mediaSrc} from '../lib/client.mjs';

export function ImageUnavailable(){
 return <span className="vault-image-unavailable" role="img" aria-label="Image unavailable"><MobileIcon name="image" size={22}/><span>Image unavailable</span></span>;
}
// Each source is attempted at most once. Remount on source change so an old
// failure cannot hide a new image. Thumbnails remain the default.
export default function VaultImage({value,preview,thumbnail=true,alt,className='',loading='lazy',fetchPriority,style,draggable}){
 const sources=[...new Set([preview,thumbnail?mediaSrc(value,true):null,mediaSrc(value)].filter(Boolean))];
 return <ImageAttempt key={JSON.stringify(sources)} sources={sources} {...{alt,className,loading,fetchPriority,style,draggable}}/>;
}
function ImageAttempt({sources,alt,className,loading,fetchPriority,style,draggable}){
 const [attempt,setAttempt]=useState(0);
 if(!sources[attempt])return <ImageUnavailable/>;
 return <img key={attempt} className={className} src={sources[attempt]} alt={alt} loading={loading} fetchPriority={fetchPriority} decoding="async" draggable={draggable} style={style} onLoad={e=>{e.currentTarget.dataset.previewLoaded='true';}} onError={()=>setAttempt(n=>n===attempt?n+1:n)}/>;
}
