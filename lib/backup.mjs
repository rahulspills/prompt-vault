import { request,send,upload,imagesOf,pathOf,retryTransient } from './client.mjs';
const assetKey=value=>pathOf(value)||value;
function readData(blob) {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read image.'));reader.readAsDataURL(blob);});
}
async function allRecords(progress) {
  const rows=[],seen=new Set();let page=0,expected=null;
  while(true){
    const result=await request('/api/prompts?backup=1&page='+page);
    if(!Array.isArray(result.items)||!Number.isInteger(result.total)||result.total<0||(expected!==null&&expected!==result.total))throw new Error('Library changed during backup. Try again when other devices are idle.');
    expected=result.total;for(const row of result.items){const id=String(row.id);if(seen.has(id))throw new Error('Library changed during backup. Please try again.');seen.add(id);rows.push(row);}
    progress?.('Reading '+rows.length+' of '+result.total+' records');
    if(!result.items.length||rows.length>=result.total){if(rows.length!==expected)throw new Error('Could not read the complete library. Please try again.');break;}
    page++;
  }
  return rows;
}
function references(p) {
  return [...imagesOf(p),p.original_image_url,...(p.versions||[]).flatMap(v=>[...imagesOf(v),v.original_image_url])].filter(Boolean);
}
// Stream one record at a time instead of constructing a single giant JSON string.
export async function downloadBackup(progress,handle=null) {
 const prompts=await allRecords(progress), refs=new Map();
 for(const p of prompts)for(const v of references(p))refs.set(assetKey(v),v);
 if([...refs.values()].some(v=>!pathOf(v)))throw new Error('A legacy external image cannot be backed up.');
 async function* lines(){
  yield {format:'prompt-vault',version:3,exported_at:new Date().toISOString(),recordCount:prompts.length,assetCount:refs.size};
  for(const prompt of prompts)yield {prompt};
  let i=0;
  for(const [key,value] of refs){
   progress?.('Downloading image '+(++i)+' of '+refs.size);
   const image=await retryTransient(async()=>{
    const signed=await request('/api/media?path='+encodeURIComponent(pathOf(value))+'&signed=1');
    const response=await fetch(signed.url,{cache:'no-store'});
    if(!response.ok)throw Object.assign(new Error('Could not download image.'),{status:response.status});
    return response.blob();
   });
   yield {asset:key,data:await readData(image)};
  }
  yield {complete:true};
 }
 const iterator=lines(),encoder=new TextEncoder();
 let stream=new ReadableStream({async pull(controller){try{const next=await iterator.next();if(next.done)controller.close();else controller.enqueue(encoder.encode(JSON.stringify(next.value)+'\n'));}catch(e){controller.error(e);}},cancel(){return iterator.return();}});
 const zipped=typeof CompressionStream==='function';
 if(zipped)stream=stream.pipeThrough(new CompressionStream('gzip'));
 if(handle){const writable=await handle.createWritable();await stream.pipeTo(writable);}
 else{
  const blob=await new Response(stream).blob(),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='prompt-vault-'+new Date().toISOString().slice(0,10)+'.pvbackup'+(zipped?'.gz':'');a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 return prompts.length;
}
function decodeImage(encoded){
 if(typeof encoded!=='string'||encoded.length>4*1024*1024+64||!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(encoded))throw new Error('Missing or unsupported image in backup.');
 const comma=encoded.indexOf(','),mime=encoded.slice(5,encoded.indexOf(';'));
 return new Blob([Uint8Array.from(atob(encoded.slice(comma+1)),c=>c.charCodeAt(0))],{type:mime});
}
export async function readBackup(file){
 const magic=new Uint8Array(await file.slice(0,2).arrayBuffer()), zipped=magic[0]===31&&magic[1]===139;
 if(!zipped&&!file.name.endsWith('.pvbackup'))return JSON.parse(await file.text());
 let stream=file.stream();
 if(zipped){if(typeof DecompressionStream!=='function')throw new Error('This browser cannot decompress backups. Use a current browser.');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
 const reader=stream.pipeThrough(new TextDecoderStream()).getReader();
 let buffer='',header=null,complete=false;const prompts=[],assets=Object.create(null);
 function line(raw){if(!raw.trim())return;const row=JSON.parse(raw);if(complete)throw new Error('Unexpected data after backup end.');
  if(!header){if(row.format!=='prompt-vault'||row.version!==3)throw new Error('Unrecognized backup format.');header=row;}
  else if(row.prompt){if(prompts.length>=20000)throw new Error('Too many prompts.');prompts.push(row.prompt);}
  else if(typeof row.asset==='string'){if(Object.hasOwn(assets,row.asset))throw new Error('Duplicate backup image.');assets[row.asset]=decodeImage(row.data);}
  else if(row.complete===true)complete=true;else throw new Error('Invalid backup entry.');
 }
 try{while(true){const next=await reader.read();if(next.done)break;buffer+=next.value;let index;while((index=buffer.indexOf('\n'))>=0){line(buffer.slice(0,index));buffer=buffer.slice(index+1);}if(buffer.length>100*1024*1024)throw new Error('Backup entry is too large.');}if(buffer.trim())line(buffer);}finally{await reader.cancel().catch(()=>{});}
 if(!header||!complete||header.recordCount!==prompts.length||header.assetCount!==Object.keys(assets).length)throw new Error('Backup is incomplete. Nothing was restored.');
 return {version:3,prompts,assets};
}
export async function preflightBackup(data){
 if(!data||!Array.isArray(data.prompts)||data.prompts.length>20000)throw new Error('Invalid Prompt Vault backup.');
 const complete=[2,3].includes(data.version);
 if(complete&&(!data.assets||typeof data.assets!=='object'||Array.isArray(data.assets)))throw new Error('Missing backup images.');
 const ids=new Set(),checked=new Set();
 for(const record of data.prompts){
  const id=String(record?.import_key||record?.id||'');
  if(!record||typeof record!=='object'||!(/^[a-zA-Z0-9_-]{1,100}$/.test(id))||ids.has(id)||record.versions!=null&&(!Array.isArray(record.versions)||record.versions.length>100))throw new Error('Invalid or duplicate backup record. Nothing was restored.');
  ids.add(id);
  for(const value of references(record)){
   const key=pathOf(value);if(!key)throw new Error('Unsupported backup image reference. Nothing was restored.');
   if(!complete||checked.has(key))continue;checked.add(key);
   if(!Object.hasOwn(data.assets,key))throw new Error('Backup image is missing. Nothing was restored.');
   const raw=data.assets[key],blob=raw instanceof Blob?raw:decodeImage(raw);
   if(blob.size<12||blob.size>3*1024*1024)throw new Error('Invalid backup image size. Nothing was restored.');
   const bytes=new Uint8Array(await blob.slice(0,12).arrayBuffer()),ascii=(start,end)=>String.fromCharCode(...bytes.slice(start,end));
   const valid=bytes[0]===255&&bytes[1]===216&&bytes[2]===255||[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v)||['GIF87a','GIF89a'].includes(ascii(0,6))||ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
   if(!valid)throw new Error('Invalid backup image content. Nothing was restored.');
  }
 }
 return data;
}
export async function restoreBackup(file,progress) {
 const data=await preflightBackup(await readBackup(file));
  const current=await allRecords(progress);
  const existing=new Set(current.flatMap(p=>[String(p.id),p.import_key]).filter(Boolean));
  const mapping=new Map(), failed=[];
  let restored=0,skipped=0;
  async function restoreMedia(value){
    if(!value)return null;
    const key=assetKey(value);
    if(mapping.has(key))return mapping.get(key);
    if(![2,3].includes(data.version)){
      if(!pathOf(value))throw new Error('Legacy image link is not a vault image.');
      // Check that a legacy link still works; never silently restore broken images.
      const signed=await request('/api/media?path='+encodeURIComponent(pathOf(value))+'&signed=1');
      const check=await fetch(signed.url,{method:'GET',cache:'no-store'});
      if(!check.ok)throw new Error('Legacy image link is no longer accessible.');
      await check.body?.cancel();
      return 'vault:'+pathOf(value);
    }
    const encoded=Object.hasOwn(data.assets,key)?data.assets[key]:null;
    const blob=encoded instanceof Blob?encoded:decodeImage(encoded);
    const newValue=await upload(new File([blob],key.includes('.')?key:'backup-image.png',{type:blob.type}));
    mapping.set(key,newValue);
    return newValue;
  }
  async function mapRecord(p){
    const urls=[];for(const v of imagesOf(p))urls.push(await restoreMedia(v));
    return {...p,image_urls:urls,result_image_url:urls[0]||null,original_image_url:await restoreMedia(p.original_image_url)};
  }
  for(let i=0;i<data.prompts.length;i++){
    const p=data.prompts[i], id=String(p?.import_key||p?.id||'');
    progress?.('Restoring '+(i+1)+' of '+data.prompts.length);
    if(!id||existing.has(id)){skipped++;continue;}
    try{
      const record=await mapRecord(p), versions=[];
      for(const v of p.versions||[])versions.push(await mapRecord(v));
      const res=await send('/api/prompts','POST',{...record,versions,import_id:id});
      if(res.skipped)skipped++;else restored++;
      existing.add(id);
    }catch(e){failed.push((p?.title||id)+': '+e.message);if(e.status===401||e.name==='NetworkError'||e.name==='TimeoutError'){return {restored,skipped,failed,interrupted:true,...(e.status===401?{authExpired:true}:{})};}}
  }
  return {restored,skipped,failed};
}
