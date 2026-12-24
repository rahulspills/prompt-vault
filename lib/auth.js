import { createHmac, timingSafeEqual, randomBytes, createHash } from 'node:crypto';
export const COOKIE = 'vault_session_v2';
const secret = () => {
  if (!process.env.SUPABASE_SECRET_KEY || !process.env.VAULT_PASSCODE) throw new Error('Missing vault configuration');
  return createHmac('sha256', process.env.SUPABASE_SECRET_KEY).update('vault-session-v2:' + process.env.VAULT_PASSCODE).digest();
};
const sign = value => createHmac('sha256', secret()).update(value).digest('base64url');
const equal = (a,b) => timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
export function checkPasscode(value) {
  return typeof value === 'string' && value.length <= 512 && Boolean(process.env.VAULT_PASSCODE) && equal(value, process.env.VAULT_PASSCODE);
}
export function makeSession(seconds) {
  const value = Math.floor(Date.now()/1000 + seconds) + '.' + randomBytes(24).toString('base64url');
  return value + '.' + sign(value);
}
export function isAuthed(req) {
  try {
    const cookies=req.headers.get('cookie')||'';
    if(cookies.split(';').some(x=>x.trim()==='vault_device_locked=1'))return false;
    const token = cookies.split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
    if (!token || token.length > 250) return false;
    const [exp,nonce,sig,...rest] = token.split('.');
    if (rest.length || !sig || !nonce || !/^\d+$/.test(exp) || Number(exp)<=Date.now()/1000) return false;
    return equal(sig,sign(exp+'.'+nonce));
  } catch { return false; }
}
export function sameOrigin(req) {
  if (['GET','HEAD'].includes(req.method)) return true;
  if (req.headers.get('sec-fetch-site') === 'cross-site') return false;
  const origin = req.headers.get('origin');
  return !origin || origin === new URL(req.url).origin;
}
export function json(data,status=200,headers={}) {
  return Response.json(data,{status,headers:{'Cache-Control':'private, no-store',...headers}});
}
export function unauthorized() { return json({error:'Unlock your vault first.'},401); }
export function guard(req) { return !sameOrigin(req) ? json({error:'Cross-origin request blocked.'},403) : !isAuthed(req) ? unauthorized() : null; }
export function cookie(token,seconds,remember=true) {
  return COOKIE+'='+token+'; Path=/; HttpOnly; SameSite=Strict'+(process.env.NODE_ENV==='production'?'; Secure':'')+(remember?'; Max-Age='+seconds:'');
}
export function rateKey(req) {
  const ip = (req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim();
  return createHmac('sha256',secret()).update('rate:'+ip).digest('hex');
}


// A purpose-separated key for encrypting this vault's device-local draft data.
export function draftKey(){return createHmac('sha256',secret()).update('vault-local-state-v1').digest('base64url');}
