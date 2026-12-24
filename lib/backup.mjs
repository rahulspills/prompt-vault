import { request,send,upload,imagesOf,pathOf } from './client.mjs';
const assetKey=value=>pathOf(value)||value;
function readData(blob) {
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read image.'));reader.readAsDataURL(blob);});
}
async function allRecords(progress) {
  const rows=[];let page=0;
  while(true){
    const result=await request('/api/prompts?backup=1&page='+page);
    rows.push(...result.items);
    progress?.('Reading '+rows.length+' of '+result.total+' prompts');
    if(!result.items.length||rows.length>=result.total)break;
    page++;
  }
  return rows;
}
function references(p) {
  return [...imagesOf(p),p.original_image_url,...(p.versions||[]).flatMap(v=>[...imagesOf(v),v.original_image_url])].filter(Boolean);
}
export async function downloadBackup(progress) {
  const prompts=await allRecords(progress);
  const refs=new Map();
  for(const p of prompts)for(const v of references(p))refs.set(assetKey(v),v);
  const assets=Object.create(null);let i=0;
  for(const [key,value] of refs){
    progress?.('Downloading image '+(++i)+' of '+refs.size);
    const path=pathOf(value);
    if(!path)throw new Error('A legacy external image cannot be backed up. No incomplete backup was downloaded.');
    const signed=await request('/api/media?path='+encodeURIComponent(path)+'&signed=1');
    const image=await fetch(signed.url,{cache:'no-store'});
    if(!image.ok)throw new Error('Could not download an image. No incomplete backup was downloaded.');
    assets[key]=await readData(await image.blob());
  }
  const blob=new Blob([JSON.stringify({format:'prompt-vault',version:2,exported_at:new Date().toISOString(),prompts,assets})],{type:'application/json'});
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url;a.download='prompt-vault-'+new Date().toISOString().slice(0,10)+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  return prompts.length;
}
export async function restoreBackup(file,progress) {
  const data=JSON.parse(await file.text());
  if(!Array.isArray(data.prompts)||data.prompts.length>20000)throw new Error('Invalid Prompt Vault backup.');
  if(data.version===2 && (!data.assets||typeof data.assets!=='object'))throw new Error('Missing backup images.');
  const current=await allRecords(progress);
  const existing=new Set(current.flatMap(p=>[String(p.id),p.import_key]).filter(Boolean));
  const mapping=new Map(), failed=[];
  let restored=0,skipped=0;
  async function restoreMedia(value){
    if(!value)return null;
    const key=assetKey(value);
    if(mapping.has(key))return mapping.get(key);
    if(data.version!==2){
      if(!pathOf(value))throw new Error('Legacy image link is not a vault image.');
      // Check that a legacy link still works; never silently restore broken images.
      const signed=await request('/api/media?path='+encodeURIComponent(pathOf(value))+'&signed=1');
      const check=await fetch(signed.url,{method:'GET',cache:'no-store'});
      if(!check.ok)throw new Error('Legacy image link is no longer accessible.');
      await check.body?.cancel();
      return 'vault:'+pathOf(value);
    }
    const encoded=Object.hasOwn(data.assets,key)?data.assets[key]:null;
    if(typeof encoded!=='string'||!/^data:image\/(jpeg|png|webp|gif);base64,/i.test(encoded))throw new Error('Missing or unsupported image in backup.');
    const comma=encoded.indexOf(',');
    const mime=encoded.slice(5,encoded.indexOf(';'));
    const binary=atob(encoded.slice(comma+1)), bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
    const blob=new Blob([bytes],{type:mime});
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
    }catch(e){failed.push((p?.title||id)+': '+e.message);}
  }
  return {restored,skipped,failed};
}
