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
  return (text||'').replace(/\[([^\]\n]{1,80})\]|\{([^{}\n]{1,80})\}/g,(match,a,b)=>(Object.hasOwn(values,(a||b).trim())&&typeof values[(a||b).trim()]==='string'?values[(a||b).trim()].trim():null)||match);
}
export function networkMessage(error){
 if(error?.name==='TimeoutError')return 'The connection timed out. Check your library before trying a save again.';
 if(error instanceof TypeError)return 'Connection lost or unavailable. Check your internet and try again.';
 return error?.message||'Request failed.';
}
export async function request(url,options={}) {
 const {signal,timeout=45000,...init}=options;
 const timer=new AbortController(),id=setTimeout(()=>timer.abort(new DOMException('Request timed out','TimeoutError')),timeout);
 const combined=signal?AbortSignal.any([signal,timer.signal]):timer.signal;
 try{
  const response=await fetch(url,{...init,signal:combined,cache:'no-store',credentials:'same-origin'});
  let data;try{data=await response.json();}catch(e){if(combined.aborted)throw e;throw Object.assign(new Error('Unexpected server response. Please try again.'),{status:response.status});}
  if(!response.ok)throw Object.assign(new Error(data.error||'Request failed.'),{status:response.status});
  return data;
 }catch(e){
  if(signal?.aborted)throw signal.reason||e;
  if(timer.signal.aborted)throw Object.assign(new Error(networkMessage(timer.signal.reason)),{name:'TimeoutError',status:408});
  if(e instanceof TypeError)throw Object.assign(new Error(networkMessage(e)),{name:'NetworkError'});
  throw e;
 }finally{clearTimeout(id);}
}
export const send=(url,method,body,options={})=>request(url,{...options,method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
export const newCreateId=()=>crypto.randomUUID();
const uploadIds=new WeakMap();
export async function upload(file,signal) {
  if(file.size>3*1024*1024)throw new Error('Images must be under 3 MB. Resize or compress this image first.');
  let token=uploadIds.get(file);if(!token){token=crypto.randomUUID();uploadIds.set(file,token);}
  const data=new FormData();data.append('file',file);data.append('upload_id',token);
  return (await retryTransient(()=>request('/api/upload',{method:'POST',body:data,signal,timeout:60000}))).url;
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

// A content-only edit can be patched in place without resetting a long gallery.
export function sameGalleryOrder(before,after,{sort='newest',query='',filters={},tab='all',folder=null}={}){
 if(!before||before.id!==after?.id)return false;
 if(tab!=='all'&&tab!=='recent'&&tab!=='trash'&&tab!=='favorite'&&before.type!==after.type)return false;
 if(tab==='favorite'&&before.is_favorite!==after.is_favorite)return false;
 if(folder!==null&&before.collection!==after.collection)return false;
 if(sort==='az'&&before.title!==after.title||sort==='rating'&&before.rating!==after.rating||sort==='favorites'&&before.is_favorite!==after.is_favorite)return false;
 if(query&&['title','prompt_text','tool','collection','tags','video_url'].some(k=>JSON.stringify(before[k])!==JSON.stringify(after[k])))return false;
 if(filters.tool&&before.tool!==after.tool||filters.tag&&JSON.stringify(before.tags)!==JSON.stringify(after.tags)||filters.rating&&before.rating!==after.rating)return false;
 return true;
}
