import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {db} from './supabase';
export const THUMB_BUCKET='prompt-thumbnails';
export const thumbPath=path=>createHash('sha256').update(path).digest('hex')+'.webp';
let bucketReady;
export async function thumbnailBucket(){
 if(!bucketReady)bucketReady=(async()=>{
  const storage=db().storage;
  let {data}=await storage.getBucket(THUMB_BUCKET);
  if(!data){await storage.createBucket(THUMB_BUCKET,{public:false,fileSizeLimit:524288,allowedMimeTypes:['image/webp']});({data}=await storage.getBucket(THUMB_BUCKET));}
  if(!data||data.public)throw new Error('Private thumbnail storage unavailable');
  return storage.from(THUMB_BUCKET);
 })().catch(e=>{bucketReady=null;throw e;});
 return bucketReady;
}
export async function createThumbnail(bytes){
 return sharp(bytes,{limitInputPixels:40000000,animated:false}).rotate().resize({width:640,height:640,fit:'inside',withoutEnlargement:true}).webp({quality:65}).toBuffer();
}
export async function storeThumbnail(path,bytes){
 const tiny=await createThumbnail(bytes);
 if(tiny.length>524288)return null;
 const bucket=await thumbnailBucket();
 const result=await bucket.upload(thumbPath(path),tiny,{contentType:'image/webp',upsert:false,cacheControl:'300'});
 if(result.error){const check=await bucket.createSignedUrl(thumbPath(path),300);if(check.error)return null;}
 return tiny;
}
