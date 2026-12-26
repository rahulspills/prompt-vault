const LIMIT=3*1024*1024;
export const IMAGE_LIMIT=LIMIT;
export const STORAGE_TARGET=500*1024;
export const STORAGE_MAX_SIDE=2048;
export const COMPRESSIBLE_TYPES=['image/jpeg','image/png','image/webp'];
export function fitDimensions(w,h,maxSide){
 const scale=Math.min(1,maxSide/Math.max(w,h));
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}
// PNG animation control is required before IDAT; WebP signals animation in VP8X.
// If the header is inconclusive, prefer retaining the original over flattening it.
export function mayAnimate(bytes,type){
 if(type==='image/gif')return true;
 if(type==='image/jpeg')return false;
 const ascii=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n));
 if(type==='image/webp'){
  if(bytes.length<20||ascii(0,4)!=='RIFF'||ascii(8,4)!=='WEBP')return true;
  const chunk=ascii(12,4);
  return chunk==='VP8X'?bytes.length<21||!!(bytes[20]&2):!['VP8 ','VP8L'].includes(chunk);
 }
 if(type==='image/png'){
  if(bytes.length<8||bytes[0]!==137||ascii(1,3)!=='PNG')return true;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let at=8;at+8<=bytes.length;){
   const length=view.getUint32(at),kind=ascii(at+4,4);
   if(kind==='acTL')return true;
   if(kind==='IDAT')return false;
   if(at+12+length>bytes.length)return true;
   at+=12+length;
  }
 }
 return true;
}
export async function prepareImage(file,compress=false){
 if(!compress){
  if(file.size<=LIMIT)return file;
  throw new Error('Image exceeds 3 MB. Enable Save storage or choose a smaller image.');
 }
 if(file.size<=STORAGE_TARGET)return file;
 const withinLimit=file.size<=LIMIT;
 if(!COMPRESSIBLE_TYPES.includes(file.type)){
  if(withinLimit)return file;
  throw new Error('Oversized GIFs cannot be compressed without losing animation. Choose a smaller GIF.');
 }
 let bitmap;
 try{
  if(file.type!=='image/jpeg'&&mayAnimate(new Uint8Array(await file.slice(0,65536).arrayBuffer()),file.type)){
   if(withinLimit)return file;
   throw new Error('Animated or unsupported image exceeds 3 MB. Choose a smaller original.');
  }
  if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);
  else {
   const url=URL.createObjectURL(file);
   try{bitmap=new Image();bitmap.src=url;await bitmap.decode();}finally{URL.revokeObjectURL(url);}
  }
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Image compression is unavailable.');
  let side=Math.min(STORAGE_MAX_SIDE,Math.max(bitmap.width,bitmap.height)),best=null;
  for(let i=0;i<8;i++){
   const {width,height}=fitDimensions(bitmap.width,bitmap.height,side);
   canvas.width=width;canvas.height=height;ctx.clearRect(0,0,width,height);ctx.drawImage(bitmap,0,0,width,height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',Math.max(.72,.85-i*.025)));
   if(blob&&blob.size>0&&blob.type==='image/webp'&&(!best||blob.size<best.size))best=blob;
   if(best&&best.size<=STORAGE_TARGET)break;
   // Preserve a useful preview resolution; the hard upload limit still applies.
   if(side<=960)break;
   side=Math.max(960,Math.floor(side*.83));
  }
  if(best&&best.size<=LIMIT&&best.size<file.size)return new File([best],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:best.type,lastModified:Date.now()});
  if(withinLimit)return file;
  throw new Error('Could not reduce this image below 3 MB. Choose a smaller image.');
 }catch(e){if(withinLimit)return file;throw e;}
 finally{bitmap?.close?.();}
}
