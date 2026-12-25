import {db} from './supabase';
import {THUMB_BUCKET,thumbPath} from './thumbnails';

// Never make the library depend on storage availability. Missing/slow thumbnails
// use the existing authenticated media route, which can generate them on demand.
export async function signPreviews(paths,timeoutMs=700){
 if(!paths.length)return {};
 let timer;
 try{
  const mapped=new Map(paths.map(path=>[thumbPath(path),path]));
  const work=db().storage.from(THUMB_BUCKET).createSignedUrls([...mapped.keys()],300);
  const result=await Promise.race([work,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})]);
  const urls=Object.create(null);
  if(result&&!result.error)for(const row of result.data||[]){const path=mapped.get(row.path);if(path&&row.signedUrl&&!row.error)urls[path]=row.signedUrl;}
  return urls;
 }catch{return {};}finally{clearTimeout(timer);}
}
