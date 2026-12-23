'use client';
import { useEffect, useRef, useState } from 'react';

const emptyForm = { type:'image', title:'', prompt_text:'', tool:'Gemini', tags:'', video_url:'', is_favorite:false };
const typeIcon = { image:'🖼️', video:'▶️', chat:'💬', other:'✦' };
const safeHref = (url) => url && /^https?:\/\//i.test(url.trim()) ? url.trim() : '';

export default function Home() {
  const [passcode, setPasscode] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [prompts, setPrompts] = useState([]);
  const [tab, setTab] = useState('all');
  const [sort, setSort] = useState('newest');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [toast, setToast] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [shake, setShake] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const searchRef = useRef(null);
  const toastTimer = useRef(null);

  const headers = () => ({ 'x-vault-passcode': sessionStorage.getItem('passcode') || '' });
  const getImages = (p) => p?.image_urls?.length ? p.image_urls : (p?.result_image_url ? [p.result_image_url] : []);

  function showToast(text) {
    setToast(text); clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }

  useEffect(() => {
    document.title = 'Prompt Vault';
    let link = document.querySelector("link[rel='icon']");
    if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
    link.href = '/logo.png';
  }, []);

  useEffect(() => {
    const urls = files.map(f => ({ key:f.name+f.size+f.lastModified, url:URL.createObjectURL(f) }));
    setFilePreviews(urls);
    return () => urls.forEach(x => URL.revokeObjectURL(x.url));
  }, [files]);

  useEffect(() => {
    const open = Boolean(selected || showAdd || editing || confirmDelete || zoom);
    document.body.style.overflow = open ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [selected, showAdd, editing, confirmDelete, zoom]);

  async function load(showSkeleton = false, animateUnlock = false) {
    try {
      if (showSkeleton) setLoading(true);
      const res = await fetch('/api/prompts', { headers: headers() });
      const text = await res.text();
      const data = JSON.parse(text);
      if (!res.ok) {
        setMsg(res.status === 401 ? 'Wrong passcode. Try again.' : 'Error ' + res.status + ': ' + (data.error || text));
        setShake(true); setTimeout(() => setShake(false), 400);
        setUnlocked(false); return;
      }
      setPrompts(data); setMsg('');
      if (animateUnlock) {
        setUnlocking(true);
        setTimeout(() => { setUnlocked(true); setUnlocking(false); }, 500);
      } else setUnlocked(true);
    } catch (err) { setMsg('Failed: ' + err.message); setUnlocked(false); }
    finally { setLoading(false); }
  }

  useEffect(() => { if (sessionStorage.getItem('passcode')) load(true); }, []);

  useEffect(() => {
    function onKey(e) {
      const typing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
      if (e.key === 'Escape') {
        if (zoom) { setZoom(false); return; }
        setSelected(null); setShowAdd(false); setEditing(false); setConfirmDelete(null);
      }
      if (zoom && selected) {
        const total = getImages(selected).length;
        if (e.key === 'ArrowRight') setActiveImage(i => (i + 1) % total);
        if (e.key === 'ArrowLeft') setActiveImage(i => (i - 1 + total) % total);
        return;
      }
      if (!unlocked || typing) return;
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); startAdd(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [unlocked, zoom, selected]);

  function unlock(e) { e.preventDefault(); sessionStorage.setItem('passcode', passcode); load(true, true); }
  function lockVault() {
    sessionStorage.removeItem('passcode');
    setUnlocked(false); setPasscode(''); setSelected(null); setZoom(false);
    showToast('Vault locked');
  }

  function handleSelectFiles(e) {
    const picked = Array.from(e.target.files || []);
    const remaining = Math.max(0, 5 - existingImages.length - files.length);
    if (remaining <= 0) showToast('Maximum 5 images reached');
    else {
      setFiles(prev => [...prev, ...picked.slice(0, remaining)]);
      if (picked.length > remaining) showToast('Only ' + remaining + ' more image allowed');
    }
    e.target.value = '';
  }

  async function uploadFiles(list) {
    const urls = [];
    for (const file of list) {
      const fd = new FormData(); fd.append('file', file);
      const up = await fetch('/api/upload', { method:'POST', headers:headers(), body:fd });
      const data = await up.json();
      if (!up.ok) throw new Error(data.error || 'Image upload failed');
      urls.push(data.url);
    }
    return urls;
  }

  async function save(e) {
    e.preventDefault(); if (saving) return;
    try {
      if (existingImages.length + files.length > 5) { showToast('Maximum 5 images per card'); return; }
      setSaving(true); setMsg(editing ? 'Updating...' : 'Saving...');
      const uploaded = await uploadFiles(files);
      const image_urls = [...existingImages, ...uploaded].slice(0,5);
      const res = await fetch(editing ? '/api/prompts/' + selected.id : '/api/prompts', {
        method: editing ? 'PUT' : 'POST',
        headers:{ ...headers(), 'Content-Type':'application/json' },
        body: JSON.stringify({ ...form, rating:5, tags:form.tags.split(',').map(t=>t.trim()).filter(Boolean), image_urls })
      });
      const data = await res.json();
      if (!res.ok) { setMsg(data.error || 'Failed to save'); return; }
      setMsg(''); setForm(emptyForm); setFiles([]); setExistingImages([]);
      setShowAdd(false); setEditing(false); setSelected(data); setActiveImage(0);
      showToast(editing ? 'Prompt updated' : 'Prompt saved'); load();
    } catch (err) { setMsg(err.message); }
    finally { setSaving(false); }
  }

  function startEdit(p) {
    setSelected(p); setEditing(true); setShowAdd(false); setZoom(false);
    setForm({ type:p.type, title:p.title, prompt_text:p.prompt_text, tool:p.tool||'', tags:(p.tags||[]).join(', '), video_url:p.video_url||'', is_favorite:!!p.is_favorite });
    setExistingImages(getImages(p)); setFiles([]); setMsg('');
  }

  function startAdd() {
    setEditing(false); setForm(emptyForm); setExistingImages([]); setFiles([]); setMsg(''); setShowAdd(true);
  }

  function duplicatePrompt(p) {
    setEditing(false); setSelected(null); setZoom(false);
    setForm({ type:p.type, title:p.title + ' Copy', prompt_text:p.prompt_text, tool:p.tool||'', tags:(p.tags||[]).join(', '), video_url:'', is_favorite:false });
    setExistingImages([]); setFiles([]); setMsg('');
    setShowAdd(true);
    showToast('Duplicate ready. Add new images and save');
  }

  async function doDelete() {
    if (!confirmDelete || deleting) return;
    try {
      setDeleting(true);
      const res = await fetch('/api/prompts/' + confirmDelete.id, { method:'DELETE', headers:headers() });
      if (!res.ok) { showToast('Delete failed. Try again.'); return; }
      if (selected?.id === confirmDelete.id) setSelected(null);
      setConfirmDelete(null); showToast('Prompt deleted'); load();
    } catch { showToast('Network error while deleting'); }
    finally { setDeleting(false); }
  }

  async function toggleFavorite(p) {
    const old = prompts;
    const updated = { ...p, is_favorite:!p.is_favorite, image_urls:getImages(p) };
    setPrompts(prev => prev.map(x => x.id === p.id ? updated : x));
    if (selected?.id === p.id) setSelected(updated);
    try {
      const res = await fetch('/api/prompts/' + p.id, {
        method:'PUT', headers:{ ...headers(), 'Content-Type':'application/json' }, body:JSON.stringify(updated)
      });
      if (!res.ok) throw new Error();
      showToast(updated.is_favorite ? 'Added to favorites' : 'Removed from favorites');
    } catch {
      setPrompts(old); if (selected?.id === p.id) setSelected(p);
      showToast('Could not update favorite');
    }
  }

  async function copyPrompt(p) {
    try { await navigator.clipboard.writeText(p.prompt_text); }
    catch {
      const ta = document.createElement('textarea'); ta.value = p.prompt_text;
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    }
    setCopiedId(p.id); setTimeout(() => setCopiedId(''), 1600);
    showToast('Copied to clipboard');
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ exported_at:new Date().toISOString(), total:prompts.length, prompts }, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = 'prompt-vault-backup-' + new Date().toISOString().slice(0,10) + '.json';
    a.click(); URL.revokeObjectURL(url); showToast('Backup downloaded');
  }

  function openCard(p) { setSelected(p); setActiveImage(0); setEditing(false); }
  function zoomStep(dir) {
    const total = getImages(selected).length;
    setActiveImage(i => (i + dir + total) % total);
  }

  const counts = {
    all:prompts.length, favorite:prompts.filter(p=>p.is_favorite).length,
    image:prompts.filter(p=>p.type==='image').length, video:prompts.filter(p=>p.type==='video').length,
    chat:prompts.filter(p=>p.type==='chat').length, other:prompts.filter(p=>p.type==='other').length
  };

  const filtered = prompts
    .filter(p => (tab==='all' || (tab==='favorite' ? p.is_favorite : p.type===tab)) &&
      (p.title+' '+p.prompt_text+' '+(p.tags||[]).join(' ')+' '+(p.tool||'')).toLowerCase().includes(search.toLowerCase()))
    .sort((a,b) => {
      if (sort==='oldest') return new Date(a.created_at)-new Date(b.created_at);
      if (sort==='az') return a.title.localeCompare(b.title);
      if (sort==='favorite') return (b.is_favorite-a.is_favorite) || (new Date(b.created_at)-new Date(a.created_at));
      return new Date(b.created_at)-new Date(a.created_at);
    });

  const tabs = [['all','All'],['favorite','★ Favorites'],['image','Image'],['video','Video'],['chat','Chat'],['other','Other']];
  const sortOptions = [['newest','Newest first'],['oldest','Oldest first'],['favorite','Favorites first'],['az','A to Z']];

  const formPanel = (
    <div className="overlay" onClick={() => { if (!saving) { setShowAdd(false); setEditing(false); } }}>
      <form className="drawer" onClick={e=>e.stopPropagation()} onSubmit={save}>
        <div className="sheet-handle" />
        <div className="drawer-header">
          <div className="detail-head">
            <div>
              <h2 className="detail-title">{editing ? 'Edit Prompt' : 'Add Prompt'}</h2>
              <p className="hint" style={{marginTop:4,color:'#222'}}>Save prompt with up to 5 result images.</p>
            </div>
            <button type="button" className="btn btn-icon" disabled={saving} onClick={()=>{setShowAdd(false);setEditing(false);}}>×</button>
          </div>
        </div>
        <div className="drawer-body">
          <div className="form-grid">
            <div><label className="label">Title</label>
              <input className="input" required placeholder="Product - Premium Studio" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} /></div>
            <div className="form-row">
              <div><label className="label">Type</label>
                <select className="select" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
                  <option value="image">Image</option><option value="video">Video</option><option value="chat">Chat</option><option value="other">Other</option>
                </select></div>
              <div><label className="label">Tool</label>
                <input className="input" placeholder="Gemini / Veo / ChatGPT" value={form.tool} onChange={e=>setForm({...form,tool:e.target.value})} /></div>
            </div>
            <div><label className="label">Prompt</label>
              <textarea className="textarea" required rows="6" placeholder="Paste your full prompt here..." value={form.prompt_text} onChange={e=>setForm({...form,prompt_text:e.target.value})} />
              <p className="hint" style={{textAlign:'right',marginTop:6}}>{form.prompt_text.length} characters</p></div>
            <div><label className="label">Tags</label>
              <input className="input" placeholder="product, studio, instagram" value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})} />
              <p className="hint" style={{marginTop:5}}>Separate tags with commas</p></div>
            <div><label className="label">Video link <span className="hint">(optional)</span></label>
              <input className="input" placeholder="https://..." value={form.video_url} onChange={e=>setForm({...form,video_url:e.target.value})} /></div>
            <label className="check-row">
              <input type="checkbox" checked={form.is_favorite} onChange={e=>setForm({...form,is_favorite:e.target.checked})} />
              Mark as favorite ★
            </label>
            <div>
              <label className="label">Result images · {existingImages.length + files.length}/5</label>
              <label className="upload-box">
                <div style={{fontSize:26}}>＋</div><b>Tap to add images</b>
                <p className="hint" style={{marginTop:4}}>Up to {Math.max(0,5-existingImages.length-files.length)} more allowed</p>
                <input type="file" accept="image/*" multiple hidden onChange={handleSelectFiles} />
              </label>
              {(existingImages.length>0 || filePreviews.length>0) && (
                <div className="preview-grid">
                  {existingImages.map((url,i)=>(
                    <div className="preview" key={url}><img src={url} alt="" />
                      <button type="button" className="preview-x" onClick={()=>setExistingImages(existingImages.filter((_,x)=>x!==i))}>×</button></div>
                  ))}
                  {filePreviews.map((item,i)=>(
                    <div className="preview" key={item.key}><img src={item.url} alt="" />
                      <button type="button" className="preview-x" onClick={()=>setFiles(files.filter((_,x)=>x!==i))}>×</button></div>
                  ))}
                </div>
              )}
            </div>
            {msg && <p className="error-text">{msg}</p>}
          </div>
        </div>
        <div className="drawer-footer">
          <button type="button" className="btn" disabled={saving} onClick={()=>{setShowAdd(false);setEditing(false);}}>Cancel</button>
          <button className="btn btn-primary" disabled={saving}>{saving ? (editing?'Updating...':'Saving...') : (editing?'Update Prompt':'Save Prompt')}</button>
        </div>
      </form>
    </div>
  );

  if (!unlocked) return (
    <main className="lock-wrap">
      <form className={'lock-card '+(shake?'shake ':'')+(unlocking?'unlocking':'')} onSubmit={unlock}>
        <img className="lock-logo" src="/logo.png" alt="Prompt Vault" />
        <div className={'lock-key '+(unlocking?'success':'')}>{unlocking ? '✓' : '🔑'}</div>
        <h1 className="lock-title">Prompt Vault</h1>
        <p className="lock-sub">Your private prompt library.<br/>Enter passcode to continue.</p>
        <label className="label">Secret passcode</label>
        <input className="input" type="password" autoFocus placeholder="Enter passcode" value={passcode} onChange={e=>setPasscode(e.target.value)} />
        <button className="btn btn-primary" disabled={loading||unlocking} style={{width:'100%',marginTop:14,minHeight:48}}>
          {unlocking ? 'Unlocked ✓' : loading ? 'Unlocking...' : 'Unlock Vault'}
        </button>
        {msg && <p className="error-text">{msg}</p>}
      </form>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );

  return (
    <main className="shell">
      <header className="header">
        <div className="header-row">
          <div className="logo">
            <img src="/logo.png" alt="Prompt Vault" />
            <div><div className="logo-name">Prompt Vault</div><div className="logo-sub">{prompts.length} saved prompts</div></div>
          </div>
          <div className="search-wrap">
            <span className="search-icon">⌕</span>
            <input ref={searchRef} className="input" placeholder="Search prompts, tags, tools..." value={search} onChange={e=>setSearch(e.target.value)} />
            {search ? <button className="search-clear" onClick={()=>setSearch('')}>×</button> : <span className="kbd">/</span>}
          </div>
          <div className="header-actions">
            <button className="btn" onClick={exportBackup}>Backup</button>
            <button className="btn btn-icon" title="Lock vault" onClick={lockVault}>🔒</button>
            <button className="btn btn-primary desktop-add" onClick={startAdd}>+ Add Prompt</button>
          </div>
        </div>
      </header>

      <div className="controls">
        <nav className="pills">
          {tabs.map(([key,label])=>(
            <button key={key} className={'pill '+(tab===key?'active':'')} onClick={()=>setTab(key)}>
              {label}<span className="pill-count">{counts[key]}</span>
            </button>
          ))}
        </nav>
        <select className="select sort-select" value={sort} onChange={e=>setSort(e.target.value)}>
          {sortOptions.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </div>

      <div className="mobile-controls">
        <select className="select" value={tab} onChange={e=>setTab(e.target.value)}>
          {tabs.map(([key,label])=><option key={key} value={key}>{label} ({counts[key]})</option>)}
        </select>
        <select className="select" value={sort} onChange={e=>setSort(e.target.value)}>
          {sortOptions.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="grid">{[1,2,3,4,5,6].map(i=>(
          <div className="skeleton" key={i}><div className="skeleton-box" style={{aspectRatio:'4/3'}} />
            <div style={{padding:12,display:'grid',gap:9}}>
              <div className="skeleton-box" style={{height:15,borderRadius:6}} />
              <div className="skeleton-box" style={{height:12,width:'58%',borderRadius:6}} />
              <div className="skeleton-box" style={{height:36,borderRadius:9}} />
            </div></div>
        ))}</div>
      ) : filtered.length===0 ? (
        <section className="empty">
          <div className="empty-icon">{search?'⌕':tab==='favorite'?'☆':'✦'}</div>
          <h3>{search?'No result found':tab==='favorite'?'No favorites yet':'No prompts yet'}</h3>
          <p>{search?'No prompt matches "'+search+'".':tab==='favorite'?'Tap star on any card to save it here.':'Save your first prompt with result images.'}</p>
          {search ? <button className="btn" onClick={()=>setSearch('')}>Clear Search</button>
                  : <button className="btn btn-primary" onClick={startAdd}>+ Add Prompt</button>}
        </section>
      ) : (
        <section className="grid">
          {filtered.map((p,index)=>{
            const images = getImages(p);
            return (
              <article className="card" key={p.id} style={{animationDelay:(index%12)*30+'ms'}}>
                <div className="card-media" onClick={()=>openCard(p)}>
                  {images[0] ? <img src={images[0]} alt={p.title} loading="lazy" /> : (
                    <div className="card-placeholder">
                      <div className="card-placeholder-icon">{typeIcon[p.type]||'✦'}</div>
                      <p>{p.prompt_text}</p>
                    </div>
                  )}
                  <span className={'badge badge-'+p.type}>{typeIcon[p.type]} {p.type}</span>
                  {images.length>1 && <span className="badge badge-count">+{images.length-1} more</span>}
                  <button className={'star-btn '+(p.is_favorite?'fav':'')} onClick={e=>{e.stopPropagation();toggleFavorite(p);}}>
                    {p.is_favorite?'★':'☆'}
                  </button>
                </div>
                <div className="card-body">
                  <div className="card-title" title={p.title}>{p.title}</div>
                  <div className="card-meta">{p.tool||'No tool'}</div>
                  <div className="card-preview">{p.prompt_text}</div>
                  <div className="tag-row">
                    {(p.tags||[]).slice(0,2).map(tag=><span className="tag" key={tag}>{tag}</span>)}
                    {(p.tags||[]).length>2 && <span className="tag">+{p.tags.length-2}</span>}
                  </div>
                  <div className="card-actions">
                    <button className={'btn '+(copiedId===p.id?'btn-copied':'')} onClick={()=>copyPrompt(p)}>
                      {copiedId===p.id?'Copied ✓':'Copy'}
                    </button>
                    <button className="btn" title="Edit" onClick={()=>startEdit(p)}>✎</button>
                    <button className="btn" title="Duplicate" onClick={()=>duplicatePrompt(p)}>⧉</button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {selected && !editing && (
        <div className="overlay" onClick={()=>setSelected(null)}>
          <section className="modal" onClick={e=>e.stopPropagation()}>
            <div className="sheet-handle" />
            <div className="modal-grid">
              <div className="gallery">
                {getImages(selected)[activeImage] ? (
                  <div className="gallery-main-wrap" onClick={()=>setZoom(true)}>
                    <img className="gallery-main" src={getImages(selected)[activeImage]} alt={selected.title} />
                    <span className="zoom-hint">🔍 Tap to zoom</span>
                  </div>
                ) : <div className="gallery-placeholder">{typeIcon[selected.type]||'✦'}</div>}
                {getImages(selected).length>1 && (
                  <div className="thumbs">
                    {getImages(selected).map((url,i)=>(
                      <img key={url} src={url} alt="" onClick={()=>setActiveImage(i)} className={'thumb '+(activeImage===i?'active':'')} />
                    ))}
                  </div>
                )}
              </div>
              <div className="detail">
                <div className="detail-head">
                  <h2 className="detail-title">{selected.title}</h2>
                  <button className="btn btn-icon" onClick={()=>setSelected(null)}>×</button>
                </div>
                <div className="meta-grid">
                  <span className="tag">{typeIcon[selected.type]} {selected.type}</span>
                  {selected.tool && <span className="tag">{selected.tool}</span>}
                  {(selected.tags||[]).map(tag=><span className="tag" key={tag}>{tag}</span>)}
                  {selected.created_at && <span className="tag">{new Date(selected.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span>}
                </div>
                <div className="prompt-box">
                  <div className="prompt-head"><span>PROMPT</span>
                    <button className="btn" style={{minHeight:32,padding:'0 11px',fontSize:12,boxShadow:'2px 2px 0 #111'}} onClick={()=>copyPrompt(selected)}>
                      {copiedId===selected.id?'Copied ✓':'Copy'}
                    </button>
                  </div>
                  <p className="prompt-text">{selected.prompt_text}</p>
                </div>
                {safeHref(selected.video_url) && <a href={safeHref(selected.video_url)} target="_blank" rel="noopener noreferrer">Open video ↗</a>}
                <div className="detail-actions">
                  <button className={'btn btn-primary '+(copiedId===selected.id?'btn-copied':'')} onClick={()=>copyPrompt(selected)}>
                    {copiedId===selected.id?'Copied ✓':'Copy Prompt'}
                  </button>
                  <button className="btn" onClick={()=>toggleFavorite(selected)}>{selected.is_favorite?'★ Favorited':'☆ Favorite'}</button>
                  <button className="btn" onClick={()=>startEdit(selected)}>✎ Edit</button>
                  <button className="btn" onClick={()=>duplicatePrompt(selected)}>⧉ Duplicate</button>
                  <button className="btn btn-danger" onClick={()=>setConfirmDelete(selected)}>Delete</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {zoom && selected && getImages(selected)[activeImage] && (
        <div className="zoom-overlay" onClick={()=>setZoom(false)}>
          <img className="zoom-img" src={getImages(selected)[activeImage]} alt={selected.title} onClick={e=>e.stopPropagation()} />
          <button className="zoom-close" onClick={()=>setZoom(false)}>×</button>
          {getImages(selected).length>1 && (<>
            <button className="zoom-nav zoom-prev" onClick={e=>{e.stopPropagation();zoomStep(-1);}}>‹</button>
            <button className="zoom-nav zoom-next" onClick={e=>{e.stopPropagation();zoomStep(1);}}>›</button>
            <div className="zoom-count">{activeImage+1} / {getImages(selected).length}</div>
          </>)}
        </div>
      )}

      {(showAdd || editing) && formPanel}

      {confirmDelete && (
        <div className="overlay" onClick={()=>{if(!deleting)setConfirmDelete(null);}}>
          <section className="confirm" onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:32,marginBottom:10}}>🗑</div>
            <h3>Delete this prompt?</h3>
            <p><b style={{color:'#111'}}>{confirmDelete.title}</b> and its images will be permanently deleted.</p>
            <div style={{display:'flex',gap:9,marginTop:20}}>
              <button className="btn" style={{flex:1}} disabled={deleting} onClick={()=>setConfirmDelete(null)}>Cancel</button>
              <button className="btn btn-danger-solid" style={{flex:1}} disabled={deleting} onClick={doDelete}>{deleting?'Deleting...':'Delete'}</button>
            </div>
          </section>
        </div>
      )}

      <button className="fab" onClick={startAdd} title="Add Prompt">+</button>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
