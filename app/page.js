'use client';
import { useEffect, useRef, useState } from 'react';

const emptyForm = {
  type: 'image',
  title: '',
  prompt_text: '',
  tool: 'Gemini',
  tags: '',
  video_url: '',
  is_favorite: false
};

const safeHref = (url) => {
  if (!url) return '';
  return /^https?:\/\//i.test(url.trim()) ? url.trim() : '';
};

const getStoredPasscode = () =>
  sessionStorage.getItem('passcode') || localStorage.getItem('passcode') || '';

function renderHighlightedPrompt(text) {
  if (!text) return null;
  const parts = text.split(/(\[[^\]\n]+\]|\{[^}\n]+\})/g);
  return parts.map((part, i) =>
    /^(\[.+\]|\{.+\})$/.test(part)
      ? <mark className="prompt-var" key={i}>{part}</mark>
      : part
  );
}

function TypeIcon({ type, size = 15 }) {
  if (type === 'image') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <circle cx="8.5" cy="8.5" r="1.5" fill="currentColor" />
        <path d="M21 15l-5-5L5 21" />
      </svg>
    );
  }
  if (type === 'video') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="2" y="5" width="14" height="14" rx="2.5" />
        <path d="M16 10l6-3v10l-6-3z" fill="currentColor" />
      </svg>
    );
  }
  if (type === 'chat') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="M8 9h8M8 13h5" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3l2.2 6.8H21l-5.5 4 2.1 6.7L12 16.3l-5.6 4.2 2.1-6.7-5.5-4h6.8z" />
    </svg>
  );
}

export default function Home() {
  const [passcode, setPasscode] = useState('');
  const [remember, setRemember] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [prompts, setPrompts] = useState([]);
  const [tab, setTab] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [toast, setToast] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [shake, setShake] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [selected, setSelected] = useState(null);
  const [closing, setClosing] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const searchRef = useRef(null);
  const toastTimer = useRef(null);
  const copyTimer = useRef(null);
  const touchStartX = useRef(null);

  const headers = () => ({ 'x-vault-passcode': getStoredPasscode() });
  const getImages = (p) =>
    p?.image_urls?.length ? p.image_urls : (p?.result_image_url ? [p.result_image_url] : []);

  function showToast(text) {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }
function closeModal() {
  if (closing) return;
  setClosing(true);
  setTimeout(() => {
    setSelected(null);
    setShowAdd(false);
    setEditing(false);
    setClosing(false);
  }, 200);
}
  useEffect(() => {
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = '/logo.png';
  }, []);

  useEffect(() => {
    const urls = files.map((file) => ({
      key: `${file.name}-${file.size}-${file.lastModified}`,
      url: URL.createObjectURL(file)
    }));
    setFilePreviews(urls);
    return () => {
      urls.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [files]);

  useEffect(() => {
    const anyOpen = Boolean(selected || showAdd || editing || confirmDelete);
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [selected, showAdd, editing, confirmDelete]);

  async function load(showSkeleton = false, playUnlockAnim = false) {
    try {
      if (showSkeleton) setLoading(true);
      const res = await fetch('/api/prompts', { headers: headers() });
      const text = await res.text();
      const data = JSON.parse(text);
      if (!res.ok) {
        setMsg(res.status === 401 ? 'Wrong passcode. Try again.' : 'Error ' + res.status + ': ' + (data.error || text));
        sessionStorage.removeItem('passcode');
        localStorage.removeItem('passcode');
        setShake(true);
        setTimeout(() => setShake(false), 400);
        setUnlocked(false);
        return;
      }
      setPrompts(data);
      setMsg('');
      if (playUnlockAnim) {
        setUnlocking(true);
        setTimeout(() => {
          setUnlocking(false);
          setUnlocked(true);
        }, 850);
      } else {
        setUnlocked(true);
      }
    } catch (err) {
      setMsg('Failed: ' + err.message);
      setUnlocked(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (getStoredPasscode()) load(true, false);
    return () => {
      clearTimeout(toastTimer.current);
      clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    function onKey(e) {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if (e.key === 'Escape') {
        setSelected(null);
        setShowAdd(false);
        setEditing(false);
        setConfirmDelete(null);
      }
      if (!unlocked || typing) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        startAdd();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [unlocked]);

  function unlock(e) {
    e.preventDefault();
    sessionStorage.setItem('passcode', passcode);
    if (remember) {
      localStorage.setItem('passcode', passcode);
    } else {
      localStorage.removeItem('passcode');
    }
    load(true, true);
  }

  function lockVault() {
    sessionStorage.removeItem('passcode');
    localStorage.removeItem('passcode');
    setUnlocked(false);
    setPasscode('');
    setPrompts([]);
    setSelected(null);
    setShowAdd(false);
    setEditing(false);
    showToast('Vault locked');
  }

  function handleSelectFiles(e) {
    const picked = Array.from(e.target.files || []);
    const remaining = Math.max(0, 5 - existingImages.length - files.length);
    if (remaining <= 0) {
      showToast('Maximum 5 images reached');
    } else {
      const next = picked.slice(0, remaining);
      setFiles((prev) => [...prev, ...next]);
      if (picked.length > remaining) {
        showToast(`Added ${next.length} image(s) (max 5)`);
      }
    }
    e.target.value = '';
  }

  async function uploadFiles(fileList) {
    const urls = [];
    for (const file of fileList) {
      const fd = new FormData();
      fd.append('file', file);
      const up = await fetch('/api/upload', { method: 'POST', headers: headers(), body: fd });
      const data = await up.json();
      if (!up.ok) throw new Error(data.error || 'Image upload failed');
      urls.push(data.url);
    }
    return urls;
  }

  async function save(e) {
    e.preventDefault();
    if (saving) return;
    try {
      if (existingImages.length + files.length > 5) {
        showToast('Maximum 5 images per card');
        return;
      }
      setSaving(true);
      setMsg(editing ? 'Updating...' : 'Saving...');
      const uploaded = await uploadFiles(files);
      const image_urls = [...existingImages, ...uploaded].slice(0, 5);
      const url = editing ? '/api/prompts/' + selected.id : '/api/prompts';
      const res = await fetch(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          rating: 5,
          tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
          image_urls
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error || 'Failed to save prompt');
        return;
      }
      setMsg('');
      setForm(emptyForm);
      setFiles([]);
      setExistingImages([]);
      setShowAdd(false);
      setEditing(false);
      setSelected(data);
      setActiveImage(0);
      showToast(editing ? 'Prompt updated' : 'Prompt saved');
      load();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(p) {
    setSelected(p);
    setEditing(true);
    setShowAdd(false);
    setForm({
      type: p.type,
      title: p.title,
      prompt_text: p.prompt_text,
      tool: p.tool || '',
      tags: (p.tags || []).join(', '),
      video_url: p.video_url || '',
      is_favorite: !!p.is_favorite
    });
    setExistingImages(getImages(p));
    setFiles([]);
    setMsg('');
  }

  function startTemplate(p) {
    setSelected(null);
    setEditing(false);
    setForm({
      type: p.type || 'image',
      title: (p.title || '') + ' (copy)',
      prompt_text: p.prompt_text || '',
      tool: p.tool || '',
      tags: (p.tags || []).join(', '),
      video_url: '',
      is_favorite: false
    });
    setExistingImages([]);
    setFiles([]);
    setMsg('');
    setShowAdd(true);
  }

  function startAdd() {
    setEditing(false);
    setForm(emptyForm);
    setExistingImages([]);
    setFiles([]);
    setMsg('');
    setShowAdd(true);
  }

  function openRandom() {
    if (!prompts.length) {
      showToast('No prompts yet');
      return;
    }
    const pool = filtered.length ? filtered : prompts;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    openCard(pick);
  }

  async function doDelete() {
    const p = confirmDelete;
    if (!p || deleting) return;
    try {
      setDeleting(true);
      const res = await fetch('/api/prompts/' + p.id, { method: 'DELETE', headers: headers() });
      if (!res.ok) {
        showToast('Delete failed. Try again.');
        return;
      }
      setConfirmDelete(null);
      if (selected?.id === p.id) setSelected(null);
      showToast('Prompt deleted');
      load();
    } catch {
      showToast('Network error while deleting');
    } finally {
      setDeleting(false);
    }
  }

  async function toggleFavorite(p) {
    const prevPrompts = prompts;
    const updated = { ...p, is_favorite: !p.is_favorite, image_urls: getImages(p) };
    setPrompts((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    if (selected?.id === p.id) setSelected(updated);
    try {
      const res = await fetch('/api/prompts/' + p.id, {
        method: 'PUT',
        headers: { ...headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      if (!res.ok) throw new Error('Update failed');
      showToast(updated.is_favorite ? 'Added to favorites ★' : 'Removed from favorites');
    } catch {
      setPrompts(prevPrompts);
      if (selected?.id === p.id) setSelected(p);
      showToast('Could not update favorite');
    }
  }

  async function copyPrompt(p) {
    try {
      await navigator.clipboard.writeText(p.prompt_text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = p.prompt_text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedId(p.id);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedId(null), 1500);
    showToast('Copied to clipboard');
  }

  function exportBackup() {
    const backup = { exported_at: new Date().toISOString(), total: prompts.length, prompts };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prompt-vault-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup downloaded');
  }

  function openCard(p) {
    setSelected(p);
    setActiveImage(0);
    setEditing(false);
  }

  function onGalleryTouchStart(e) {
    touchStartX.current = e.touches[0].clientX;
  }

  function onGalleryTouchEnd(e, total) {
    if (touchStartX.current === null || total <= 1) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 45) {
      setActiveImage((prev) => (diff > 0 ? (prev + 1) % total : (prev - 1 + total) % total));
    }
    touchStartX.current = null;
  }

  const counts = {
    all: prompts.length,
    favorite: prompts.filter((p) => p.is_favorite).length,
    image: prompts.filter((p) => p.type === 'image').length,
    video: prompts.filter((p) => p.type === 'video').length,
    chat: prompts.filter((p) => p.type === 'chat').length,
    other: prompts.filter((p) => p.type === 'other').length
  };

  const filtered = prompts
    .filter(
      (p) =>
        (tab === 'all' || (tab === 'favorite' ? p.is_favorite : p.type === tab)) &&
        (p.title + ' ' + p.prompt_text + ' ' + (p.tags || []).join(' ') + ' ' + (p.tool || ''))
          .toLowerCase()
          .includes(search.toLowerCase())
    )
    .sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.created_at || 0) - new Date(b.created_at || 0);
      if (sortBy === 'az') return (a.title || '').localeCompare(b.title || '');
      if (sortBy === 'favorites') return Number(b.is_favorite) - Number(a.is_favorite);
      return new Date(b.created_at || 0) - new Date(a.created_at || 0);
    });

  const formPanel = (
  <div className={'overlay' + (closing ? ' closing' : '')} onClick={() => { if (!saving) closeModal(); }}>
  <form className={'drawer' + (closing ? ' closing' : '')} onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <div className="sheet-handle" />
        <div className="drawer-header">
          <div className="detail-head">
            <div>
              <h2 className="detail-title">{editing ? 'Edit Prompt' : 'Add Prompt'}</h2>
              <p className="hint" style={{ marginTop: 3, color: '#222' }}>Save prompt with up to 5 result images.</p>
            </div>
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Close form"
              disabled={saving}
              onClick={closeModal}
            >
              ×
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <div className="form-grid">
            <div>
              <label className="label">Title</label>
              <input
                className="input"
                required
                placeholder="Product - Premium Studio"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>

            <div className="form-row">
              <div>
                <label className="label">Type</label>
                <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="image">Image</option>
                  <option value="video">Video</option>
                  <option value="chat">Chat</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="label">Tool</label>
                <input
                  className="input"
                  placeholder="Gemini / Veo / ChatGPT"
                  value={form.tool}
                  onChange={(e) => setForm({ ...form, tool: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="label">Prompt</label>
              <textarea
                className="textarea"
                required
                rows="6"
                placeholder="Paste your full prompt here... Use [subject] or {style} to highlight blanks."
                value={form.prompt_text}
                onChange={(e) => setForm({ ...form, prompt_text: e.target.value })}
              />
              <p className="hint" style={{ textAlign: 'right', marginTop: 5 }}>{form.prompt_text.length} characters</p>
            </div>

            <div>
              <label className="label">Tags</label>
              <input
                className="input"
                placeholder="product, studio, instagram"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
              <p className="hint" style={{ marginTop: 4 }}>Separate tags with commas</p>
            </div>

            <div>
              <label className="label">Video link <span className="hint">(optional)</span></label>
              <input
                className="input"
                placeholder="https://..."
                value={form.video_url}
                onChange={(e) => setForm({ ...form, video_url: e.target.value })}
              />
            </div>

            <label className="check-row">
              <input
                type="checkbox"
                checked={form.is_favorite}
                onChange={(e) => setForm({ ...form, is_favorite: e.target.checked })}
              />
              Mark as favorite ★
            </label>

            <div>
              <label className="label">Result images · {existingImages.length + files.length}/5</label>
              <label className="upload-box">
                <div style={{ fontSize: 26, marginBottom: 4 }}>＋</div>
                <b>Tap to add images</b>
                <p className="hint" style={{ marginTop: 3 }}>Up to {Math.max(0, 5 - existingImages.length - files.length)} more allowed</p>
                <input type="file" accept="image/*" multiple hidden onChange={handleSelectFiles} />
              </label>

              {(existingImages.length > 0 || filePreviews.length > 0) && (
                <div className="preview-grid">
                  {existingImages.map((url, i) => (
                    <div className="preview" key={url}>
                      <img src={url} alt={`Saved result ${i + 1}`} />
                      <button
                        type="button"
                        className="preview-x"
                        aria-label="Remove image"
                        onClick={() => setExistingImages(existingImages.filter((_, x) => x !== i))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {filePreviews.map((item, i) => (
                    <div className="preview" key={item.key}>
                      <img src={item.url} alt={`New image ${i + 1}`} />
                      <button
                        type="button"
                        className="preview-x"
                        aria-label="Remove image"
                        onClick={() => setFiles(files.filter((_, x) => x !== i))}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {msg && <p className="error-text">{msg}</p>}
          </div>
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="btn"
            disabled={saving}
            onClick={() => { setShowAdd(false); setEditing(false); }}
          >
            Cancel
          </button>
          <button className="btn btn-primary" disabled={saving}>
            {saving ? (editing ? 'Updating...' : 'Saving...') : (editing ? 'Update Prompt' : 'Save Prompt')}
          </button>
        </div>
      </form>
    </div>
  );

  if (!unlocked) {
    return (
      <main className="lock-wrap">
        <div className={'lock-card ' + (shake ? 'shake' : '') + (unlocking ? ' unlocking' : '')}>
          {unlocking ? (
            <div className="unlock-stage">
              <div className="unlock-circle">
                <svg className="key-svg" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="8" cy="15" r="4.5" fill="#fff" />
                  <path d="M11.3 11.7L20 3" />
                  <path d="M16 7l2.5 2.5" />
                  <path d="M18.5 4.5l2 2" />
                </svg>
              </div>
              <p className="unlock-text">Unlocking Vault…</p>
            </div>
          ) : (
            <form onSubmit={unlock}>
              <div className="lock-brand">
                <img src="/logo.png" alt="Prompt Vault logo" />
              </div>
              <h1 className="lock-title">Prompt Vault</h1>
              <p className="lock-sub">Your private prompt library.<br />Enter passcode to jump in.</p>
              <label className="label">Secret passcode</label>
              <input
                className="input"
                type="password"
                autoFocus
                placeholder="Enter passcode"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
              />
              <label className="remember-row">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                Keep me unlocked on this device
              </label>
              <button className="btn btn-primary" disabled={loading} style={{ width: '100%', marginTop: 14, minHeight: 48 }}>
                {loading ? 'Checking...' : 'Unlock Vault →'}
              </button>
              {msg && <p className="error-text">{msg}</p>}
            </form>
          )}
        </div>
        {toast && <div className="toast">{toast}</div>}
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="header">
        <div className="header-row">
          <div className="logo">
            <div className="logo-mark">
              <img src="/logo.png" alt="Prompt Vault logo" />
            </div>
            <div>
              <div className="logo-name">Prompt Vault</div>
              <div className="logo-sub">{prompts.length} saved prompts</div>
            </div>
          </div>

          <div className="search-wrap">
            <span className="search-icon">⌕</span>
            <input
              ref={searchRef}
              className="input"
              placeholder="Search prompts, tags, tools..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search ? (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear search"
                onClick={() => { setSearch(''); searchRef.current?.focus(); }}
              >
                ×
              </button>
            ) : (
              <span className="kbd">/</span>
            )}
          </div>

          <div className="header-actions">
            <button className="btn btn-icon dice-btn" title="Surprise me" aria-label="Open random prompt" onClick={openRandom}>🎲</button>
            <button className="btn" onClick={exportBackup}>Backup</button>
            <button className="btn btn-icon" title="Lock vault" aria-label="Lock vault" onClick={lockVault}>🔒</button>
            <button className="btn btn-primary desktop-add" onClick={startAdd}>+ Add Prompt</button>
          </div>
        </div>
      </header>

      <div className="controls-row">
        <nav className="pills" aria-label="Filter prompts">
          {[
            ['all', 'All'],
            ['favorite', '★ Favorites'],
            ['image', 'Image'],
            ['video', 'Video'],
            ['chat', 'Chat'],
            ['other', 'Other']
          ].map(([key, label]) => (
            <button key={key} className={'pill ' + (tab === key ? 'active' : '')} onClick={() => setTab(key)}>
              <span>{label}</span>
              <span className="pill-count">{counts[key]}</span>
            </button>
          ))}
        </nav>

        <select
          className="mobile-filter-select"
          aria-label="Filter prompts"
          value={tab}
          onChange={(e) => setTab(e.target.value)}
        >
          <option value="all">All ({counts.all})</option>
          <option value="favorite">★ Favorites ({counts.favorite})</option>
          <option value="image">Image ({counts.image})</option>
          <option value="video">Video ({counts.video})</option>
          <option value="chat">Chat ({counts.chat})</option>
          <option value="other">Other ({counts.other})</option>
        </select>

        <select
          className="sort-select"
          aria-label="Sort prompts"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="favorites">Favorites first</option>
          <option value="az">A → Z</option>
        </select>
      </div>

      {loading ? (
        <div className="grid">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div className="skeleton" key={i}>
              <div className="skeleton-box" style={{ aspectRatio: '4 / 3' }} />
              <div style={{ padding: 12, display: 'grid', gap: 9 }}>
                <div className="skeleton-box" style={{ height: 15, borderRadius: 6 }} />
                <div className="skeleton-box" style={{ height: 12, width: '58%', borderRadius: 6 }} />
                <div className="skeleton-box" style={{ height: 34, borderRadius: 9 }} />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <section className="empty">
          <div className="empty-icon">{search ? '⌕' : tab === 'favorite' ? '☆' : '✦'}</div>
          <h3>{search ? 'No result found' : tab === 'favorite' ? 'No favorites yet' : 'No prompts yet'}</h3>
          <p>
            {search
              ? 'No prompt matches "' + search + '". Try another word.'
              : tab === 'favorite'
                ? 'Tap the star on any card to save it here.'
                : 'Save your first prompt with result images so you never lose it.'}
          </p>
          {search
            ? <button className="btn" onClick={() => setSearch('')}>Clear Search</button>
            : <button className="btn btn-primary" onClick={startAdd}>+ Add Prompt</button>}
        </section>
      ) : (
        <section className="grid">
          {filtered.map((p, index) => {
            const images = getImages(p);
            const isCopied = copiedId === p.id;
            return (
              <article className="card" key={p.id} style={{ animationDelay: (index % 12) * 28 + 'ms' }}>
                <div className="card-media" onClick={() => openCard(p)}>
                  {images[0] ? (
                    <img src={images[0]} alt={p.title} loading="lazy" />
                  ) : (
                    <div className="card-snippet">
                      <p>{p.prompt_text}</p>
                    </div>
                  )}
                  <span className={`type-badge badge-${p.type || 'other'}`} title={p.type} aria-label={p.type}>
                    <TypeIcon type={p.type} size={15} />
                  </span>
                  {images.length > 1 && <span className="badge-bottom">+{images.length - 1}</span>}
                </div>

                <div className="card-body">
                  <div className="card-title" title={p.title}>{p.title}</div>
                  <div className="card-meta">{p.tool || 'No tool'}</div>

                  <p className="card-preview">{p.prompt_text}</p>

                  <div className="card-footer">
                    {(p.tags || []).length > 0 && (
                      <div className="tag-row">
                        {(p.tags || []).slice(0, 2).map((tag) => (
                          <span className="tag" key={tag}>{tag}</span>
                        ))}
                        {(p.tags || []).length > 2 && (
                          <span className="tag">+{p.tags.length - 2}</span>
                        )}
                      </div>
                    )}

                    <div className="card-actions">
                      <button
                        className={'btn ' + (isCopied ? 'btn-copied' : '')}
                        onClick={() => copyPrompt(p)}
                      >
                        {isCopied ? 'Copied ✓' : 'Copy'}
                      </button>
                      <button
                        className={'btn fav-action ' + (p.is_favorite ? 'fav' : '')}
                        title={p.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
                        aria-label={p.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
                        onClick={() => toggleFavorite(p)}
                      >
                        {p.is_favorite ? '★' : '☆'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {selected && !editing && (() => {
        const modalImages = getImages(selected);
        return (
         <div className={'overlay' + (closing ? ' closing' : '')} onClick={closeModal}>
  <section className={'modal' + (closing ? ' closing' : '')} onClick={(e) => e.stopPropagation()}>
              <div className="sheet-handle" />
              <div className="modal-grid">
                <div className="gallery">
                  <div
                    className="gallery-frame"
                    onTouchStart={onGalleryTouchStart}
                    onTouchEnd={(e) => onGalleryTouchEnd(e, modalImages.length)}
                  >
                    {modalImages[activeImage]
                      ? <img key={modalImages[activeImage]} className="gallery-main" src={modalImages[activeImage]} alt={selected.title} />
                      : <div className="gallery-placeholder"><TypeIcon type={selected.type} size={46} /></div>}
                    {modalImages.length > 1 && (
                      <span className="gallery-counter">{activeImage + 1} / {modalImages.length}</span>
                    )}
                  </div>
                  {modalImages.length > 1 && (
                    <div className="thumbs">
                      {modalImages.map((url, i) => (
                        <img
                          key={url}
                          src={url}
                          alt={`Thumbnail ${i + 1}`}
                          onClick={() => setActiveImage(i)}
                          className={'thumb ' + (activeImage === i ? 'active' : '')}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="detail">
                  <div className="detail-head">
                    <h2 className="detail-title">{selected.title}</h2>
                    <button className="btn btn-icon" aria-label="Close modal" onClick={closeModal}>×</button>
                  </div>

                  <div className="meta-grid">
                    <span className="tag">
                      <TypeIcon type={selected.type} size={13} />
                      {selected.type}
                    </span>
                    {selected.tool && <span className="tag">{selected.tool}</span>}
                    {(selected.tags || []).map((tag) => <span className="tag" key={tag}>{tag}</span>)}
                    {selected.created_at && (
                      <span className="tag">
                        {new Date(selected.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    )}
                  </div>

                  <div className="prompt-box">
                    <div className={`prompt-head head-${selected.type || 'other'}`}>
                      <span>PROMPT</span>
                      <button
                        className={'btn ' + (copiedId === selected.id ? 'btn-copied' : '')}
                        style={{ minHeight: 30, padding: '0 10px', fontSize: 12 }}
                        onClick={() => copyPrompt(selected)}
                      >
                        {copiedId === selected.id ? 'Copied ✓' : 'Copy'}
                      </button>
                    </div>
                    <p className="prompt-text">{renderHighlightedPrompt(selected.prompt_text)}</p>
                  </div>

                  {safeHref(selected.video_url) && (
                    <a href={safeHref(selected.video_url)} target="_blank" rel="noopener noreferrer">
                      Open video ↗
                    </a>
                  )}

                  <div className="detail-actions">
                    <button
                      className={'btn btn-primary ' + (copiedId === selected.id ? 'btn-copied' : '')}
                      onClick={() => copyPrompt(selected)}
                    >
                      {copiedId === selected.id ? 'Copied ✓' : 'Copy Prompt'}
                    </button>
                    <button className="btn" onClick={() => toggleFavorite(selected)}>
                      {selected.is_favorite ? '★ Favorited' : '☆ Favorite'}
                    </button>
                    <button className="btn" onClick={() => startTemplate(selected)}>Template</button>
                    <button className="btn" onClick={() => startEdit(selected)}>Edit</button>
                    <button className="btn btn-danger" onClick={() => setConfirmDelete(selected)}>Delete</button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        );
      })()}

      {(showAdd || editing) && formPanel}

      {confirmDelete && (
        <div className="overlay" onClick={() => { if (!deleting) setConfirmDelete(null); }}>
          <section className="confirm" onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 32, marginBottom: 10 }}>🗑</div>
            <h3>Delete this prompt?</h3>
            <p><b style={{ color: '#111' }}>{confirmDelete.title}</b> and its images will be permanently deleted.</p>
            <div style={{ display: 'flex', gap: 9, marginTop: 20 }}>
              <button className="btn" style={{ flex: 1 }} disabled={deleting} onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
              <button className="btn btn-danger-solid" style={{ flex: 1 }} disabled={deleting} onClick={doDelete}>
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </section>
        </div>
      )}

      <button className="fab" onClick={startAdd} aria-label="Add Prompt" title="Add Prompt">+</button>
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}
