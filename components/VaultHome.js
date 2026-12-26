'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {request,send,imagesOf,mediaSrc,patchFavorite,pathOf,sameGalleryOrder} from '../lib/client.mjs';
import {downloadBackup,restoreBackup} from '../lib/backup.mjs';
import PromptCard from './PromptCard';
import {coverOf,preservePreview} from '../lib/gallery.mjs';
import {rememberView,recallView} from '../lib/view-cache.mjs';
import PromptEditor from './PromptEditor';
import PromptDetail from './PromptDetail';
import Dialog from './Dialog';
import dynamic from 'next/dynamic';
import ReferenceLibrary from './ReferenceLibrary';
import {readPrivate,writePrivate,forgetPrivateKey} from '../lib/private-state.mjs';
import {MobileIcon} from './MobileNav';
const AILab=dynamic(()=>import('./AILab'));
const ResourceVault=dynamic(()=>import('./ResourceVault'),{loading:()=> <p role="status" className="notice">Loading resources…</p>});
const EMPTY_FILTERS={tool:'',tag:'',rating:'',since:''};
const TABS=[['all','All prompts'],['favorite','Favorites'],['recent','Recently used'],['image','Image'],['video','Video'],['chat','Chat'],['other','Other'],['trash','Trash']];
export default function VaultHome({initialUnlocked}){
 const [session,setSession]=useState(initialUnlocked?'unlocked':'locked'),[theme,setTheme]=useState('light'),[pass,setPass]=useState(''),[remember,setRemember]=useState(false);
 const [section,setSection]=useState('prompts'),[resourceSearch,setResourceSearch]=useState(''),[sharedResource,setSharedResource]=useState(null);
 const [tab,setTab]=useState('all'),[folder,setFolder]=useState(null),[folders,setFolders]=useState([]),[search,setSearch]=useState(''),[debounced,setDebounced]=useState(''),[sort,setSort]=useState('newest'),[page,setPage]=useState(0);
 const [items,setItems]=useState([]),[total,setTotal]=useState(0),[refresh,setRefresh]=useState(0),[loading,setLoading]=useState(initialUnlocked),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[toast,setToast]=useState(''),[selected,setSelected]=useState(null),[editor,setEditor]=useState(null),[backup,setBackup]=useState(false),[progress,setProgress]=useState(''),[install,setInstall]=useState(null),[view,setView]=useState('grid');
 const [themeReady,setThemeReady]=useState(false);
 const [filterDraft,setFilterDraft]=useState({tool:'',tag:'',rating:'',since:''}),[sortDraft,setSortDraft]=useState('newest');
 const [detailLoading,setDetailLoading]=useState(false),[detailError,setDetailError]=useState('');
 const galleryHandlers=useRef(null),previewCache=useRef(new Map()),viewCache=useRef(new Map());
 const [mobileColumns,setMobileColumns]=useState(2),[mobilePanel,setMobilePanel]=useState(null),[pullDistance,setPullDistance]=useState(0),[folderReload,setFolderReload]=useState(0);
 const [filters,setFilters]=useState({tool:'',tag:'',rating:'',since:''}),[selection,setSelection]=useState([]),[selecting,setSelecting]=useState(false),[quick,setQuick]=useState(null),[recent,setRecent]=useState([]),[recentReady,setRecentReady]=useState(false),[storage,setStorage]=useState(null),[storageError,setStorageError]=useState(''),[lockMinutes,setLockMinutes]=useState(15),[folderAction,setFolderAction]=useState(null),[destination,setDestination]=useState(''),[moreError,setMoreError]=useState(false),[moreBusy,setMoreBusy]=useState(false);
 const loadingMore=useRef(false),sentinel=useRef(null),press=useRef(null),lastUsed=useRef(Date.now()),recentQueue=useRef(Promise.resolve()),skipClick=useRef(false),lockRunning=useRef(false);
 const pull=useRef(null),refreshing=useRef(false);
 const [favoritePending,setFavoritePending]=useState(()=>new Set()),[reconcile,setReconcile]=useState(0);
 const searchRef=useRef(null),categoryRef=useRef(null),toastTimer=useRef(null),sessionEpoch=useRef(0),detailEpoch=useRef(0);
 const favoriteInFlight=useRef(new Set()),favoriteOverlay=useRef(new Map()),lastList=useRef(null);
 const queryKey=JSON.stringify([session,tab,folder,debounced,sort,filters,tab==='recent'?recent:[]]);
 const currentView=useRef(null),lastSync=useRef(0);
 const selectedIds=useMemo(()=>new Set(selection),[selection]);
 currentView.current={queryKey,tab,sort,loading};

 const notify=useCallback(text=>{setToast(text);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3800);},[]);
 const lockLocal=useCallback(()=>{sessionEpoch.current++;detailEpoch.current++;setSession('locked');setSection('prompts');setResourceSearch('');setSharedResource(null);setItems([]);setFolders([]);setTotal(0);setSelected(null);setDetailLoading(false);setDetailError('');previewCache.current.clear();viewCache.current.clear();setEditor(null);setBackup(false);setMobilePanel(null);setQuick(null);setFolderAction(null);setSelection([]);setSelecting(false);setRecent([]);setRecentReady(false);setStorage(null);setPage(0);setMoreError(false);setMoreBusy(false);loadingMore.current=false;lastList.current=null;forgetPrivateKey();setPullDistance(0);setPass('');setMessage('');setProgress('');favoriteInFlight.current.clear();favoriteOverlay.current.clear();setFavoritePending(new Set());},[]);
 const handleError=useCallback(e=>{if(e.status===401){lockLocal();setMessage('Session expired. Unlock again.');}else notify(e.message);},[lockLocal,notify]);
 useEffect(()=>{
  // Android Web Share Target hands off text locally. Never save until the user confirms.
  function receiveShare(){if(!location.hash.startsWith('#resource-share='))return;
   const raw=location.hash.slice('#resource-share='.length);history.replaceState(null,'',location.pathname+location.search);
   try{const value=JSON.parse(decodeURIComponent(raw));if(!value||typeof value!=='object')return;setSharedResource({title:String(value.title||'').slice(0,250),url:String(value.url||'').slice(0,2048),text:String(value.text||'').slice(0,10000)});setSection('resources');}catch{}
  }
  receiveShare();window.addEventListener('hashchange',receiveShare);
  // Remove old insecure browser passcode storage.
  try{localStorage.removeItem('passcode');sessionStorage.removeItem('passcode');const saved=localStorage.getItem('vault-theme');setTheme(saved==='dark'?'dark':'light');setView(localStorage.getItem('vault-view')==='list'?'list':'grid');setMobileColumns(localStorage.getItem('vault-mobile-columns')==='1'?1:2);const minutes=Number(localStorage.getItem('vault-auto-lock'));if([5,15,30,60].includes(minutes))setLockMinutes(minutes);}catch{}
  setThemeReady(true);
  const listener=e=>{e.preventDefault();setInstall(e);};window.addEventListener('beforeinstallprompt',listener);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  return()=>{window.removeEventListener('beforeinstallprompt',listener);window.removeEventListener('hashchange',receiveShare);clearTimeout(toastTimer.current);};
 },[]);
 useEffect(()=>{if(!themeReady)return;document.documentElement.dataset.theme=theme;document.querySelector('meta[name=theme-color]')?.setAttribute('content',theme==='dark'?'#191921':'#f6f4ef');try{localStorage.setItem('vault-theme',theme);}catch{}},[theme,themeReady]);
 useEffect(()=>{try{localStorage.setItem('vault-view',view);}catch{}},[view]);
 useEffect(()=>{try{localStorage.setItem('vault-mobile-columns',String(mobileColumns));}catch{}},[mobileColumns]);
 useEffect(()=>{document.documentElement.classList.toggle('vault-unlocked',session==='unlocked');return()=>document.documentElement.classList.remove('vault-unlocked');},[session]);
 useEffect(()=>{try{localStorage.setItem('vault-auto-lock',String(lockMinutes));}catch{}},[lockMinutes]);
 useEffect(()=>{if(session!=='unlocked')return;let live=true;readPrivate('recent').then(r=>{if(live)setRecent(Array.isArray(r)?r:[]);}).catch(()=>{}).finally(()=>{if(live)setRecentReady(true);});return()=>{live=false;};},[session]);
 useEffect(()=>{if(session!=='unlocked'||!recentReady)return;const saved=recent;recentQueue.current=recentQueue.current.catch(()=>{}).then(()=>writePrivate('recent',saved)).catch(()=>{});},[recent,recentReady,session]);
 useEffect(()=>{
  if(session!=='unlocked')return;
  lastUsed.current=Date.now();
  function activity(){lastUsed.current=Date.now();}
  async function check(){if(Date.now()-lastUsed.current<lockMinutes*60000||lockRunning.current)return;lockRunning.current=true;try{document.cookie='vault_device_locked=1; Path=/; SameSite=Strict; Max-Age=604800'+(location.protocol==='https:'?'; Secure':'');lockLocal();notify('Vault locked after inactivity');await send('/api/session','DELETE');}catch{}finally{lockRunning.current=false;}}
  const interval=setInterval(check,10000);window.addEventListener('pointerdown',activity);window.addEventListener('keydown',activity);window.addEventListener('scroll',activity,{passive:true});document.addEventListener('visibilitychange',check);
  return()=>{clearInterval(interval);window.removeEventListener('pointerdown',activity);window.removeEventListener('keydown',activity);window.removeEventListener('scroll',activity);document.removeEventListener('visibilitychange',check);};
 },[session,lockMinutes,lockLocal,notify]);
 useEffect(()=>{const timeout=setTimeout(()=>{setDebounced(search);setPage(0);},280);return()=>clearTimeout(timeout);},[search]);
 useLayoutEffect(()=>{
  if(session!=='unlocked')return;
  const controller=new AbortController();let live=true;
  const q=new URLSearchParams({page:String(page),sort,q:debounced,previews:'1'});
  if(tab==='trash')q.set('trash','1');else if(tab==='favorite')q.set('favorite','1');else if(tab==='recent'){if(!recent.length){setItems([]);setTotal(0);setLoading(false);setMoreBusy(false);setMoreError(false);loadingMore.current=false;lastList.current=null;return;}q.set('ids',recent.join(','));}else if(tab!=='all')q.set('type',tab);
  for(const [key,value] of Object.entries(filters))if(value)q.set(key,value);
  if(folder!==null&&tab!=='trash')q.set('collection',folder);
  const previous=lastList.current;
  const append=page>0&&previous?.key===queryKey&&previous?.page!==page&&previous?.refresh===refresh;
  const quiet=previous?.key===queryKey;
  lastList.current={key:queryKey,refresh,page};lastSync.current=Date.now();
  const cached=page===0&&!quiet&&!favoriteInFlight.current.size?recallView(viewCache.current,queryKey):null;
  if(!quiet||!page){
   if(!quiet){if(cached){setItems(cached.items);setTotal(cached.total);setLoading(false);}else setLoading(true);}
   setMessage('');
  }
  if(page>0){loadingMore.current=true;setMoreBusy(true);}else{setMoreError(false);setMoreBusy(false);}
  request('/api/prompts?'+q,{signal:controller.signal}).then(r=>{
   if(!live)return;
   // An older list response must not undo a favorite mutation still being saved.
   const next=r.items.map(p=>{
    const path=pathOf(coverOf(p)),cached=previewCache.current.get(path);
    if(path){
     const signed=r.previewUrls?.[path];
     const url=cached&&cached.until>Date.now()?cached.url:typeof signed==='string'&&signed.startsWith('https://')?signed:'';
     if(url&&(!cached||cached.until<=Date.now()))previewCache.current.set(path,{url,until:Date.now()+270000});
     p={...p,previewUrl:url};
    }
    const overlay=favoriteOverlay.current.get(p.id);
    if(!overlay)return p;
    if(overlay.pending||(overlay.updated_at&&Date.parse(overlay.updated_at)>Date.parse(p.updated_at||0)))return {...p,is_favorite:overlay.value,...(overlay.updated_at?{updated_at:overlay.updated_at}:{})};
    favoriteOverlay.current.delete(p.id);
    return p;
   }).filter(p=>tab!=='favorite'||p.is_favorite||favoriteInFlight.current.has(p.id));
   if(tab==='recent')next.sort((a,b)=>recent.indexOf(String(a.id))-recent.indexOf(String(b.id)));
   // Small, complete views can be revisited immediately, then revalidated.
   // Cache is session-memory only, bounded and invalidated on every mutation.
   if(page===0&&!favoriteInFlight.current.size)rememberView(viewCache.current,queryKey,next,r.total);
   setItems(prev=>append?Array.from(new Map([...prev,...next].map(p=>[p.id,p])).values()):quiet&&page>0?Array.from(new Map([...prev,...next].map(p=>[p.id,p])).values()):next);setTotal(r.total||0);setMoreError(false);
   while(previewCache.current.size>256)previewCache.current.delete(previewCache.current.keys().next().value);
   if(!r.items.length&&page>0)setPage(Math.max(0,Math.ceil((r.total||0)/24)-1));
  }).catch(e=>{if(live&&e.name!=='AbortError'){if(e.status===401)handleError(e);else if(quiet||cached){if(page>0)setMoreError(true);else setMessage(e.message);notify(e.message);}else {setMessage(e.message);setItems([]);setTotal(0);}}}).finally(()=>{if(live){setLoading(false);setMoreBusy(false);loadingMore.current=false;refreshing.current=false;setPullDistance(0);}});
  return()=>{live=false;controller.abort();};
 },[session,page,tab,folder,debounced,sort,filters,refresh,reconcile,handleError,queryKey,notify]);
 useEffect(()=>{if(!sentinel.current||loading||moreError||moreBusy||session!=='unlocked'||(page+1)*24>=total)return;const ob=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!loadingMore.current){loadingMore.current=true;setPage(n=>n+1);}},{rootMargin:'180px'});ob.observe(sentinel.current);return()=>ob.disconnect();},[page,total,loading,moreError,moreBusy,session,queryKey]);
 useEffect(()=>{
  if(session!=='unlocked'||section!=='prompts')return;
  function resync(event){if(document.visibilityState!=='visible'||page!==0||selected||editor||backup||mobilePanel||busy||loading||favoriteInFlight.current.size)return;if(event.type!=='online'&&Date.now()-lastSync.current<30000)return;viewCache.current.clear();setReconcile(n=>n+1);setFolderReload(x=>x+1);}
  document.addEventListener('visibilitychange',resync);window.addEventListener('online',resync);return()=>{document.removeEventListener('visibilitychange',resync);window.removeEventListener('online',resync);};
 },[session,section,page,selected,editor,backup,mobilePanel,busy,loading]);
 useEffect(()=>{setSelection([]);setSelecting(false);},[queryKey]);
 useEffect(()=>{
  const bar=categoryRef.current;if(!bar)return;
  if(tab==='all'){bar.scrollLeft=0;return;}
  const active=bar.querySelector('[aria-pressed="true"]');if(!active)return;
  const outer=bar.getBoundingClientRect(),inner=active.getBoundingClientRect();
  if(inner.left<outer.left)bar.scrollLeft+=inner.left-outer.left;
  else if(inner.right>outer.right)bar.scrollLeft+=inner.right-outer.right;
 },[tab,folder,session]);
 useEffect(()=>{if(session!=='unlocked')return;let live=true;request('/api/folders').then(f=>{if(live)setFolders(f);}).catch(e=>{if(live)handleError(e);});return()=>{live=false;};},[session,refresh,folderReload,handleError]);
 useEffect(()=>{
  if(session!=='unlocked')return;
  function key(e){if(section==='resources'||selected||editor||backup||mobilePanel||e.ctrlKey||e.metaKey||e.altKey||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;if(e.key==='/'){e.preventDefault();searchRef.current?.focus();}if(e.key.toLowerCase()==='n'){e.preventDefault();setEditor({});}}
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[session,selected,editor,backup,mobilePanel,section]);
 async function unlock(e){e.preventDefault();setBusy(true);setMessage('');try{await send('/api/session','POST',{passcode:pass,remember});document.cookie='vault_device_locked=; Path=/; SameSite=Strict; Max-Age=0'+(location.protocol==='https:'?'; Secure':'');setPass('');setLoading(true);setSession('unlocked');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 async function lock(){setBusy(true);document.cookie='vault_device_locked=1; Path=/; SameSite=Strict; Max-Age=604800'+(location.protocol==='https:'?'; Secure':'');lockLocal();notify('Vault locked');try{await send('/api/session','DELETE');}catch{}finally{setBusy(false);}}
 function open(p){detailEpoch.current++;setSelected(p);setDetailLoading(false);setDetailError('');if(!p.deleted_at)markRecent(p.id);}
 async function loadHistory(p){
  if(detailLoading||Array.isArray(p.versions))return;
  const epoch=detailEpoch.current;setDetailLoading(true);setDetailError('');
  try{
   const data=await request('/api/prompts/'+encodeURIComponent(p.id));
   if(epoch===detailEpoch.current)setSelected(prev=>prev?.id===p.id?preservePreview(prev,data):prev);
  }catch(e){if(epoch===detailEpoch.current){if(e.status===401)handleError(e);else setDetailError('Could not load history. Please retry.');}}
  finally{if(epoch===detailEpoch.current)setDetailLoading(false);}
 }
 async function editSelected(p){
  if(busy||detailLoading||favoriteInFlight.current.has(p.id))return;
  const epoch=detailEpoch.current;setBusy(true);
  try{const data=await request('/api/prompts/'+encodeURIComponent(p.id));if(epoch!==detailEpoch.current)return;if(data.deleted_at){setSelected(preservePreview(p,data));notify('This prompt is in Trash. Restore it before editing.');return;}const record=preservePreview(p,data);setSelected(record);setEditor({record});}
  catch(e){if(epoch===detailEpoch.current)handleError(e);}
  finally{setBusy(false);}
 }
 function closeDetail(){detailEpoch.current++;setSelected(null);setDetailLoading(false);setDetailError('');}
 function refreshList(){viewCache.current.clear();setPage(0);setRefresh(x=>x+1);}
 function savedPrompt(p){
  const previous=editor?.record,isEdit=previous?.id&&!editor?.template;
  setEditor(null);setSelected(old=>old?.id===p.id?preservePreview(old,p):p);
  viewCache.current.clear();
  if(isEdit&&sameGalleryOrder(previous,p,{sort,query:debounced,filters,tab,folder})){
   setItems(old=>old.map(row=>row.id===p.id?preservePreview(row,p):row));setFolderReload(x=>x+1);
  }else refreshList();
  notify(p.replayed?'Already saved. Reopened your saved prompt.':'Prompt saved');
 }
 function changeTab(key){setTab(key);setPage(0);if(key==='trash')setFolder(null);}
 function changeFolder(name){setFolder(name);setTab('all');setPage(0);}
 function vibrate(){try{if(window.matchMedia('(pointer: coarse)').matches)navigator.vibrate?.(12);}catch{}}
 function mobileGo(key){setSection('prompts');setMobilePanel(null);setFolder(null);changeTab(key);window.scrollTo(0,0);}
 function mobileFolder(name){setSection('prompts');setMobilePanel(null);changeFolder(name);window.scrollTo(0,0);}
 function openFilters(){setFilterDraft({...filters});setSortDraft(sort);setMobilePanel('filters');}
 function applyFilters(){if(JSON.stringify(filters)!==JSON.stringify(filterDraft)||sort!==sortDraft){setPage(0);setFilters(filterDraft);setSort(sortDraft);}setMobilePanel(null);}
 function openEditor(){setSection('prompts');setMobilePanel(null);setEditor({});vibrate();}
 function refreshQuiet(){if(refreshing.current)return;viewCache.current.clear();refreshing.current=true;setPage(0);setReconcile(x=>x+1);setFolderReload(x=>x+1);notify('Refreshing library…');}
 function pullStart(e){if(section==='resources'||window.innerWidth>850||window.scrollY>2||e.touches.length!==1||e.target.closest('button,input,select,textarea,dialog,nav,a')){pull.current=null;return;}const t=e.touches[0];pull.current={x:t.clientX,y:t.clientY,distance:0};}
 function pullMove(e){if(!pull.current||e.touches.length!==1)return;const t=e.touches[0],dy=t.clientY-pull.current.y,dx=Math.abs(t.clientX-pull.current.x);if(dy<0||dx>Math.abs(dy)){pull.current=null;setPullDistance(0);return;}pull.current.distance=Math.min(100,dy*.55);const step=pull.current.distance>=64?64:pull.current.distance>20?21:0;if(step!==pull.current.step){pull.current.step=step;setPullDistance(step);}}
 function pullEnd(){if(pull.current?.distance>=64){vibrate();refreshQuiet();}pull.current=null;setPullDistance(0);}

 function markRecent(id){if(id!=null&&tab!=='recent')setRecent(old=>old[0]===String(id)?old:[String(id),...old.filter(x=>x!==String(id))].slice(0,24));}
 function toggleSelect(id){setSelection(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 function cardOpen(p){if(skipClick.current){skipClick.current=false;return;}if(selecting)toggleSelect(p.id);else open(p);}
 function pressStart(e,p){if(selecting||p.deleted_at||e.pointerType==='mouse'||e.target.closest('.card-actions,.card-more'))return;clearTimeout(press.current?.timer);press.current={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{skipClick.current=true;setQuick(p);vibrate();setTimeout(()=>{skipClick.current=false;},700);},500)};}
 function pressMove(e){if(press.current&&Math.hypot(e.clientX-press.current.x,e.clientY-press.current.y)>12)pressEnd();}
 function pressEnd(){clearTimeout(press.current?.timer);press.current=null;}
 async function bulk(kind){const ids=[...selection];if(!ids.length||busy)return;if(kind==='trash'&&!window.confirm('Move '+ids.length+' prompts to Trash?'))return;setBusy(true);let done=0;const failed=[];for(const id of ids){try{const p=items.find(x=>x.id===id);const url='/api/prompts/'+encodeURIComponent(id);if(kind==='trash')await send(url,'DELETE');else await send(url,'PUT',{action:kind==='move'?'move':'favorite',collection:destination,is_favorite:true,updated_at:p?.updated_at});done++;}catch(e){failed.push(id);if(e.status===401){handleError(e);break;}}}setBusy(false);setSelection(failed);setSelecting(failed.length>0);setMobilePanel(null);setDestination('');refreshList();notify(done+' updated'+(failed.length?' · '+failed.length+' failed':''));}
 async function loadStorage(){setStorage(null);setStorageError('');try{setStorage(await request('/api/storage'));}catch(e){setStorageError(e.message);if(e.status===401)handleError(e);}}
 async function renameFolder(){if(!folderAction||busy)return;setBusy(true);try{const r=await send('/api/folders','PATCH',{from:folderAction,to:destination});notify(r.moved+' prompts moved');if(folder===folderAction)changeFolder(destination||'');setFolderAction(null);setDestination('');refreshList();setFolderReload(x=>x+1);}catch(e){handleError(e);}finally{setBusy(false);}}
 async function copy(text,id){try{await navigator.clipboard.writeText(text);markRecent(id);vibrate();notify('Copied to clipboard');return true;}catch{notify('Clipboard unavailable. Select and copy the text manually.');return false;}}
 async function toggleFavorite(p){
  const id=p.id;
  if(busy||favoriteInFlight.current.has(id))return;
  const epoch=sessionEpoch.current,startingView=queryKey,desired=!p.is_favorite;
  favoriteInFlight.current.add(id);viewCache.current.clear();vibrate();
  setFavoritePending(prev=>new Set(prev).add(id));
  favoriteOverlay.current.set(id,{value:desired,pending:true});
  // Update only this card and the open detail immediately, without replacing the grid.
  const patch=(row,value,updatedAt)=>patchFavorite(row,id,value,updatedAt);
  setItems(prev=>prev.map(row=>patch(row,desired)));
  setSelected(prev=>patch(prev,desired));
  try{
   const updated=await send('/api/prompts/'+encodeURIComponent(id),'PUT',{action:'favorite',is_favorite:desired,updated_at:p.updated_at});
   if(epoch!==sessionEpoch.current)return;
   favoriteOverlay.current.set(id,{value:updated.is_favorite,updated_at:updated.updated_at,pending:false});
   const view=currentView.current;
   setItems(prev=>prev.map(row=>patch(row,updated.is_favorite,updated.updated_at)).filter(row=>view.tab!=='favorite'||row.id!==id||row.is_favorite));
   setSelected(prev=>prev?.id===id?preservePreview(prev,updated):prev);
   notify(updated.is_favorite?'Added to favorites':'Removed from favorites');
   // Filtered/sorted pages may need a replacement row; reconcile silently.
   if(view.tab==='favorite'||view.sort==='favorites'||view.queryKey!==startingView||view.loading)setReconcile(x=>x+1);
  }catch(e){
   if(epoch!==sessionEpoch.current)return;
   favoriteOverlay.current.delete(id);
   setItems(prev=>prev.map(row=>patch(row,!!p.is_favorite)));
   setSelected(prev=>patch(prev,!!p.is_favorite));
   handleError(e);
   if(e.status!==401&&(e.status===409||currentView.current.queryKey!==startingView||currentView.current.tab==='favorite'||currentView.current.sort==='favorites'))setReconcile(x=>x+1);
  }finally{
   if(epoch===sessionEpoch.current){favoriteInFlight.current.delete(id);viewCache.current.clear();setFavoritePending(prev=>{const next=new Set(prev);next.delete(id);return next;});}
  }
 }
 async function action(p,kind,index){
  if(busy||favoriteInFlight.current.has(p.id))return;setBusy(true);const epoch=sessionEpoch.current;
  try{
   const url='/api/prompts/'+encodeURIComponent(p.id);
   const updated=kind==='trash'||kind==='purge'?await send(url+(kind==='purge'?'?permanent=1':''),'DELETE'):await send(url,'PUT',{action:kind,index,is_favorite:!p.is_favorite,updated_at:p.updated_at});
   if(epoch!==sessionEpoch.current)return;
   if(['trash','restore','purge'].includes(kind)){closeDetail();notify(kind==='trash'?'Moved to Trash':kind==='purge'?'Prompt permanently deleted':'Prompt restored');}else{setSelected(prev=>prev?.id===p.id?preservePreview(prev,updated):prev);notify(kind==='version'?'Revision restored':updated.is_favorite?'Added to favorites':'Removed from favorites');}
   refreshList();
  }catch(e){handleError(e);}finally{setBusy(false);}
 }
 async function runBackup(){setBusy(true);setProgress('Preparing backup…');try{let handle=null;if(window.showSaveFilePicker&&typeof CompressionStream==='function'){try{handle=await window.showSaveFilePicker({suggestedName:'prompt-vault-'+new Date().toISOString().slice(0,10)+'.pvbackup.gz'});}catch(e){if(e.name==='AbortError'){setProgress('Backup canceled');return;}}}const count=await downloadBackup(setProgress,handle);notify('Backup downloaded: '+count+' records');setProgress('');}catch(e){setProgress(e.message);if(e.status===401)handleError(e);}finally{setBusy(false);}}
 async function importFile(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;if(!window.confirm('Restore missing prompts and resources from this backup? Existing records will not be overwritten.'))return;setBusy(true);setProgress('Reading backup…');try{const r=await restoreBackup(file,setProgress);setProgress(r.restored+' restored · '+r.skipped+' skipped · '+r.failed.length+' failed'+(r.interrupted?'\nRestore paused. Reopen the backup to resume; existing records are skipped.':'')+(r.failed.length?'\n'+r.failed.join('\n'):''));refreshList();if(r.authExpired)handleError(Object.assign(Error('Session expired. Unlock and resume the backup.'),{status:401}));}catch(e){setProgress(e.message);if(e.status===401)handleError(e);}finally{setBusy(false);}}
 async function randomPrompt(){if(!total){notify('No prompts in this view');return;}try{const offset=Math.floor(Math.random()*total);const q=new URLSearchParams({page:String(Math.floor(offset/24)),sort,q:debounced});if(tab==='trash')q.set('trash','1');else if(tab==='favorite')q.set('favorite','1');else if(tab!=='all')q.set('type',tab);if(folder!==null&&tab!=='trash')q.set('collection',folder);const r=await request('/api/prompts?'+q);if(r.items.length)await open(r.items[offset%24]||r.items[0]);}catch(e){handleError(e);}}
 async function cleanStorage(){setBusy(true);setProgress('Checking for unused uploads…');try{const r=await request('/api/maintenance');if(!r.names.length){setProgress('No unused uploads older than 24 hours found.');return;}if(!window.confirm('Delete '+r.names.length+' unreferenced image files? Existing prompts, resources, Trash and revision images are excluded.')){setProgress('Cleanup canceled.');return;}const result=await send('/api/maintenance','DELETE',{names:r.names});setProgress('Removed '+result.removed+' unused images.');}catch(e){setProgress(e.message);}finally{setBusy(false);}}
 async function installApp(){if(!install){notify('Use your browser menu → Install app / Add to Home Screen.');return;}try{await install.prompt();await install.userChoice;setInstall(null);}catch{notify('Install is unavailable on this browser.');}}
 galleryHandlers.current={pressStart,pressMove,pressEnd,quick:setQuick,open:cardOpen,copy,favorite:toggleFavorite,select:toggleSelect,restore:p=>action(p,'restore')};
 const activeFilterCount=Object.values(filters).filter(Boolean).length;
 const clearFilters=()=>{setSearch('');setDebounced('');setFilters({...EMPTY_FILTERS});setPage(0);};
 const sectionNavigation=className=><nav className={'vault-sections '+className} aria-label="Vault sections"><button className={'vault-section '+(section==='prompts'?'active':'')} aria-pressed={section==='prompts'} onClick={()=>{setSection('prompts');window.scrollTo(0,0);}}><MobileIcon name="grid" size={17}/> Prompts</button><button className={'vault-section '+(section==='resources'?'active':'')} aria-pressed={section==='resources'} onClick={()=>{setSection('resources');window.scrollTo(0,0);}}><MobileIcon name="file" size={17}/> Resources</button></nav>;
 const themeButton=<button className="btn icon-btn" aria-label={'Switch to '+(theme==='light'?'dark':'light')+' theme'} onClick={()=>setTheme(t=>t==='light'?'dark':'light')}><MobileIcon name={theme==='light'?'moon':'sun'} size={19}/></button>;
 if(session==='locked')return <main className="lock-screen"><div className="lock-tools">{themeButton}</div><section className="lock-card"><div className="brand-mark large"><img src="/logo.png" alt="Prompt Vault"/></div><h1>Prompt Vault</h1><p>Your private prompt library.<br/>Enter passcode to jump in.</p><form onSubmit={unlock}><label>Secret passcode<input type="password" autoComplete="current-password" autoFocus required value={pass} onChange={e=>setPass(e.target.value)} placeholder="Enter your passcode"/></label><label className="check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Keep unlocked for up to 7 days</label><button className="btn primary block" disabled={busy}>{busy?'Unlocking…':'Unlock vault →'}</button>{message&&<p role="alert" className="notice error">{message}</p>}</form><p className="small">Your passcode stays off browser storage.</p></section>{toast&&<div className="toast" role="status">{toast}</div>}</main>;
 return <main className="shell" onTouchStart={pullStart} onTouchMove={pullMove} onTouchEnd={pullEnd} onTouchCancel={()=>{pull.current=null;setPullDistance(0);}}>
  {pullDistance>20&&<div className="pull-indicator" role="status">{pullDistance>=64?'Release to refresh':'Pull to refresh'}</div>}
  <header className={'topbar classic-header '+(section==='resources'?'resource-header':'prompt-header')}>
   <div className="brand"><div className="brand-mark"><img src="/logo.png" alt=""/></div><div><strong>Prompt Vault</strong><small>{section==='resources'?'Resource Vault':loading?'Loading…':total+' '+(total===1?'prompt':'prompts')}</small></div></div>
   <label className="search classic-search"><MobileIcon name="search" size={19}/><input aria-label={section==='resources'?'Search resources':'Search prompts, tags and tools'} ref={searchRef} value={section==='resources'?resourceSearch:search} onChange={e=>section==='resources'?setResourceSearch(e.target.value):setSearch(e.target.value)} placeholder={section==='resources'?'Search links, notes, tags…':'Search prompts, tags, tools…'}/>{(section==='resources'?resourceSearch:search)?<button type="button" className="tiny classic-search-clear" aria-label="Clear search" onClick={()=>{section==='resources'?setResourceSearch(''):setSearch('');searchRef.current?.focus();}}>×</button>:<span className="classic-kbd">/</span>}</label>
   <div className="top-actions">
    {section==='prompts'&&<button className="btn icon-btn classic-random" onClick={randomPrompt} aria-label="Surprise me" title="Open random prompt">🎲</button>}
    <button className="btn classic-backup" onClick={()=>{setBackup(true);setProgress('');}}>Backup</button>
    <button className="btn icon-btn" onClick={()=>setMobilePanel('settings')} aria-label="Settings"><MobileIcon name="gear" size={20}/></button>
    <button className="btn icon-btn" aria-label="Lock vault" disabled={busy} onClick={lock}><MobileIcon name="lock" size={19}/></button>
    {section==='prompts'&&<button className="btn primary desktop-add" onClick={openEditor}>+ Add Prompt</button>}
   </div>
   {sectionNavigation('mobile-vault-sections')}
   {section==='prompts'&&<button className="btn icon-btn mobile-search-filter" onClick={openFilters} aria-label="Filters and layout" title="Filters and layout"><MobileIcon name="settings" size={21}/>{activeFilterCount>0&&<b className="filter-count">{activeFilterCount}</b>}</button>}
  </header>
  <div className="workspace classic-workspace">
   {sectionNavigation('desktop-vault-sections')}
   {section==='resources'?<ResourceVault backupRefresh={refresh} search={resourceSearch} shared={sharedResource} onConsumeShare={()=>setSharedResource(null)} notify={notify} onError={handleError} onOpenPrompt={open}/>:<section className="library">
    <h1 className="visually-hidden">{folder!==null?folder||'Unfiled':TABS.find(t=>t[0]===tab)?.[1]}</h1>
    <div className="classic-controls">
     <nav ref={categoryRef} className="classic-pills" aria-label="Filter prompts">{TABS.map(([key,label])=><button key={key} className={'classic-pill '+(tab===key&&folder===null?'active':'')} aria-pressed={tab===key&&folder===null} onClick={()=>mobileGo(key)}>{key==='all'?'All':key==='favorite'?'★ Favorites':key==='recent'?'Recent':label}</button>)}</nav>
     <select className="classic-mobile-filter" aria-label="Filter prompts" value={folder!==null?'collection':tab} onChange={e=>{if(e.target.value!=='collection')mobileGo(e.target.value);}}>{folder!==null&&<option value="collection">{folder||'Unfiled'}</option>}{TABS.map(([key,label])=><option key={key} value={key}>{key==='all'?'All':key==='favorite'?'★ Favorites':key==='recent'?'Recent':label}{tab===key&&folder===null?' ('+total+')':''}</option>)}</select>
     <select className="classic-sort" aria-label="Sort prompts" value={sort} onChange={e=>{setSort(e.target.value);setPage(0);}}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="favorites">Favorites first</option><option value="az">A → Z</option><option value="rating">Highest rated</option></select>
     <div className="view-toggle desktop-view" aria-label="Layout"><button className={'btn icon-btn '+(view==='grid'?'primary':'')} aria-label="Grid view" aria-pressed={view==='grid'} onClick={()=>setView('grid')}><MobileIcon name="grid" size={18}/></button><button className={'btn icon-btn '+(view==='list'?'primary':'')} aria-label="List view" aria-pressed={view==='list'} onClick={()=>setView('list')}><MobileIcon name="single" size={18}/></button></div>
     <button className="btn icon-btn classic-filter" onClick={openFilters} aria-label="Filters and layout"><MobileIcon name="settings" size={19}/>{activeFilterCount>0&&<b className="filter-count">{activeFilterCount}</b>}</button>
    </div>
    {folder!==null&&<div className="classic-folder-context"><button className="collection-back" onClick={()=>mobileGo('all')}><MobileIcon name="chevron-left" size={16}/> All prompts</button><span>{folder||'Unfiled'}</span></div>}
    {activeFilterCount>0&&<div className="active-filter-bar"><span>{activeFilterCount} active {activeFilterCount===1?'filter':'filters'}</span><button onClick={clearFilters}>Clear all</button></div>}
    {selecting&&<div className="selection-bar"><strong>{selection.length} selected</strong><button className="btn" onClick={()=>setSelection(items.map(p=>p.id))}>All loaded</button><button className="btn" onClick={()=>bulk('favorite')} disabled={!selection.length||busy}>★</button><button className="btn" disabled={!selection.length||busy} onClick={()=>{setDestination('');setMobilePanel('move');}}>Move</button><button className="btn danger" disabled={!selection.length||busy} onClick={()=>bulk('trash')}>Trash</button><button className="btn" onClick={()=>{setSelecting(false);setSelection([]);}}>Done</button></div>}
    {message&&<div className="notice error" role="alert">{message} <button className="btn" onClick={refreshList}>Retry</button></div>}
    {loading?<div className={'prompt-grid mobile-cols-'+mobileColumns} aria-busy="true">{Array.from({length:4},(_,i)=><div className="card skeleton" key={i}><div className="skeleton-media"/><div className="skeleton-lines"><i/><i/><i/></div></div>)}</div>:!items.length?<div className="empty"><div className="empty-icon"><MobileIcon name={search||activeFilterCount?'search':tab==='favorite'?'favorite':tab==='trash'?'trash':tab==='recent'?'clock':'file'} size={26}/></div><h2>{search||activeFilterCount?'No matching prompts':tab==='trash'?'Trash is empty':tab==='favorite'?'No favorites yet':tab==='recent'?'Nothing used recently':'Your library is empty'}</h2><p>{search||activeFilterCount?'Try a different search or clear your filters.':tab==='trash'?'Deleted prompts will appear here.':tab==='favorite'?'Star the prompts you want to find quickly.':tab==='recent'?'Prompts you open or copy will appear here.':'Save a prompt to start your collection.'}</p>{search||activeFilterCount?<button className="btn primary" onClick={clearFilters}>Clear search &amp; filters</button>:tab==='favorite'||tab==='recent'?<button className="btn primary" onClick={()=>mobileGo('all')}>Browse prompts</button>:tab!=='trash'&&<button className="btn primary" onClick={openEditor}><MobileIcon name="add" size={18}/> New prompt</button>}</div>:<div className={'prompt-grid mobile-cols-'+mobileColumns+' '+(view==='list'?'list-view':'')}>{items.map((p,i)=><PromptCard key={p.id} p={p} selected={selectedIds.has(p.id)} selecting={selecting} blocked={busy} pending={favoritePending.has(p.id)} priority={i<4&&!!coverOf(p)} handlers={galleryHandlers}/>)}</div>}
    {!loading&&((page+1)*24<total||moreBusy||moreError)&&<div ref={sentinel} className="pagination"><button className="btn block" disabled={moreBusy} onClick={()=>{if(!loadingMore.current){loadingMore.current=true;if(moreError){setMoreError(false);setReconcile(n=>n+1);}else setPage(n=>n+1);}}}>{moreBusy?'Loading more…':moreError?'Retry loading more':'Load more prompts'}</button></div>}
    {items.length>0&&items.length<total&&<p className="small loaded-count">{items.length} of {total} prompts</p>}
   </section>}
  </div>
  {section==='prompts'&&<button className="classic-fab" aria-label="Add prompt" title="Add prompt" onClick={openEditor}><MobileIcon name="add" size={30}/></button>}
  {mobilePanel==='folders'&&<Dialog title="Collections" onClose={()=>setMobilePanel(null)} kind="panel"><div className="mobile-panel"><button className="btn primary" onClick={openEditor}>+ New prompt / collection</button><button className="panel-row" onClick={()=>mobileFolder(null)}><MobileIcon name="folder"/> All collections <span>→</span></button><button className="panel-row" onClick={()=>mobileFolder('')}><MobileIcon name="folder"/> Unfiled <span>→</span></button>{folders.filter(f=>f.name).map(f=><div className="folder-row" key={f.name}><button className="panel-row" onClick={()=>mobileFolder(f.name)}><MobileIcon name="folder"/><span>{f.name.split('/').join(' / ')}</span><small>{f.total}</small></button><button className="btn" aria-label={'Manage '+f.name} onClick={()=>{setFolderAction(f.name);setDestination(f.name);}}>⋯</button></div>)}{!folders.some(f=>f.name)&&<p className="small">Assign a collection name when you save a prompt to create it.</p>}</div></Dialog>}
  {mobilePanel==='settings'&&<Dialog title="Settings" onClose={()=>setMobilePanel(null)} kind="panel"><div className="mobile-panel settings-panel">
   <section className="settings-group"><h3>Appearance</h3><button className="panel-row" onClick={()=>setTheme(t=>t==='light'?'dark':'light')}><MobileIcon name={theme==='light'?'moon':'sun'} size={21}/><span>{theme==='light'?'Dark theme':'Light theme'}</span><MobileIcon name="chevron-right" size={17}/></button></section>
   <section className="settings-group"><h3>Experiments</h3><button className="panel-row" onClick={()=>setMobilePanel('ai-lab')}><MobileIcon name="sparkles" size={21}/><span>AI Lab · NVIDIA</span><MobileIcon name="chevron-right" size={17}/></button></section>
   <section className="settings-group"><h3>Library</h3><button className="panel-row" onClick={()=>setMobilePanel('folders')}><MobileIcon name="folder"/><span>Collections &amp; folders</span><MobileIcon name="chevron-right" size={17}/></button><button className="panel-row" onClick={()=>mobileGo('recent')}><MobileIcon name="clock"/><span>Recently used</span><MobileIcon name="chevron-right" size={17}/></button><button className="panel-row" onClick={()=>setMobilePanel('reference')}><MobileIcon name="image"/><span>Reference library</span><MobileIcon name="chevron-right" size={17}/></button><button className="panel-row" onClick={()=>mobileGo('trash')}><MobileIcon name="trash"/><span>Trash &amp; recovery</span><MobileIcon name="chevron-right" size={17}/></button><button className="panel-row" onClick={()=>{setMobilePanel(null);refreshQuiet();}}><MobileIcon name="refresh"/><span>Refresh library</span></button></section>
   <section className="settings-group"><h3>Data &amp; privacy</h3><button className="panel-row" onClick={()=>{setMobilePanel(null);setBackup(true);setProgress('');}}><MobileIcon name="download"/><span>Backup &amp; restore</span><MobileIcon name="chevron-right" size={17}/></button><button className="panel-row" onClick={()=>{setMobilePanel('storage');loadStorage();}}><MobileIcon name="storage"/><span>Storage usage</span><MobileIcon name="chevron-right" size={17}/></button><label className="settings-lock-label">Auto-lock after inactivity<select value={lockMinutes} onChange={e=>setLockMinutes(Number(e.target.value))}>{[5,15,30,60].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label></section>
   <section className="settings-group"><h3>Device</h3><button className="panel-row" onClick={()=>{setSection('prompts');setMobilePanel(null);randomPrompt();}}><span>🎲</span><span>Surprise me</span></button><button className="panel-row" onClick={()=>{setMobilePanel(null);installApp();}}><MobileIcon name="download"/><span>Install web app</span><MobileIcon name="chevron-right" size={17}/></button><button className="panel-row lock-row" disabled={busy} onClick={lock}><MobileIcon name="lock"/><span>Lock vault</span></button></section>
  </div></Dialog>}
  {mobilePanel==='filters'&&<Dialog title="Filters & layout" kind="panel" onClose={()=>setMobilePanel(null)}><div className="mobile-panel"><label>Sort<select value={sortDraft} onChange={e=>setSortDraft(e.target.value)}>{[['newest','Newest first'],['oldest','Oldest first'],['az','A–Z'],['favorites','Favorites first'],['rating','Highest rated']].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>{[['tool','AI tool'],['tag','Tag']].map(([k,l])=><label key={k}>{l}<input value={filterDraft[k]} onChange={e=>setFilterDraft(old=>({...old,[k]:e.target.value}))} placeholder={'Exact '+l.toLowerCase()}/></label>)}<label>Minimum rating<select value={filterDraft.rating} onChange={e=>setFilterDraft(old=>({...old,rating:e.target.value}))}><option value="">Any rating</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} stars or higher</option>)}</select></label><label>Created since<input type="date" value={filterDraft.since} onChange={e=>setFilterDraft(old=>({...old,since:e.target.value}))}/></label><div className="layout-options"><button className={'btn '+(mobileColumns===1?'primary':'')} aria-pressed={mobileColumns===1} onClick={()=>setMobileColumns(1)}><MobileIcon name="single" size={18}/> One column</button><button className={'btn '+(mobileColumns===2?'primary':'')} aria-pressed={mobileColumns===2} onClick={()=>setMobileColumns(2)}><MobileIcon name="grid" size={18}/> Two columns</button></div>{tab!=='trash'&&<button className="btn" onClick={()=>{setMobilePanel(null);setSelecting(true);}}>Select multiple prompts</button>}<button className="btn" onClick={()=>setFilterDraft({tool:'',tag:'',rating:'',since:''})}>Clear filters</button><button className="btn primary" onClick={applyFilters}>Apply filters</button></div></Dialog>}
  {mobilePanel==='ai-lab'&&<AILab onClose={()=>setMobilePanel(null)} onError={handleError}/>}
  {mobilePanel==='reference'&&<ReferenceLibrary onClose={()=>setMobilePanel(null)}/>}
  {mobilePanel==='storage'&&<Dialog title="Storage usage" kind="panel" onClose={()=>setMobilePanel(null)}><div className="mobile-panel">{storage?<><div className="storage-total"><strong>{((storage.originals.bytes+storage.thumbnails.bytes)/1048576).toFixed(1)} MB</strong><span>Vault image storage{storage.originals.partial||storage.thumbnails.partial?' (partial scan)':''}</span></div><div className="storage-grid">{[['Originals',storage.originals.files],['Thumbnails',storage.thumbnails.files],['Active records',storage.active],['Trash',storage.trash]].map(([label,n])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div><p className="small">Image buckets only; account database size, bandwidth and plan quota are not included. Check your free Supabase dashboard for official limits.</p></>:storageError?<p className="notice error">{storageError}</p>:<p role="status">Calculating storage…</p>}<button className="btn" onClick={loadStorage}>Recheck usage</button><button className="btn primary" onClick={()=>{setMobilePanel(null);setBackup(true);}}>Backup & clean unused images</button></div></Dialog>}
  {mobilePanel==='move'&&<Dialog title="Move selected prompts" kind="panel" onClose={()=>setMobilePanel(null)}><div className="mobile-panel"><label>Destination folder<input list="move-folders" value={destination} onChange={e=>setDestination(e.target.value)} maxLength={180} placeholder="Leave blank to unfile"/></label><datalist id="move-folders">{folders.map(f=><option key={f.name} value={f.name}/>)}</datalist><button className="btn primary" disabled={busy} onClick={()=>bulk('move')}>Move {selection.length} prompts</button></div></Dialog>}
  {folderAction&&<Dialog title="Manage folder" kind="panel" busy={busy} onClose={()=>setFolderAction(null)}><div className="mobile-panel"><p>Rename or merge <strong>{folderAction}</strong>. Only prompts in this exact folder are moved; Trash and nested folders are unchanged. Leave blank to unfile.</p><label>New folder name<input value={destination} onChange={e=>setDestination(e.target.value)} maxLength={180}/></label><button className="btn primary" disabled={busy} onClick={renameFolder}>Move / rename folder</button></div></Dialog>}
  {quick&&<Dialog title={quick.title} kind="panel" onClose={()=>setQuick(null)}><div className="mobile-panel"><button className="panel-row" onClick={()=>{const p=quick;setQuick(null);copy(p.prompt_text,p.id);}}>Copy prompt</button><button className="panel-row" onClick={async()=>{const p=quick;setQuick(null);try{setEditor({record:await request('/api/prompts/'+encodeURIComponent(p.id))});}catch(e){handleError(e);}}}>Edit prompt</button><button className="panel-row" onClick={async()=>{const p=quick;setQuick(null);try{setEditor({record:await request('/api/prompts/'+encodeURIComponent(p.id)),template:true});}catch(e){handleError(e);}}}>Duplicate prompt</button><button className="panel-row" onClick={()=>{setSelection([quick.id]);setSelecting(true);setQuick(null);}}>Select prompt</button><button className="panel-row" onClick={()=>{const p=quick;setQuick(null);toggleFavorite(p);}}>{quick.is_favorite?'Remove favorite':'Add favorite'}</button><button className="btn danger" onClick={()=>{const p=quick;setQuick(null);if(window.confirm('Move this prompt to Trash?'))action(p,'trash');}}>Move to Trash</button></div></Dialog>}
  {selected&&!editor&&<PromptDetail key={selected.id} p={selected} onClose={closeDetail} loading={detailLoading} detailError={detailError} onRetry={()=>loadHistory(selected)} onLoadHistory={()=>loadHistory(selected)} onError={handleError} busy={busy||favoritePending.has(selected.id)||detailLoading} onEdit={()=>editSelected(selected)} onTemplate={()=>setEditor({record:selected,template:true})} onFavorite={()=>toggleFavorite(selected)} onTrash={()=>action(selected,'trash')} onRestore={()=>action(selected,'restore')} onPurge={()=>action(selected,'purge')} onVersion={i=>action(selected,'version',i)} onCopy={text=>copy(text,selected.id)}/>}
  {editor&&<PromptEditor record={editor.record} template={editor.template} folders={folders} initialFolder={folder} onClose={()=>setEditor(null)} onError={handleError} onSave={savedPrompt}/>}
  {backup&&<Dialog title="Backup & restore" onClose={()=>setBackup(false)} busy={busy} kind="panel"><div className="backup-panel"><p>Download a compressed, complete backup of prompts, resources, history, Trash and images. Keep it somewhere private.</p><button className="btn primary" disabled={busy} onClick={runBackup}>Download complete backup</button><hr/><p>Restore missing records without overwriting existing ones. Older backups only restore image links that still work.</p><label className="drop">Choose backup file<input type="file" accept=".json,.pvbackup,.gz,application/json,application/gzip" disabled={busy} onChange={importFile}/></label><p className="small">Restoring images uses your existing storage quota. Images above 3 MB cannot be re-uploaded in this version.</p><hr/><p>Review unused uploads older than 24 hours. Images referenced by current prompts, Trash and history are protected.</p><button className="btn" disabled={busy} onClick={cleanStorage}>Check unused storage</button><button className="btn" disabled={busy} onClick={installApp}>Install web app (optional)</button>{progress&&<pre className="notice" role="status">{progress}</pre>}</div></Dialog>}
  {toast&&<div className="toast" role="status">{toast}</div>}
 </main>;
}


