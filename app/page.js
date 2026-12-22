'use client';
import { useEffect, useState } from 'react';

const emptyForm = { type:'image', title:'', prompt_text:'', tool:'Gemini', tags:'', rating:5, video_url:'', is_favorite:false };

export default function Home() {
  const [passcode, setPasscode] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [prompts, setPrompts] = useState([]);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [copiedId, setCopiedId] = useState('');

  const headers = () => ({ 'x-vault-passcode': sessionStorage.getItem('passcode') || '' });
  const getImages = (p) => p.image_urls?.length ? p.image_urls : (p.result_image_url ? [p.result_image_url] : []);

  async function load() {
    try {
      const res = await fetch('/api/prompts', { headers: headers() });
      const text = await res.text();
      const data = JSON.parse(text);
      if (!res.ok) { setMsg('Error ' + res.status + ': ' + (data.error || text)); setUnlocked(false); return; }
      setPrompts(data); setMsg(''); setUnlocked(true);
    } catch (err) { setMsg('Failed: ' + err.message); setUnlocked(false); }
  }

  useEffect(() => { if (sessionStorage.getItem('passcode')) load(); }, []);
  function unlock(e) { e.preventDefault(); sessionStorage.setItem('passcode', passcode); load(); }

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
      if (existingImages.length + files.length > 5) { setMsg('Maximum 5 images per card'); return; }
      setMsg(editing ? 'Updating...' : 'Saving...');
      const uploaded = await uploadFiles(files);
      const image_urls = [...existingImages, ...uploaded].slice(0,5);
      const url = editing ? '/api/prompts/' + selected.id : '/api/prompts';
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers:{ ...headers(), 'Content-Type':'application/json' },
        body: JSON.stringify({ ...form, rating:Number(form.rating), tags: form.tags.split(',').map(t=>t.trim()).filter(Boolean), image_urls })
      });
      const data = await res.json();
      if (!res.ok) { setMsg(data.error); return; }
      setMsg(editing ? 'Updated' : 'Saved');
      setForm(emptyForm); setFiles([]); setExistingImages([]);
      setShowAdd(false); setEditing(false); setSelected(data); load();
    } catch (err) { setMsg(err.message); }
  }

  function startEdit(p) {
    setSelected(p); setEditing(true); setShowAdd(false);
    setForm({ type:p.type, title:p.title, prompt_text:p.prompt_text, tool:p.tool||'', tags:(p.tags||[]).join(', '), rating:p.rating||5, video_url:p.video_url||'', is_favorite:!!p.is_favorite });
    setExistingImages(getImages(p)); setFiles([]);
    window.scrollTo({top:0, behavior:'smooth'});
  }

  function startAdd() {
    setEditing(false); setSelected(null); setForm(emptyForm); setExistingImages([]); setFiles([]); setShowAdd(!showAdd);
  }

  async function remove(id) {
    if (!confirm('Delete this prompt and its images?')) return;
    await fetch('/api/prompts/' + id, { method:'DELETE', headers: headers() });
    if (selected?.id === id) setSelected(null);
    load();
  }

  async function toggleFavorite(p) {
    const updated = { ...p, is_favorite: !p.is_favorite, image_urls: getImages(p) };
    setPrompts(prompts.map(x => x.id === p.id ? updated : x));
    if (selected?.id === p.id) setSelected(updated);
    await fetch('/api/prompts/' + p.id, {
      method:'PUT',
      headers:{ ...headers(), 'Content-Type':'application/json' },
      body: JSON.stringify(updated)
    });
  }

  function copyPrompt(p) {
    navigator.clipboard.writeText(p.prompt_text);
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(''), 1500);
  }

  function exportBackup() {
    const backup = { exported_at: new Date().toISOString(), total: prompts.length, prompts };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prompt-vault-backup-' + new Date().toISOString().slice(0,10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  const promptForm = (
    <form onSubmit={save} style={{display:'grid', gap:10, background:'#17171d', padding:16, borderRadius:16, margin:'16px 0'}}>
      <h2 style={{margin:0}}>{editing ? 'Edit Prompt' : 'Add Prompt'}</h2>
      <select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
        <option value="image">Image</option><option value="video">Video</option>
        <option value="chat">Chat</option><option value="other">Other</option>
      </select>
      <input required placeholder="Title" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} />
      <textarea required rows="6" placeholder="Paste prompt here" value={form.prompt_text} onChange={e=>setForm({...form,prompt_text:e.target.value})} />
      <input placeholder="Tool: Gemini / Veo / ChatGPT" value={form.tool} onChange={e=>setForm({...form,tool:e.target.value})} />
      <input placeholder="Tags: product, studio, instagram" value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})} />
      <input placeholder="Video link optional" value={form.video_url} onChange={e=>setForm({...form,video_url:e.target.value})} />
      <label style={{display:'flex', gap:8, alignItems:'center'}}>
        <input type="checkbox" style={{width:'auto'}} checked={form.is_favorite} onChange={e=>setForm({...form,is_favorite:e.target.checked})} />
        Favorite ★
      </label>
      {existingImages.length > 0 && (
        <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
          {existingImages.map((url,i) => (
            <div key={url} style={{position:'relative'}}>
              <img src={url} style={{width:90, height:90, objectFit:'cover', borderRadius:10}} />
              <button type="button" onClick={()=>setExistingImages(existingImages.filter((_,x)=>x!==i))}
                style={{position:'absolute', top:4, right:4, padding:'2px 8px', minHeight:32}}>x</button>
            </div>
          ))}
        </div>
      )}
      <label>Images, total maximum 5. Selected: {existingImages.length + files.length}/5
        <input type="file" accept="image/*" multiple onChange={e=>setFiles(Array.from(e.target.files).slice(0,5))} />
      </label>
      <button>{editing ? 'Update Prompt' : 'Save Prompt'}</button>
      <button type="button" onClick={()=>{setShowAdd(false); setEditing(false);}} style={{background:'#333', color:'#fff'}}>Cancel</button>
      <p>{msg}</p>
    </form>
  );

  if (!unlocked) return (
    <main style={{maxWidth:380, margin:'60px auto', padding:20}}>
      <h1>My Prompt Vault</h1>
      <form onSubmit={unlock} style={{display:'grid', gap:12}}>
        <input type="password" placeholder="Secret passcode" value={passcode} onChange={e=>setPasscode(e.target.value)} />
        <button>Unlock</button><p>{msg}</p>
      </form>
    </main>
  );

  const filtered = prompts.filter(p =>
    (tab==='all' || (tab==='favorite' ? p.is_favorite : p.type===tab)) &&
    (p.title + p.prompt_text + (p.tags||[]).join(' ') + (p.tool||'')).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main style={{maxWidth:1100, margin:'0 auto', padding:16}}>
      <div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap'}}>
        <h1 style={{margin:'8px 0'}}>My Prompt Vault</h1>
        <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
          <button onClick={exportBackup} style={{background:'#333', color:'#fff'}}>Backup</button>
          <button onClick={startAdd}>+ Add</button>
        </div>
      </div>

      <div style={{display:'flex', gap:8, flexWrap:'wrap', margin:'12px 0', overflowX:'auto'}}>
        {['all','favorite','image','video','chat','other'].map(t => (
          <button key={t} onClick={()=>setTab(t)} style={{opacity: tab===t ? 1 : 0.5, whiteSpace:'nowrap'}}>
            {t==='favorite' ? '★ Favorites' : t}
          </button>
        ))}
      </div>
      <input placeholder="Search title, tag, tool..." value={search} onChange={e=>setSearch(e.target.value)} />
      {msg && <p>{msg}</p>}
      {showAdd && promptForm}

      {selected && !editing && (
        <section style={{background:'#17171d', borderRadius:18, padding:16, margin:'18px 0', display:'grid', gap:14}}>
          <div style={{display:'flex', justifyContent:'space-between', gap:12}}>
            <h2 style={{margin:0}}>{selected.is_favorite ? '★ ' : ''}{selected.title}</h2>
            <button onClick={()=>setSelected(null)} style={{background:'#333', color:'#fff'}}>Close</button>
          </div>
          <small>{selected.type} • {selected.tool} • {(selected.tags||[]).join(', ')}</small>
          {getImages(selected).length > 0 && (
            <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:10}}>
              {getImages(selected).map(url => <img key={url} src={url} style={{width:'100%', height:230, objectFit:'cover', borderRadius:14}} />)}
            </div>
          )}
          <div style={{background:'#fff3c4', color:'#111', border:'2px solid #ffd43b', borderRadius:14, padding:16}}>
            <b>Prompt</b>
            <p style={{whiteSpace:'pre-wrap', lineHeight:1.6}}>{selected.prompt_text}</p>
          </div>
          {selected.video_url && <a href={selected.video_url} target="_blank" style={{color:'#8ab4ff'}}>Open video</a>}
          <div style={{display:'flex', gap:8, flexWrap:'wrap'}}>
            <button onClick={()=>copyPrompt(selected)}>{copiedId===selected.id ? 'Copied' : 'Copy Prompt'}</button>
            <button onClick={()=>toggleFavorite(selected)}>{selected.is_favorite ? '★ Favorited' : '☆ Favorite'}</button>
            <button onClick={()=>startEdit(selected)}>Edit</button>
            <button onClick={()=>remove(selected.id)} style={{background:'#5a1f1f', color:'#fff'}}>Delete</button>
          </div>
        </section>
      )}
      {editing && promptForm}

      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:12, marginTop:18}}>
        {filtered.map(p => (
          <article key={p.id} style={{background:'#17171d', borderRadius:16, overflow:'hidden'}}>
            <div onClick={()=>{setSelected(p); setEditing(false); window.scrollTo({top:0, behavior:'smooth'});}} style={{cursor:'pointer', position:'relative'}}>
              {getImages(p)[0]
                ? <img src={getImages(p)[0]} style={{width:'100%', height:170, objectFit:'cover', display:'block'}} />
                : <div style={{height:110, display:'grid', placeItems:'center', background:'#22222b', fontSize:32}}>{p.type==='video' ? '▶' : p.type==='chat' ? '💬' : '✦'}</div>}
              <span style={{position:'absolute', top:8, left:8, background:'rgba(0,0,0,.7)', padding:'4px 8px', borderRadius:20, fontSize:12}}>{p.type}</span>
              {getImages(p).length > 1 && <span style={{position:'absolute', top:8, right:8, background:'rgba(0,0,0,.7)', padding:'4px 8px', borderRadius:20, fontSize:12}}>{getImages(p).length} images</span>}
            </div>
            <div style={{padding:12, display:'grid', gap:8}}>
              <b style={{lineHeight:1.3}}>{p.title}</b>
              <small style={{opacity:.75}}>{p.tool} {(p.tags||[]).length ? '• ' + p.tags.join(', ') : ''}</small>
              <div style={{display:'grid', gridTemplateColumns:'1fr 44px 44px', gap:6}}>
                <button onClick={()=>copyPrompt(p)} style={{padding:'10px 6px'}}>{copiedId===p.id ? 'Copied' : 'Copy'}</button>
                <button onClick={()=>toggleFavorite(p)} title="Favorite" style={{padding:'10px 0', background:p.is_favorite ? '#ffd43b' : '#333', color:p.is_favorite ? '#000' : '#fff'}}>{p.is_favorite ? '★' : '☆'}</button>
                <button onClick={()=>remove(p.id)} title="Delete" style={{padding:'10px 0', background:'#5a1f1f', color:'#fff'}}>🗑</button>
              </div>
            </div>
          </article>
        ))}
      </div>
      {filtered.length===0 && <p>{tab==='favorite' ? 'No favorites yet. Tap ☆ on any card.' : 'No prompts yet. Click + Add.'}</p>}
    </main>
  );
}
