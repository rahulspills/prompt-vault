'use client';
import { useEffect, useState } from 'react';

export default function Home() {
  const [passcode, setPasscode] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [prompts, setPrompts] = useState([]);
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [form, setForm] = useState({ type:'image', title:'', prompt_text:'', tool:'Gemini', tags:'', rating:5, video_url:'' });
  const [file, setFile] = useState(null);

  const headers = () => ({ 'x-vault-passcode': sessionStorage.getItem('passcode') || '' });

  async function load() {
    try {
      setMsg('Checking...');
      const res = await fetch('/api/prompts', { headers: headers() });
      const text = await res.text();
      setMsg('Error ' + res.status + ': ' + text.slice(0, 200));
      const data = JSON.parse(text);
      if (!res.ok) { setUnlocked(false); return; }
      setPrompts(data);
      setMsg('');
      setUnlocked(true);
    } catch (err) {
      setMsg('Failed: ' + err.message);
      setUnlocked(false);
    }
  }

  useEffect(() => { if (sessionStorage.getItem('passcode')) load(); }, []);

  async function unlock(e) {
    e.preventDefault();
    sessionStorage.setItem('passcode', passcode);
    load();
  }

  async function save(e) {
    e.preventDefault();
    setMsg('Saving...');
    let imageUrl = null;
    if (file) {
      const fd = new FormData();
      fd.append('file', file);
      const up = await fetch('/api/upload', { method:'POST', headers: headers(), body: fd });
      const upData = await up.json();
      if (!up.ok) { setMsg(upData.error); return; }
      imageUrl = upData.url;
    }
    const res = await fetch('/api/prompts', {
      method:'POST',
      headers:{ ...headers(), 'Content-Type':'application/json' },
      body: JSON.stringify({ ...form, rating:Number(form.rating), tags: form.tags.split(',').map(t=>t.trim()).filter(Boolean), result_image_url:imageUrl })
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error); return; }
    setMsg('Saved');
    setForm({ type:'image', title:'', prompt_text:'', tool:'Gemini', tags:'', rating:5, video_url:'' });
    setFile(null);
    load();
  }

  async function remove(id) {
    if (!confirm('Delete this prompt?')) return;
    await fetch('/api/prompts/' + id, { method:'DELETE', headers: headers() });
    load();
  }

  if (!unlocked) return (
    <main style={{maxWidth:380, margin:'80px auto', padding:20}}>
      <h1>My Prompt Vault</h1>
      <form onSubmit={unlock} style={{display:'grid', gap:12}}>
        <input type="password" placeholder="Secret passcode" value={passcode} onChange={e=>setPasscode(e.target.value)} />
        <button>Unlock</button>
        <p>{msg}</p>
      </form>
    </main>
  );

  const filtered = prompts.filter(p =>
    (tab==='all' || p.type===tab) &&
    (p.title + p.prompt_text + (p.tags||[]).join(' ') + (p.tool||'')).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <main style={{maxWidth:1100, margin:'0 auto', padding:20}}>
      <h1>My Prompt Vault</h1>

      <div style={{display:'flex', gap:8, flexWrap:'wrap', margin:'16px 0'}}>
        {['all','image','video','chat','other'].map(t => (
          <button key={t} onClick={()=>setTab(t)} style={{opacity: tab===t ? 1 : 0.5}}>{t}</button>
        ))}
      </div>

      <input placeholder="Search title, tag, tool..." value={search} onChange={e=>setSearch(e.target.value)} />

      <form onSubmit={save} style={{display:'grid', gap:10, background:'#17171d', padding:16, borderRadius:16, margin:'20px 0'}}>
        <h2 style={{margin:0}}>Add Prompt</h2>
        <select value={form.type} onChange={e=>setForm({...form,type:e.target.value})}>
          <option value="image">Image</option><option value="video">Video</option>
          <option value="chat">Chat</option><option value="other">Other</option>
        </select>
        <input required placeholder="Title: Product - Premium Studio" value={form.title} onChange={e=>setForm({...form,title:e.target.value})} />
        <textarea required rows="5" placeholder="Paste prompt here" value={form.prompt_text} onChange={e=>setForm({...form,prompt_text:e.target.value})} />
        <input placeholder="Tool: Gemini / Veo / ChatGPT" value={form.tool} onChange={e=>setForm({...form,tool:e.target.value})} />
        <input placeholder="Tags comma separated: product, studio, instagram" value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})} />
        <input placeholder="Video link (only for video, optional)" value={form.video_url} onChange={e=>setForm({...form,video_url:e.target.value})} />
        <label>Result image <input type="file" accept="image/*" onChange={e=>setFile(e.target.files[0])} /></label>
        <button>Save Prompt</button>
        <p>{msg}</p>
      </form>

      <div style={{display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(240px,1fr))', gap:16}}>
        {filtered.map(p => (
          <article key={p.id} style={{background:'#17171d', borderRadius:16, overflow:'hidden'}}>
            {p.result_image_url && <img src={p.result_image_url} style={{width:'100%', height:220, objectFit:'cover'}} />}
            <div style={{padding:14, display:'grid', gap:8}}>
              <b>{p.title}</b>
              <small>{p.type} • {p.tool} • {(p.tags||[]).join(', ')}</small>
              <p style={{whiteSpace:'pre-wrap', fontSize:14}}>{p.prompt_text}</p>
              {p.video_url && <a href={p.video_url} target="_blank" style={{color:'#8ab4ff'}}>Open video</a>}
              <button onClick={()=>navigator.clipboard.writeText(p.prompt_text)}>Copy Prompt</button>
              <button onClick={()=>remove(p.id)} style={{background:'#333', color:'#fff'}}>Delete</button>
            </div>
          </article>
        ))}
      </div>
      {filtered.length===0 && <p>No prompts yet. Add your first one above.</p>}
    </main>
  );
}
