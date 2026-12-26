import sharp from 'sharp';

// Keep the base64 image well under the hosted service's conservative inline
// payload budget. Do not upload to a public URL or retain any image bytes.
export const MAX_VISION_JPEG_BYTES=125000;
export async function prepareVisionImage(data){
 const pipeline=sharp(data,{limitInputPixels:16000000,failOn:'error'});
 const meta=await pipeline.metadata();
 if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw Error('Use a single-frame JPG, PNG or WebP image.');
 for(const [size,quality] of [[1024,80],[1024,65],[768,65],[512,60],[384,50],[256,45]]){
  const result=await pipeline.clone().rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality,mozjpeg:true}).toBuffer();
  if(result.length<=MAX_VISION_JPEG_BYTES)return 'data:image/jpeg;base64,'+result.toString('base64');
 }
 throw Error('Could not compress the image to the NVIDIA vision size limit.');
}
