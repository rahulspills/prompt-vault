export const imagesOf = p => Array.isArray(p?.image_urls) && p.image_urls.length ? p.image_urls : p?.result_image_url ? [p.result_image_url] : [];
export function pathOf(value) {
  if(typeof value!=='string')return '';
  let path='';
  if(value.startsWith('vault:')) path=value.slice(6);
  else {
    try {
      const u=new URL(value), prefix='/storage/v1/object/public/prompt-images/';
      if(u.pathname.startsWith(prefix))path=decodeURIComponent(u.pathname.slice(prefix.length));
    }catch{}
  }
  return /^[A-Za-z0-9][A-Za-z0-9_.-]{0,180}$/.test(path)&&!path.includes('..')?path:'';
}
export function mediaSrc(value,thumbnail=false) {
  const path=pathOf(value);
  return path?'/api/media?path='+encodeURIComponent(path)+(thumbnail?'&thumb=1':''):'';
}
export function variables(text) {
  return [...new Set(Array.from((text||'').matchAll(/\[([^\]\n]{1,80})\]|\{([^{}\n]{1,80})\}/g),m=>(m[1]||m[2]).trim()).filter(Boolean))];
}
export function fillPrompt(text,values) {
  return (text||'').replace(/\[([^\]\n]{1,80})\]|\{([^{}\n]{1,80})\}/g,(match,a,b)=>values[(a||b).trim()]?.trim()||match);
}
export async function request(url,options={}) {
  const response=await fetch(url,{...options,cache:'no-store',credentials:'same-origin'});
  let data;try{data=await response.json();}catch{throw Object.assign(new Error('Unexpected server response.'),{status:response.status});}
  if(!response.ok)throw Object.assign(new Error(data.error||'Request failed.'),{status:response.status});
  return data;
}
export const send=(url,method,body)=>request(url,{method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
export async function upload(file) {
  if(file.size>3*1024*1024)throw new Error('Images must be under 3 MB. Resize or compress this image first.');
  const data=new FormData();data.append('file',file);data.append('upload_id',crypto.randomUUID());
  return (await retryTransient(()=>request('/api/upload',{method:'POST',body:data}))).url;
}
export const dateLabel=v=>v?new Date(v).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';


// Keep untouched row references stable so favorite changes need not remount cards.
export function patchFavorite(row,id,value,updatedAt) {
  if(row?.id!==id)return row;
  return {...row,is_favorite:value,...(updatedAt?{updated_at:updatedAt}:{})};
}


export async function retryTransient(fn, attempts=3, delay=500){
 let error;
 for(let i=0;i<attempts;i++){
  try{return await fn();}catch(e){error=e;if(e.name==='AbortError'||(e.status&&![408,429,500,502,503,504].includes(e.status))||i===attempts-1)throw e;await new Promise(r=>setTimeout(r,delay*2**i));}
 }
 throw error;
}
