'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {request,send,imagesOf,mediaSrc,patchFavorite} from '../lib/client.mjs';
import {downloadBackup,restoreBackup} from '../lib/backup.mjs';
import PromptEditor from './PromptEditor';
import PromptDetail from './PromptDetail';
import Dialog from './Dialog';
import MobileNav,{MobileIcon} from './MobileNav';
const TABS=[['all','All prompts'],['favorite','★ Favorites'],['image','Image'],['video','Video'],['chat','Chat'],['other','Other'],['trash','Trash']];
export default function VaultHome({initialUnlocked}){
 const [session,setSession]=useState(initialUnlocked?'unlocked':'locked'),[theme,setTheme]=useState('light'),[pass,setPass]=useState(''),[remember,setRemember]=useState(false);
 const [tab,setTab]=useState('all'),[folder,setFolder]=useState(null),[folders,setFolders]=useState([]),[search,setSearch]=useState(''),[debounced,setDebounced]=useState(''),[sort,setSort]=useState('newest'),[page,setPage]=useState(0);
 const [items,setItems]=useState([]),[total,setTotal]=useState(0),[refresh,setRefresh]=useState(0),[loading,setLoading]=useState(initialUnlocked),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[toast,setToast]=useState(''),[selected,setSelected]=useState(null),[editor,setEditor]=useState(null),[backup,setBackup]=useState(false),[progress,setProgress]=useState(''),[install,setInstall]=useState(null),[view,setView]=useState('grid');
 const [mobileColumns,setMobileColumns]=useState(2),[mobilePanel,setMobilePanel]=useState(null),[pullDistance,setPullDistance]=useState(0),[folderReload,setFolderReload]=useState(0);
 const pull=useRef(null),refreshing=useRef(false);
 const [favoritePending,setFavoritePending]=useState(()=>new Set()),[reconcile,setReconcile]=useState(0);
 const searchRef=useRef(null),toastTimer=useRef(null),sessionEpoch=useRef(0),detailEpoch=useRef(0);
 const favoriteInFlight=useRef(new Set()),favoriteOverlay=useRef(new Map()),lastList=useRef(null);
 const queryKey=JSON.stringify([session,tab,folder,debounced,sort,page]);
 const currentView=useRef(null);
 currentView.current={queryKey,tab,sort,loading};

 const notify=useCallback(text=>{setToast(text);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),3800);},[]);
 const lockLocal=useCallback(()=>{sessionEpoch.current++;detailEpoch.current++;setSession('locked');setItems([]);setFolders([]);setTotal(0);setSelected(null);setEditor(null);setBackup(false);setMobilePanel(null);setPullDistance(0);setPass('');setMessage('');setProgress('');favoriteInFlight.current.clear();favoriteOverlay.current.clear();setFavoritePending(new Set());},[]);
 const handleError=useCallback(e=>{if(e.status===401){lockLocal();setMessage('Session expired. Unlock again.');}else notify(e.message);},[lockLocal,notify]);
 useEffect(()=>{
  // Remove old insecure browser passcode storage.
  try{localStorage.removeItem('passcode');sessionStorage.removeItem('passcode');const saved=localStorage.getItem('vault-theme');setTheme(saved==='dark'?'dark':'light');setView(localStorage.getItem('vault-view')==='list'?'list':'grid');setMobileColumns(localStorage.getItem('vault-mobile-columns')==='1'?1:2);}catch{}
  const listener=e=>{e.preventDefault();setInstall(e);};window.addEventListener('beforeinstallprompt',listener);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  return()=>{window.removeEventListener('beforeinstallprompt',listener);clearTimeout(toastTimer.current);};
 },[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('vault-theme',theme);}catch{}},[theme]);
 useEffect(()=>{try{localStorage.setItem('vault-view',view);}catch{}},[view]);
 useEffect(()=>{try{localStorage.setItem('vault-mobile-columns',String(mobileColumns));}catch{}},[mobileColumns]);
 useEffect(()=>{document.documentElement.classList.toggle('vault-unlocked',session==='unlocked');return()=>document.documentElement.classList.remove('vault-unlocked');},[session]);
 useEffect(()=>{const timeout=setTimeout(()=>{setDebounced(search);setPage(0);},280);return()=>clearTimeout(timeout);},[search]);
 useEffect(()=>{
  if(session!=='unlocked')return;
  const controller=new AbortController();let live=true;
  const q=new URLSearchParams({page:String(page),sort,q:debounced});
  if(tab==='trash')q.set('trash','1');else if(tab==='favorite')q.set('favorite','1');else if(tab!=='all')q.set('type',tab);
  if(folder!==null&&tab!=='trash')q.set('collection',folder);
  const quiet=lastList.current?.key===queryKey&&lastList.current?.refresh===refresh;
  lastList.current={key:queryKey,refresh};
  if(!quiet){setLoading(true);setMessage('');}
  request('/api/prompts?'+q,{signal:controller.signal}).then(r=>{
   if(!live)return;
   // An older list response must not undo a favorite mutation still being saved.
   const next=r.items.map(p=>{
    const overlay=favoriteOverlay.current.get(p.id);
    if(!overlay)return p;
    if(overlay.pending||(overlay.updated_at&&Date.parse(overlay.updated_at)>Date.parse(p.updated_at||0)))return {...p,is_favorite:overlay.value,...(overlay.updated_at?{updated_at:overlay.updated_at}:{})};
    favoriteOverlay.current.delete(p.id);
    return p;
   }).filter(p=>tab!=='favorite'||p.is_favorite||favoriteInFlight.current.has(p.id));
   setItems(next);setTotal(r.total||0);
   if(!r.items.length&&page>0)setPage(Math.max(0,Math.ceil((r.total||0)/24)-1));
  }).catch(e=>{if(live&&e.name!=='AbortError'){if(e.status===401)handleError(e);else if(quiet)notify(e.message);else {setMessage(e.message);setItems([]);}}}).finally(()=>{if(live){setLoading(false);refreshing.current=false;setPullDistance(0);}});
  return()=>{live=false;controller.abort();};
 },[session,page,tab,folder,debounced,sort,refresh,reconcile,handleError,queryKey,notify]);
 useEffect(()=>{if(session!=='unlocked')return;let live=true;request('/api/folders').then(f=>{if(live)setFolders(f);}).catch(e=>{if(live)handleError(e);});return()=>{live=false;};},[session,refresh,folderReload,handleError]);
 useEffect(()=>{
  if(session!=='unlocked')return;
  function key(e){if(selected||editor||backup||mobilePanel||e.ctrlKey||e.metaKey||e.altKey||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;if(e.key==='/'){e.preventDefault();searchRef.current?.focus();}if(e.key.toLowerCase()==='n'){e.preventDefault();setEditor({});}}
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[session,selected,editor,backup,mobilePanel]);
 async function unlock(e){e.preventDefault();setBusy(true);setMessage('');try{await send('/api/session','POST',{passcode:pass,remember});setPass('');setLoading(true);setSession('unlocked');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
 async function lock(){setBusy(true);try{await send('/api/session','DELETE');lockLocal();notify('Vault locked');}catch(e){handleError(e);}finally{setBusy(false);}}
 async function open(p){const epoch=++detailEpoch.current;try{const data=await request('/api/prompts/'+encodeURIComponent(p.id));if(epoch===detailEpoch.current)setSelected(data);}catch(e){handleError(e);}}
 function closeDetail(){detailEpoch.current++;setSelected(null);}
 function refreshList(){setRefresh(x=>x+1);}
 function changeTab(key){setTab(key);setPage(0);if(key==='trash')setFolder(null);}
 function changeFolder(name){setFolder(name);setTab('all');setPage(0);}
 function vibrate(){try{if(window.matchMedia('(pointer: coarse)').matches)navigator.vibrate?.(12);}catch{}}
 function mobileGo(key){setMobilePanel(null);setFolder(null);changeTab(key);window.scrollTo(0,0);}
 function mobileFolder(name){setMobilePanel(null);changeFolder(name);window.scrollTo(0,0);}
 function openEditor(){setMobilePanel(null);setEditor({});vibrate();}
 function refreshQuiet(){if(refreshing.current)return;refreshing.current=true;setReconcile(x=>x+1);setFolderReload(x=>x+1);notify('Refreshing library…');}
 function pullStart(e){if(window.innerWidth>850||window.scrollY>2||e.touches.length!==1||e.target.closest('button,input,select,textarea,dialog,nav,a')){pull.current=null;return;}const t=e.touches[0];pull.current={x:t.clientX,y:t.clientY,distance:0};}
 function pullMove(e){if(!pull.current||e.touches.length!==1)return;const t=e.touches[0],dy=t.clientY-pull.current.y,dx=Math.abs(t.clientX-pull.current.x);if(dy<0||dx>Math.abs(dy)){pull.current=null;setPullDistance(0);return;}pull.current.distance=Math.min(100,dy*.55);setPullDistance(Math.round(pull.current.distance));}
 function pullEnd(){if(pull.current?.distance>=64){vibrate();refreshQuiet();}pull.current=null;setPullDistance(0);}

 async function copy(text){try{await navigator.clipboard.writeText(text);vibrate();notify('Copied to clipboard');return true;}catch{notify('Clipboard unavailable. Select and copy the text manually.');return false;}}
 async function toggleFavorite(p){
  const id=p.id;
  if(busy||favoriteInFlight.current.has(id))return;
  const epoch=sessionEpoch.current,startingView=queryKey,desired=!p.is_favorite;
  favoriteInFlight.current.add(id);vibrate();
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
   setSelected(prev=>prev?.id===id?updated:prev);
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
   if(epoch===sessionEpoch.current){favoriteInFlight.current.delete(id);setFavoritePending(prev=>{const next=new Set(prev);next.delete(id);return next;});}
  }
 }
 async function action(p,kind,index){
  if(busy||favoriteInFlight.current.has(p.id))return;setBusy(true);const epoch=sessionEpoch.current;
  try{
   const url='/api/prompts/'+encodeURIComponent(p.id);
   const updated=kind==='trash'||kind==='purge'?await send(url+(kind==='purge'?'?permanent=1':''),'DELETE'):await send(url,'PUT',{action:kind,index,is_favorite:!p.is_favorite,updated_at:p.updated_at});
   if(epoch!==sessionEpoch.current)return;
   if(['trash','restore','purge'].includes(kind)){closeDetail();notify(kind==='trash'?'Moved to Trash':kind==='purge'?'Prompt permanently deleted':'Prompt restored');}else{setSelected(prev=>prev?.id===p.id?updated:prev);notify(kind==='version'?'Revision restored':updated.is_favorite?'Added to favorites':'Removed from favorites');}
   refreshList();
  }catch(e){handleError(e);}finally{setBusy(false);}
 }
 async function runBackup(){setBusy(true);setProgress('Preparing backup…');try{const count=await downloadBackup(setProgress);notify('Backup downloaded: '+count+' prompts');setProgress('');}catch(e){setProgress(e.message);if(e.status===401)handleError(e);}finally{setBusy(false);}}
 async function importFile(e){const file=e.target.files?.[0];e.target.value='';if(!file)return;if(!window.confirm('Restore missing prompts from this backup? Existing prompts will not be overwritten.'))return;setBusy(true);setProgress('Reading backup…');try{const r=await restoreBackup(file,setProgress);setProgress(r.restored+' restored · '+r.skipped+' skipped · '+r.failed.length+' failed'+(r.failed.length?'\n'+r.failed.join('\n'):''));refreshList();}catch(e){setProgress(e.message);}finally{setBusy(false);}}
 async function randomPrompt(){if(!total){notify('No prompts in this view');return;}try{const offset=Math.floor(Math.random()*total);const q=new URLSearchParams({page:String(Math.floor(offset/24)),sort,q:debounced});if(tab==='trash')q.set('trash','1');else if(tab==='favorite')q.set('favorite','1');else if(tab!=='all')q.set('type',tab);if(folder!==null&&tab!=='trash')q.set('collection',folder);const r=await request('/api/prompts?'+q);if(r.items.length)await open(r.items[offset%24]||r.items[0]);}catch(e){handleError(e);}}
 async function cleanStorage(){setBusy(true);setProgress('Checking for unused uploads…');try{const r=await request('/api/maintenance');if(!r.names.length){setProgress('No unused uploads older than 24 hours found.');return;}if(!window.confirm('Delete '+r.names.length+' unreferenced image files? Existing prompts, Trash and revision images are excluded.')){setProgress('Cleanup canceled.');return;}const result=await send('/api/maintenance','DELETE',{names:r.names});setProgress('Removed '+result.removed+' unused images.');}catch(e){setProgress(e.message);}finally{setBusy(false);}}
 async function installApp(){if(!install){notify('Use your browser menu → Install app / Add to Home Screen.');return;}try{await install.prompt();await install.userChoice;setInstall(null);}catch{notify('Install is unavailable on this browser.');}}
 const themeButton=<button className="btn icon-btn" aria-label={'Switch to '+(theme==='light'?'dark':'light')+' theme'} onClick={()=>setTheme(t=>t==='light'?'dark':'light')}>{theme==='light'?'☾':'☀'}</button>;
 if(session==='locked')return <main className="lock-screen"><div className="lock-tools">{themeButton}</div><section className="lock-card"><div className="brand-mark large"><img src="/logo.png" alt="Prompt Vault"/></div><h1>Prompt Vault<span>.</span></h1><p>Your private prompt library.</p><form onSubmit={unlock}><label>Secret passcode<input type="password" autoComplete="current-password" autoFocus required value={pass} onChange={e=>setPass(e.target.value)} placeholder="Enter your passcode"/></label><label className="check"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/> Keep unlocked for up to 7 days</label><button className="btn primary block" disabled={busy}>{busy?'Unlocking…':'Unlock vault →'}</button>{message&&<p role="alert" className="notice error">{message}</p>}</form><p className="small">Your passcode stays off browser storage.</p></section>{toast&&<div className="toast" role="status">{toast}</div>}</main>;
 return <main className="shell" onTouchStart={pullStart} onTouchMove={pullMove} onTouchEnd={pullEnd} onTouchCancel={()=>{pull.current=null;setPullDistance(0);}}>
  {pullDistance>20&&<div className="pull-indicator" role="status">{pullDistance>=64?'Release to refresh':'Pull to refresh'}</div>}
  <header className="topbar"><div className="brand"><div className="brand-mark"><img src="/logo.png" alt=""/></div><div><strong>Prompt Vault<span>.</span></strong><small>Personal prompt library</small></div></div><div className="top-actions">{themeButton}<button className="btn desktop-backup" onClick={()=>{setBackup(true);setProgress('');}}>Backup</button><button className="btn" disabled={busy} onClick={lock}>Lock</button><button className="btn primary desktop-add" onClick={()=>setEditor({})}>+ New prompt</button></div></header>
  <div className="workspace">
   <aside className="sidebar"><div className="sidebar-head">LIBRARY</div><nav aria-label="Library views">{TABS.map(([key,label])=><button key={key} className={'nav-item '+(tab===key&&folder===null?'active':'')} onClick={()=>{setFolder(null);changeTab(key);}}>{label}</button>)}</nav><div className="sidebar-head">COLLECTIONS <button className="tiny" aria-label="Create collection by adding prompt" onClick={()=>setEditor({})}>+</button></div><nav aria-label="Collections"><button className={'nav-item '+(folder===''?'active':'')} onClick={()=>changeFolder('')}>Unfiled</button>{folders.filter(f=>f.name).map(f=><button key={f.name} title={f.name} className={'nav-item folder '+(folder===f.name?'active':'')} onClick={()=>changeFolder(f.name)}><span>▰ {f.name.split('/').join(' / ')}</span><small>{f.total}</small></button>)}</nav><button className="btn install-btn" onClick={installApp}>Install web app</button></aside>
   <section className="library">
    <div className="page-heading"><div><p className="eyebrow">{folder!==null?'COLLECTION':'YOUR VAULT'}</p><h1>{folder!==null?folder||'Unfiled':TABS.find(t=>t[0]===tab)?.[1]}</h1><p className="small">{total} {total===1?'prompt':'prompts'}{tab==='trash'?' · Recover any item here.':''}</p></div></div>
    <div className="toolbar"><label className="search"><span aria-hidden="true">⌕</span><input aria-label="Search prompts, tags and tools" ref={searchRef} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search prompts, tags, tools…"/>{search&&<button className="tiny" aria-label="Clear search" onClick={()=>setSearch('')}>×</button>}</label><select aria-label="Sort prompts" value={sort} onChange={e=>{setSort(e.target.value);setPage(0);}}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="az">A → Z</option><option value="favorites">Favorites first</option></select><button className="btn icon-btn" onClick={randomPrompt} aria-label="Surprise me" title="Open random prompt">⚄</button><div className="view-toggle desktop-view" aria-label="Layout"><button className={'btn icon-btn '+(view==='grid'?'primary':'')} aria-label="Grid view" aria-pressed={view==='grid'} onClick={()=>setView('grid')}>▦</button><button className={'btn icon-btn '+(view==='list'?'primary':'')} aria-label="List view" aria-pressed={view==='list'} onClick={()=>setView('list')}>☰</button></div><div className="view-toggle mobile-view" aria-label="Mobile layout"><button className={'btn icon-btn '+(mobileColumns===1?'primary':'')} aria-label="Single column" aria-pressed={mobileColumns===1} onClick={()=>setMobileColumns(1)}><MobileIcon name="single" size={19}/></button><button className={'btn icon-btn '+(mobileColumns===2?'primary':'')} aria-label="Two columns" aria-pressed={mobileColumns===2} onClick={()=>setMobileColumns(2)}><MobileIcon name="grid" size={19}/></button></div></div>
    <nav className="mobile-categories" aria-label="Prompt categories">{[['all','All'],['image','Image'],['video','Video'],['chat','Chat'],['other','Other']].map(([key,label])=><button key={key} className={'category-chip '+(tab===key&&folder===null?'active':'')} aria-pressed={tab===key&&folder===null} onClick={()=>mobileGo(key)}>{label}</button>)}</nav>
    {folder!==null&&<div className="mobile-folder-context"><MobileIcon name="folder" size={18}/><span>{folder||'Unfiled'}</span><button className="tiny" aria-label="Clear collection" onClick={()=>mobileGo('all')}>×</button></div>}
    {message&&<div className="notice error" role="alert">{message} <button className="btn" onClick={refreshList}>Retry</button></div>}
    {loading?<div className={'prompt-grid mobile-cols-'+mobileColumns} aria-busy="true">{Array.from({length:8},(_,i)=><div className="card skeleton" key={i}/>)}</div>:!items.length?<div className="empty"><div className="empty-icon">{tab==='trash'?'⌫':search?'⌕':'✳'}</div><h2>{search?'No matches':tab==='trash'?'Trash is empty':'Nothing here yet'}</h2><p>{search?'Try a different search.':tab==='trash'?'Deleted prompts will appear here.':'Add a prompt to build your library.'}</p>{tab!=='trash'&&<button className="btn primary" onClick={()=>search?setSearch(''):setEditor({})}>{search?'Clear search':'+ Add prompt'}</button>}</div>:<div className={'prompt-grid mobile-cols-'+mobileColumns+' '+(view==='list'?'list-view':'')}>{items.map(p=>{const image=imagesOf(p)[0];return <article className="card" key={p.id}><button className="card-media" onClick={()=>open(p)} aria-label={'Open '+p.title}>{image?<img src={mediaSrc(image)} loading="lazy" decoding="async" alt={p.title}/>:<div className="no-image">{p.prompt_text?.slice(0,180)}</div>}</button><div className="card-body"><div className="card-labels"><span className={'type-tag '+p.type}>{p.type}</span>{imagesOf(p).length>1&&<span className="media-count">+{imagesOf(p).length-1} images</span>}</div><button className="card-title" onClick={()=>open(p)}>{p.title}</button><p className="small card-meta">{p.tool||'No tool'} {p.collection?'· '+p.collection:''}</p><p className="card-preview">{p.prompt_text}</p><div className="tags">{(p.tags||[]).slice(0,2).map((t,i)=><span className="tag" key={i}>{t}</span>)}</div><div className="card-actions">{p.deleted_at?<button className="btn primary block" disabled={busy} onClick={()=>action(p,'restore')}>Restore</button>:<><button className="btn block card-copy" onClick={()=>copy(p.prompt_text)}>Copy</button><button className={'btn icon-btn '+(p.is_favorite?'favorite':'')} disabled={busy||favoritePending.has(p.id)} aria-label={p.is_favorite?'Remove favorite':'Add favorite'} aria-pressed={!!p.is_favorite} aria-busy={favoritePending.has(p.id)} onClick={()=>toggleFavorite(p)}>{p.is_favorite?'★':'☆'}</button></>}</div></div></article>;})}</div>}
    {!loading&&total>24&&<div className="pagination"><button className="btn" disabled={page===0} onClick={()=>{setPage(x=>x-1);window.scrollTo(0,0);}}>← Previous</button><span>Page {page+1} / {Math.ceil(total/24)}</span><button className="btn" disabled={(page+1)*24>=total} onClick={()=>{setPage(x=>x+1);window.scrollTo(0,0);}}>Next →</button></div>}
   </section>
  </div>
  <MobileNav active={mobilePanel==='folders'?'folder':mobilePanel==='settings'||tab==='trash'?'settings':editor?'add':folder!==null?'folder':tab==='favorite'?'favorite':'home'} onHome={()=>mobileGo('all')} onFolders={()=>setMobilePanel('folders')} onAdd={openEditor} onFavorites={()=>mobileGo('favorite')} onSettings={()=>setMobilePanel('settings')}/>
  {mobilePanel==='folders'&&<Dialog title="Collections" onClose={()=>setMobilePanel(null)} kind="panel"><div className="mobile-panel"><button className="btn primary" onClick={openEditor}>+ New prompt / collection</button><button className="panel-row" onClick={()=>mobileFolder(null)}><MobileIcon name="folder"/> All collections <span>→</span></button><button className="panel-row" onClick={()=>mobileFolder('')}><MobileIcon name="folder"/> Unfiled <span>→</span></button>{folders.filter(f=>f.name).map(f=><button className="panel-row" key={f.name} onClick={()=>mobileFolder(f.name)}><MobileIcon name="folder"/><span>{f.name.split('/').join(' / ')}</span><small>{f.total}</small></button>)}{!folders.some(f=>f.name)&&<p className="small">Assign a collection name when you save a prompt to create it.</p>}</div></Dialog>}
  {mobilePanel==='settings'&&<Dialog title="Settings" onClose={()=>setMobilePanel(null)} kind="panel"><div className="mobile-panel"><button className="panel-row" onClick={()=>setTheme(t=>t==='light'?'dark':'light')}>{theme==='light'?'☾ Dark theme':'☀ Light theme'}<span>→</span></button><button className="panel-row" onClick={()=>{setMobilePanel(null);setBackup(true);setProgress('');}}>Backup &amp; restore <span>→</span></button><button className="panel-row" onClick={()=>mobileGo('trash')}>Trash &amp; recovery <span>→</span></button><button className="panel-row" onClick={()=>{setMobilePanel(null);refreshQuiet();}}>Refresh library <span>↻</span></button><button className="panel-row" onClick={()=>{setMobilePanel(null);installApp();}}>Install web app <span>→</span></button><button className="btn danger" disabled={busy} onClick={lock}>Lock vault</button></div></Dialog>}
  {selected&&!editor&&<PromptDetail key={selected.id} p={selected} onClose={closeDetail} busy={busy||favoritePending.has(selected.id)} onEdit={()=>setEditor({record:selected})} onTemplate={()=>setEditor({record:selected,template:true})} onFavorite={()=>toggleFavorite(selected)} onTrash={()=>action(selected,'trash')} onRestore={()=>action(selected,'restore')} onPurge={()=>action(selected,'purge')} onVersion={i=>action(selected,'version',i)} onCopy={copy}/>}
  {editor&&<PromptEditor record={editor.record} template={editor.template} folders={folders} initialFolder={folder} onClose={()=>setEditor(null)} onError={handleError} onSave={p=>{setEditor(null);setSelected(p);refreshList();notify('Prompt saved');}}/>}
  {backup&&<Dialog title="Backup & restore" onClose={()=>setBackup(false)} busy={busy} kind="panel"><div className="backup-panel"><p>Download prompts, previous versions, Trash and their actual images in a single JSON file. Keep it somewhere private.</p><button className="btn primary" disabled={busy} onClick={runBackup}>Download complete backup</button><hr/><p>Restore missing records without overwriting existing ones. Older backups only restore image links that still work.</p><label className="drop">Choose backup JSON<input type="file" accept=".json,application/json" disabled={busy} onChange={importFile}/></label><p className="small">Restoring images uses your existing storage quota. Images above 3 MB cannot be re-uploaded in this version.</p><hr/><p>Review unused uploads older than 24 hours. Images referenced by current prompts, Trash and history are protected.</p><button className="btn" disabled={busy} onClick={cleanStorage}>Check unused storage</button><button className="btn" disabled={busy} onClick={installApp}>Install web app (optional)</button>{progress&&<pre className="notice" role="status">{progress}</pre>}</div></Dialog>}
  {toast&&<div className="toast" role="status">{toast}</div>}
 </main>;
}


