import {Invalid,validatePrompt,text,ID} from './validation.mjs';

// Reserved collection namespace keeps resources out of normal prompt queries.
// Existing storage, revisions and complete backups continue to protect these rows.
export const RESOURCE_PREFIX='~pv-resource-71f4-v1~/';
export const isResourceCollection=value=>typeof value==='string'&&value.startsWith(RESOURCE_PREFIX);
export const resourceCategory=value=>isResourceCollection(value)?value.slice(RESOURCE_PREFIX.length):'';
export function resourceScope(query,resource=false){
 return resource?query.like('collection',RESOURCE_PREFIX+'%'):query.not('collection','like',RESOURCE_PREFIX+'%');
}
export function normalizedResourceUrl(value){
 const raw=text(value,2048).trim();if(!raw)return '';
 let url;try{url=new URL(raw);}catch{throw new Invalid('Enter a complete HTTP or HTTPS link.');}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Invalid('Use a normal HTTP or HTTPS link without credentials.');
 if(url.href.length>2048)throw new Invalid('Link is too long.');
 return url.href;
}
export function resourceInfo(row){
 try{const info=JSON.parse(row.prompt_text);return {notes:typeof info.notes==='string'?info.notes:'',linkedPrompt:info.linkedPrompt||null};}
 catch{return {notes:row.prompt_text||'',linkedPrompt:null};}
}
export function validateResource(body){
 if(!body||typeof body!=='object'||Array.isArray(body))throw new Invalid('Invalid resource.');
 const url=normalizedResourceUrl(body.url),notes=text(body.notes,50000);
 const title=text(body.title,250).trim()||(url?new URL(url).hostname:'');
 const category=text(body.category,120).trim().replace(/\//g,' · ');
 const images=body.image_urls||[];
 if(!url&&!notes.trim()&&!images.length)throw new Invalid('Add a link, note or image.');
 let linkedPrompt=null;
 if(body.linkedPrompt){
  const id=String(body.linkedPrompt.id||'');
  if(!ID.test(id))throw new Invalid('Invalid linked prompt.');
  linkedPrompt={id,title:text(body.linkedPrompt.title,250,true)};
 }
 return validatePrompt({title,type:'other',tool:null,collection:RESOURCE_PREFIX+(category||'Uncategorized'),tags:body.tags,image_urls:images,video_url:url,prompt_text:JSON.stringify({notes,url,linkedPrompt}),is_favorite:body.is_favorite});
}
export function validateStoredResource(row){
 const info=resourceInfo(row);
 return validateResource({title:row.title,url:row.video_url,notes:info.notes,linkedPrompt:info.linkedPrompt,category:resourceCategory(row.collection),tags:row.tags,image_urls:row.image_urls||[],is_favorite:row.is_favorite});
}
