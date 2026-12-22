'use client';
import { useEffect, useRef, useState } from 'react';

const emptyForm = { type:'image', title:'', prompt_text:'', tool:'Gemini', tags:'', rating:5, video_url:'', is_favorite:false };

export default function Home() {
  const [passcode, setPasscode] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [prompts, setPrompts] = useState([]);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [toast, setToast] = useState('');
  const [shake, setShake] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState(null);
  const [activeImage, setActiveImage] = useState(0);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const searchRef = useRef(null);
  const toastTimer = useRef(null);

  const headers = () => ({ 'x-vault-passcode': sessionStorage.getItem('passcode') || '' });
  const getImages = (p) => p?.image_urls?.length ? p.image_urls : (p?.result_image_url ? [p.result_image_url] : []);

  function showToast(text) {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }

  async function load(showSkeleton = false) {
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
      setPrompts(data); setMsg(''); setUnlocked(true);
    } catch (err) {
      setMsg('Failed: ' + err.message); setUnlocked(false);
    } finally { setLoading(false); }
  }

  useEffect(() => {
    if (sessionStorage.getItem('passcode')) load(true);
  }, []);

  useEffect(() => {
    function onKey(e) {
      const typing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
      if (e.key === 'Escape') {
        setSelected(null); setShowAdd(false); setEditing(false); setConfirmDelete(null);
      }
      if (!unlocked || typing) return;
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key.toLowerCase() === 'n') { e.preventDefault(); startAdd(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [unlocked]);

  function unlock(e) {
    e.preventDefault();
    sessionStorage.setItem('passcode', passcode);
    load(true);
  }

  async function uploadFiles(fileList) {
    const urls = [];
    for (const file of fileList) {
      const fd = new FormData(); fd.append('file', file);
      const up = await fetch('/api/upload', { method:'POST', headers: headers(), body: fd });
      const data = await up.json();
      if (!up.ok) throw new Error(data.error);
      urls.push(data.url);
    }
    return urls;
  }

  async function save(e) {
    e.preventDefault();
    try {
      if (existingImages.length + files.length > 5) { showToast('Maximum 5 images per card'); return; }
      setMsg(editing ? 'Updating...' : 'Saving...');
      const uploaded = await uploadFiles(files);
      const image_urls = [...existingImages, ...uploaded].slice(0,5);
      const url = editing ? '/api/prompts/' + selected.id : '/api/prompts';
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers:{ ...headers(), 'Content-Type':'application/json' },
        body: JSON.stringify({
          ...form, rating:Number(form.rating),
          tags: form.tags.split(',').map(t=>t.trim()).filter(Boolean),
          image_urls
        })
      });
      const data = await res.json();
      if (!res.ok) { setMsg(data.error); return; }
      setMsg(''); setForm(emptyForm); setFiles([]); setExistingImages([]);
      setShowAdd(false); setEditing(false); setSelected(data); setActiveImage(0);
      showToast(editing ? 'Prompt updated' : 'Prompt saved');
      load();
    } catch (err) { setMsg(err.message); }
  }

  function startEdit(p) {
    setSelected(p); setEditing(true); setShowAdd(false);
    setForm({
      type:p.type, title:p.title, prompt_text:p.prompt_text, tool:p.tool||'',
      tags:(p.tags||[]).join(', '), rating:p.rating||5,
      video_url:p.video_url||'', is_favorite:!!p.is_favorite
    });
    setExistingImages(getImages(p)); setFiles([]); setMsg('');
  }

  function startAdd() {
    setEditing(false); setForm(emptyForm); setExistingImages([]); setFiles([]); setMsg('');
    setShowAdd(true);
  }

  async function doDelete() {
    const p = confirmDelete;
    if (!p) return;
    await fetch('/api/prompts/' + p.id, { method:'DELETE', headers: headers() });
    setConfirmDelete(null);
    if (selected?.id === p.id) setSelected(null);
    showToast('Prompt deleted');
    load();
  }

  async function toggleFavorite(p) {
    const updated = { ...p, is_favorite: !p.is_favorite, image_urls: getImages(p) };
    setPrompts(prev => prev.map(x => x.id === p.id ? updated : x));
    if (selected?.id === p.id) setSelected(updated);
    showToast(updated.is_favorite ? 'Added to favorites' : 'Removed from favorites');
    await fetch('/api/prompts/' + p.id, {
      method:'PUT',
      headers:{ ...headers(), 'Content-Type':'application/json' },
      body: JSON.stringify(updated)
    });
  }

  async function copyPrompt(p) {
    await navigator.clipboard.writeText(p.prompt_text);
    showToast('Copied to clipboard');
  }

  function exportBackup() {
    const backup = { exported_at:new Date().toISOString(), total:prompts.length, prompts };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prompt-vault-backup-' + new Date().toISOString().slice(0,10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded');
  }

  function openCard(p) {
    setSelected(p); setActiveImage(0); setEditing(false);
  }

  const counts = {
    all: prompts.length,
    favorite: prompts.filter(p=>p.is_favorite).length,
    image: prompts.filter(p=>p.type==='image').length,
    video: prompts.filter(p=>p.type==='video').length,
    chat: prompts.filter(p=>p.type==='chat').length,
    other: prompts.filter(p=>p.type==='other').length
  };

  const filtered = prompts.filter(p =>
    (tab==='all' || (tab==='favorite' ? p.is_favorite : p.type===tab)) &&
    (p.title + ' ' + p.prompt_text + ' ' + (p.tags||[]).join(' ') + ' ' + (p.tool||''))
      .toLowerCase().includes(search.toLowerCase())
  );

  const formPanel = (
    <div className="overlay" onClick={()=>{setShowAdd(false); setEditing(false);}}>
      <form className="drawer" onClick={e=>e.stopPropagation()} onSubmit={save}>
        <div className="detail-head">
          <div>
            <h2 className="detail-title">{editing ? 'Edit Prompt' : 'Add Prompt'}</h2>
            <p className="hint">Save prompt with result images. Maximum 5 images.</p>
          </div>
          <button type="button" className="btn btn-icon" onClick={()=>{setShowAdd(false); setEditing(false);}}>×</button>
        </div>

        <div className="form-grid" style={{marginTop:20}}>
          <div>
            <label className="label">Title</label>
            <input className="input" required placeholder="Product - Premium Studio"
              value={form.title} onChange={e=>setForm({...form,title:e.target.value})} />
          </div>

          <div className="form-row">
            <div>
              <label className="label">Type</label>
              <select className="select" value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
                <option value="image">Image</option>
                <option value="video">Video</option>
                <option value="chat">Chat</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label">Tool</label>
              <input className="input" placeholder="Gemini / Veo / ChatGPT"
                value={form.tool} onChange={e=>setForm({...form,tool:e.target.value})} />
            </div>
          </div>

          <div>
            <label className="label">Prompt</label>
            <textarea className="textarea" required rows="7" placeholder="Paste your full prompt here..."
              value={form.prompt_text} onChange={e=>setForm({...form,prompt_text:e.target.value})} />
            <p className="hint" style={{textAlign:'right',margin:'6px 0 0'}}>{form.prompt_text.length} characters</p>
          </div>

          <div>
            <label className="label">Tags</label>
            <input className="input" placeholder="product, studio, instagram"
              value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})} />
            <p className="hint">Separate tags with comma</p>
          </div>

          <div>
            <label className="label">Video link <span className="hint">optional</span></label>
            <input className="input" placeholder="Paste video link"
              value={form.video_url} onChange={e=>setForm({...form,video_url:e.target.value})} />
          </div>

          <label style={{display:'flex',gap:9,alignItems:'center',cursor:'pointer'}}>
            <input type="checkbox" checked={form.is_favorite}
              onChange={e=>setForm({...form,is_favorite:e.target.checked})} />
            Mark as favorite ★
          </label>

          <div>
            <label className="label">Result images · {existingImages.length + files.length}/5</label>
            <label className="upload-box">
              <div style={{fontSize:28,marginBottom:6}}>＋</div>
              <b>Tap to select images</b>
              <div className="hint" style={{marginTop:5}}>Select up to 5 images together</div>
              <input type="file" accept="image/*" multiple hidden
                onChange={e=>setFiles(Array.from(e.target.files).slice(0,5))} />
            </label>

            {(existingImages.length > 0 || files.length > 0) && (
              <div className="preview-grid">
                {existingImages.map((url,i)=>(
                  <div className="preview" key={url}>
                    <img src={url} alt="" />
                    <button type="button" className="preview-x"
                      onClick={()=>setExistingImages(existingImages.filter((_,x)=>x!==i))}>×</button>
                  </div>
                ))}
                {files.map((file,i)=>(
                  <div className="preview" key={file.name+i}>
                    <img src={URL.createObjectURL(file)} alt="" />
                    <button type="button" className="preview-x"
                      onClick={()=>setFiles(files.filter((_,x)=>x!==i))}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {msg && <p className="error-text">{msg}</p>}
        </div>

        <div className="sticky-actions">
          <button type="button" className="btn" onClick={()=>{setShowAdd(false); setEditing(false);}}>Cancel</button>
          <button className="btn btn-primary">{editing ? 'Update Prompt' : 'Save Prompt'}</button>
        </div>
      </form>
    </div>
  );

  if (!unlocked) return (
    <main className="lock-wrap">
      <form className={'lock-card ' + (shake ? 'shake' : '')} onSubmit={unlock}>
        <div className="lock-icon">🔒</div>
        <h1 className="lock-title">My Prompt Vault</h1>
        <p className="lock-sub">Your private prompt library.<br/>Enter passcode to continue.</p>
        <label className="label">Secret passcode</label>
        <input className="input" type="password" autoFocus placeholder="Enter passcode"
          value={passcode} onChange={e=>setPasscode(e.target.value)} />
        <button className="btn btn-primary" style={{width:'100%',marginTop:14,minHeight:48}}>
          {loading ? 'Unlocking...' : 'Unlock Vault'}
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
            <div className="logo-mark">P</div>
            <div>
              <div className="logo-name">My Prompt Vault</div>
              <div className="logo-sub">{prompts.length} saved prompts</div>
            </div>
          </div>

          <div className="search-wrap">
            <span className="search-icon">⌕</span>
            <input ref={searchRef} className="input" placeholder="Search prompts, tags, tools..."
              value={search} onChange={e=>setSearch(e.target.value)} />
            <span className="kbd">/</span>
          </div>

          <div className="header-actions">
            <button className="btn" onClick={exportBackup}>Backup</button>
            <button className="btn btn-primary" onClick={startAdd}>+ Add Prompt</button>
          </div>
        </div>
      </header>

      <nav className="pills">
        {[
          ['all','All'],['favorite','★ Favorites'],['image','Image'],
          ['video','Video'],['chat','Chat'],['other','Other']
        ].map(([key,label])=>(
          <button key={key} className={'pill ' + (tab===key ? 'active' : '')} onClick={()=>setTab(key)}>
            {label}<span className="pill-count">{counts[key]}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="grid">
          {[1,2,3,4,5,6].map(i=>(
            <div className="skeleton" key={i}>
              <div className="skeleton-box" style={{height:190}} />
              <div style={{padding:14,display:'grid',gap:10}}>
                <div className="skeleton-box" style={{height:16,borderRadius:6}} />
                <div className="skeleton-box" style={{height:13,width:'60%',borderRadius:6}} />
                <div className="skeleton-box" style={{height:38,borderRadius:10}} />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <section className="empty">
          <div className="empty-icon">{search ? '⌕' : tab==='favorite' ? '☆' : '✦'}</div>
          <h3>{search ? 'No result found' : tab==='favorite' ? 'No favorites yet' : 'No prompts yet'}</h3>
          <p>
            {search ? 'No prompt matches "' + search + '". Try another word.'
              : tab==='favorite' ? 'Tap star on any card to add it here.'
              : 'Save your first prompt with result image, so you never forget it.'}
          </p>
          {search
            ? <button className="btn" onClick={()=>setSearch('')}>Clear Search</button>
            : <button className="btn btn-primary" onClick={startAdd}>+ Add Prompt</button>}
        </section>
      ) : (
        <section className="grid">
          {filtered.map((p,index)=>{
            const images = getImages(p);
            return (
              <article className="card" key={p.id} style={{animationDelay:(index%12)*35+'ms'}}>
                <div className="card-media" onClick={()=>openCard(p)}>
                  {images[0]
                    ? <img src={images[0]} alt={p.title} loading="lazy" />
                    : <div className="card-placeholder">{p.type==='video' ? '▶' : p.type==='chat' ? '💬' : '✦'}</div>}
                  <span className="badge badge-left">{p.type}</span>
                  {images.length > 1 && <span className="badge badge-right">{images.length} images</span>}
                  <button className={'star-btn ' + (p.is_favorite ? 'fav' : '')}
                    onClick={e=>{e.stopPropagation(); toggleFavorite(p);}}>
                    {p.is_favorite ? '★' : '☆'}
                  </button>
                </div>

                <div className="card-body">
                  <div className="card-title" title={p.title}>{p.title}</div>
                  <div className="card-meta">{p.tool || 'No tool'}</div>
                  <div className="tag-row">
                    {(p.tags||[]).slice(0,3).map(tag=><span className="tag" key={tag}>{tag}</span>)}
                    {(p.tags||[]).length > 3 && <span className="tag">+{p.tags.length-3}</span>}
                  </div>
                  <div className="card-actions">
                    <button className="btn" onClick={()=>copyPrompt(p)}>Copy</button>
                    <button className="btn" title="Edit" onClick={()=>startEdit(p)}>✎</button>
                    <button className="btn btn-danger" title="Delete" onClick={()=>setConfirmDelete(p)}>🗑</button>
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
            <div className="modal-grid">
              <div className="gallery">
                {getImages(selected)[activeImage]
                  ? <img className="gallery-main" src={getImages(selected)[activeImage]} alt={selected.title} />
                  : <div className="gallery-placeholder">{selected.type==='video' ? '▶' : selected.type==='chat' ? '💬' : '✦'}</div>}
                {getImages(selected).length > 1 && (
                  <div className="thumbs">
                    {getImages(selected).map((url,i)=>(
                      <img key={url} src={url} alt="" onClick={()=>setActiveImage(i)}
                        className={'thumb ' + (activeImage===i ? 'active' : '')} />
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
                  <span className="tag">{selected.type}</span>
                  {selected.tool && <span className="tag">{selected.tool}</span>}
                  {(selected.tags||[]).map(tag=><span className="tag" key={tag}>{tag}</span>)}
                  {selected.created_at && (
                    <span className="tag">{new Date(selected.created_at).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}</span>
                  )}
                </div>

                <div className="prompt-box">
                  <div className="prompt-head">
                    <span>PROMPT</span>
                    <button className="btn" style={{minHeight:34,padding:'6px 11px'}} onClick={()=>copyPrompt(selected)}>Copy</button>
                  </div>
                  <p className="prompt-text">{selected.prompt_text}</p>
                </div>

                {selected.video_url && <a href={selected.video_url} target="_blank">Open video ↗</a>}

                <div className="detail-actions">
                  <button className="btn btn-primary" onClick={()=>copyPrompt(selected)}>Copy Prompt</button>
                  <button className="btn" onClick={()=>toggleFavorite(selected)}>
                    {selected.is_favorite ? '★ Favorited' : '☆ Favorite'}
                  </button>
                  <button className="btn" onClick={()=>startEdit(selected)}>Edit</button>
                  <button className="btn btn-danger" onClick={()=>setConfirmDelete(selected)}>Delete</button>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {(showAdd || editing) && formPanel}

      {confirmDelete && (
        <div className="overlay" onClick={()=>setConfirmDelete(null)}>
          <section className="confirm" onClick={e=>e.stopPropagation()}>
            <div style={{fontSize:34,marginBottom:12}}>🗑</div>
            <h3>Delete this prompt?</h3>
            <p><b style={{color:'#fff'}}>{confirmDelete.title}</b> and its images will be permanently deleted from Supabase.</p>
            <div style={{display:'flex',gap:9,marginTop:20}}>
              <button className="btn" style={{flex:1}} onClick={()=>setConfirmDelete(null)}>Cancel</button>
              <button className="btn" style={{flex:1,background:'#ff5c5c',color:'#fff',borderColor:'#ff5c5c'}} onClick={doDelete}>Delete</button>
            </div>
          </section>
        </div>
      )}

      <button className="fab" onClick={startAdd} title="Add Prompt">+</button>
      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
