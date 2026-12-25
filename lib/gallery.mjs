import {imagesOf,pathOf,mediaSrc} from './client.mjs';
export const coverOf=p=>imagesOf(p)[0]||p.original_image_url||null;
export function wideMobileCards(rows,complete=true){
 const wide=new Set();let run=[];
 function flush(){if(run.length%2)wide.add(run[run.length-1].id);run=[];}
 for(const row of rows){if(coverOf(row))run.push(row);else{flush();wide.add(row.id);}}
 if(complete)flush();return wide;
}
export function previewPaths(rows){return [...new Set(rows.map(p=>pathOf(coverOf(p))).filter(Boolean))];}
export function applyPreviewUrls(rows,urls){
 return rows.map(p=>{const path=pathOf(coverOf(p));if(!path||!Object.hasOwn(urls,path))return p;const next=urls[path]||'';return p.previewUrl===next?p:{...p,previewUrl:next};});
}

// Reuse the exact signed cover URL in the detail view. Other images use the
// authenticated thumbnail endpoint; originals remain available in the viewer.
export function previewSrc(p,image){
 const path=pathOf(image);
 return path&&path===pathOf(coverOf(p))&&p.previewUrl?p.previewUrl:mediaSrc(image,true);
}
export function preservePreview(previous,next){
 const same=pathOf(coverOf(previous))===pathOf(coverOf(next));
 return same&&previous?.previewUrl?{...next,previewUrl:previous.previewUrl}:next;
}
