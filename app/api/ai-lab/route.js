import { guard,json } from '../../../lib/auth';
import { AI_ENDPOINT,AI_MODEL,labEnabled,validateLabInput,buildLabRequest,readLabResponse,retryDelay,MAX_AI_IMAGE } from '../../../lib/ai-lab.mjs';
import sharp from 'sharp';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=30;
let blockedUntil=0,inFlight=false;
export async function GET(req){
 const denied=guard(req);if(denied)return denied;
 return json({enabled:labEnabled(process.env),model:AI_MODEL,retryAfter:Math.max(0,Math.ceil((blockedUntil-Date.now())/1000))});
}
export async function POST(req){
 const denied=guard(req);if(denied)return denied;
 if(!labEnabled(process.env))return json({error:'AI Lab is disabled. Configure the testing key and enable the lab in Vercel.'},503);
 if(blockedUntil>Date.now())return json({error:'NVIDIA rate limit reached. Wait before making another manual request.',retryAfter:Math.ceil((blockedUntil-Date.now())/1000)},429);
 if(inFlight)return json({error:'Another AI request is running. Wait for it to finish.',retryAfter:5},429);
 if(!req.headers.get('content-type')?.includes('application/json'))return json({error:'Expected a JSON request.'},415);
 if(Number(req.headers.get('content-length'))>2100000)return json({error:'AI input is too large.'},413);
 inFlight=true;
 try{
  let input;
  try{
   const reader=req.body?.getReader();if(!reader)throw Error('Missing input.');
   const chunks=[];let bytes=0;
   try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>2100000){await reader.cancel().catch(()=>{});return json({error:'AI input is too large.'},413);}chunks.push(Buffer.from(next.value));}}finally{reader.releaseLock();}
   input=validateLabInput(JSON.parse(Buffer.concat(chunks).toString('utf8')));
   if(input.image){
    const data=Buffer.from(input.image.slice(input.image.indexOf(',')+1),'base64');
    if(data.length>MAX_AI_IMAGE)throw Error('Image exceeds 1.5 MB.');
    // Decode and re-encode to strip metadata, validate image bytes and bound vision resolution.
    const pipeline=sharp(data,{limitInputPixels:16000000,failOn:'error'});
    const meta=await pipeline.metadata();
    if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw Error('Use a single-frame JPG, PNG or WebP image.');
    const scaled=await pipeline.rotate().resize({width:1200,height:1200,fit:'inside',withoutEnlargement:true}).flatten({background:'#ffffff'}).jpeg({quality:85}).toBuffer();
    input.image='data:image/jpeg;base64,'+scaled.toString('base64');
   }
  }catch(e){return json({error:e instanceof SyntaxError?'Invalid AI request.':input?.image?'Could not process this image. Choose a supported image under 1.5 MB.':String(e.message||'Invalid AI input.').slice(0,160)},400);}
  let response;
  try{response=await fetch(AI_ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+process.env.NVIDIA_API_KEY.trim(),'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(buildLabRequest(input)),cache:'no-store',redirect:'error',signal:AbortSignal.any([req.signal,AbortSignal.timeout(25000)])});}
  catch{return json({error:'NVIDIA did not respond in time or is unavailable. No automatic retry was made.'},502);}
  if(response.status===429){
   const seconds=retryDelay(response.headers.get('retry-after'));blockedUntil=Date.now()+seconds*1000;await response.body?.cancel().catch(()=>{});
   return json({error:'NVIDIA rate limit reached. No paid fallback will be used.',retryAfter:seconds},429,{'Retry-After':String(seconds)});
  }
  if(!response.ok){await response.body?.cancel().catch(()=>{});return json({error:response.status===401||response.status===403?'NVIDIA rejected the key. Check its validity and testing access in Vercel.':response.status===402?'NVIDIA requires payment or access. The request stopped; no paid fallback was used.':'NVIDIA could not complete the request. Try again manually later.'},502);}
  try{return json({...readLabResponse(await response.json()),model:AI_MODEL});}
  catch{return json({error:'NVIDIA returned an empty or unexpected result. No automatic retry was made.'},502);}
 }finally{inFlight=false;}
}
