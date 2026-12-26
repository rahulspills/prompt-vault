// Installability only. Never cache HTML, prompts, sessions or private media.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

// Web Share Target: only text/links. Keep shared information out of network URLs and caches.
// VaultHome clears the fragment and asks the user to confirm before saving.
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method!=='POST'||url.origin!==self.location.origin||url.pathname!=='/share-resource')return;
 event.respondWith((async()=>{
  try{
   const data=await event.request.formData();
   const title=String(data.get('title')||'').slice(0,250);
   let text=String(data.get('text')||'').slice(0,10000),link=String(data.get('url')||'').slice(0,2048);
   if(!link){const match=text.match(/https?:\/\/[^\s]+/i);if(match){link=match[0].slice(0,2048);text=text.replace(match[0],'').trim();}}
   try{const u=new URL(link);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error();link=u.href;}catch{if(link)text=(text+'\n'+link).trim();link='';}
   const fragment=encodeURIComponent(JSON.stringify({title,text,url:link}));
   return Response.redirect(new URL('/#resource-share='+fragment,self.location.origin),303);
  }catch{return Response.redirect(new URL('/',self.location.origin),303);}
 })());
});
