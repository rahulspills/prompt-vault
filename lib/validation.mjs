export const TYPES = ['image','video','chat','other'];
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const ID = /^[a-zA-Z0-9_-]{1,100}$/;
export const PATH = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,180}$/;
export class Invalid extends Error {}
export function text(value, max, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new Invalid('Invalid or oversized field.');
  return value;
}
export function mediaPath(value) {
  if (typeof value !== 'string') return '';
  if (value.startsWith('vault:')) {
    const p = value.slice(6); return PATH.test(p) && !p.includes('..') ? p : '';
  }
  try {
    const u = new URL(value);
    const base = new URL(process.env.SUPABASE_URL);
    if (u.origin !== base.origin) return '';
    const prefix = '/storage/v1/object/public/prompt-images/';
    if (!u.pathname.startsWith(prefix)) return '';
    const p = decodeURIComponent(u.pathname.slice(prefix.length)); return PATH.test(p) && !p.includes('..') ? p : '';
  } catch { return ''; }
}
function media(value) {
  if (!value) return null;
  const p = mediaPath(value);
  if (!p) throw new Invalid('Only uploaded vault images are supported.');
  return 'vault:' + p;
}
export function validatePrompt(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Invalid('Invalid prompt.');
  if (!TYPES.includes(body.type)) throw new Invalid('Choose a valid prompt type.');
  if (!Array.isArray(body.tags || []) || (body.tags || []).length > 25) throw new Invalid('Maximum 25 tags.');
  if (!Array.isArray(body.image_urls || []) || (body.image_urls || []).length > 5) throw new Invalid('Maximum five result images.');
  const urls = (body.image_urls || []).map(media);
  if (urls.some(x => !x)) throw new Invalid('Invalid image.');
  const video = text(body.video_url, 2048).trim();
  if (video) {
    let u; try { u = new URL(video); } catch { throw new Invalid('Invalid source URL.'); }
    if (!['https:','http:'].includes(u.protocol)) throw new Invalid('Use an HTTP or HTTPS source link.');
  }
  const collection = text(body.collection, 180).trim().split('/').map(x=>x.trim()).filter(Boolean).join('/');
  return {
    title: text(body.title, 250, true).trim(),
    prompt_text: text(body.prompt_text, 60000, true),
    type: body.type, tool: text(body.tool,120).trim() || null,
    tags: [...new Set((body.tags || []).map(v=>text(v,80).trim()).filter(Boolean))],
    collection, image_urls: urls, result_image_url: urls[0] || null,
    original_image_url: media(body.original_image_url),
    video_url: video || null,
    is_favorite: body.is_favorite === true,
    rating: Number.isInteger(body.rating) && body.rating >= 0 && body.rating <= 5 ? body.rating : 0
  };
}
export function imageType(bytes) {
  if (bytes.length < 12) return null;
  if (bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return ['image/jpeg','jpg'];
  if (bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ['image/png','png'];
  if (['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString())) return ['image/gif','gif'];
  if (bytes.subarray(0,4).toString()==='RIFF' && bytes.subarray(8,12).toString()==='WEBP') return ['image/webp','webp'];
  return null;
}
export function versions(value) {
  if (!Array.isArray(value) || value.length > 100) throw new Invalid('Maximum 100 saved revisions.');
  return value.map(v=>({ ...validatePrompt(v), saved_at: typeof v.saved_at==='string' && !isNaN(Date.parse(v.saved_at)) ? v.saved_at : new Date().toISOString() }));
}

// Reuse the existing unique import_key column for create-request idempotency.
// Backup import IDs and normal create tokens are mutually exclusive.
export function createKey(value){
 if(typeof value!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)))throw new Invalid('Invalid save request ID.');
 return 'create_'+value.toLowerCase();
}
