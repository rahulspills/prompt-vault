const LIMIT=3*1024*1024;
export const IMAGE_LIMIT=LIMIT;
export const COMPRESSIBLE_TYPES=['image/jpeg','image/png','image/webp'];
export function fitDimensions(w,h,maxSide){
 const scale=Math.min(1,maxSide/Math.max(w,h));
 return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
}
// Local-only compression. Never modify an image that is already within the upload limit.
export async function prepareImage(file,compress=false){
 if(file.size<=LIMIT)return file;
 if(!compress)throw new Error('Image exceeds 3 MB. Enable local compression or choose a smaller image.');
 if(!COMPRESSIBLE_TYPES.includes(file.type))throw new Error('Oversized GIFs cannot be compressed without losing animation. Choose a smaller GIF.');
 let bitmap;
 try{
  if(typeof createImageBitmap==='function')bitmap=await createImageBitmap(file);
  else {
   const url=URL.createObjectURL(file);
   try{bitmap=new Image();bitmap.src=url;await bitmap.decode();}finally{URL.revokeObjectURL(url);}
  }
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Image compression is unavailable.');
  let side=Math.min(2560,Math.max(bitmap.width,bitmap.height));
  for(let i=0;i<8;i++){
   const {width,height}=fitDimensions(bitmap.width,bitmap.height,side);
   canvas.width=width;canvas.height=height;ctx.clearRect(0,0,width,height);ctx.drawImage(bitmap,0,0,width,height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',Math.max(.65,.9-i*.04)));
   if(blob&&blob.size<=LIMIT&&['image/webp','image/png'].includes(blob.type))return new File([blob],file.name.replace(/\.[^.]+$/,'')+(blob.type==='image/webp'?'.webp':'.png'),{type:blob.type,lastModified:Date.now()});
   side=Math.floor(side*.76);
  }
  throw new Error('Could not reduce this image below 3 MB.');
 }finally{bitmap?.close?.();}
}
