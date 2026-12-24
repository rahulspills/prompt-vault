import { cookie, checkPasscode, isAuthed, makeSession, json, sameOrigin, rateKey } from '../../../lib/auth';
import { db } from '../../../lib/supabase';
export const dynamic = 'force-dynamic';
export function GET(req) { return json({unlocked:isAuthed(req)}); }
export async function POST(req) {
  if (!sameOrigin(req)) return json({error:'Cross-origin request blocked.'},403);
  try {
    const {data,error} = await db().rpc('vault_login_allowed',{key_hash:rateKey(req)});
    if (error) return json({error:'Vault setup is incomplete. Run the database migration.'},503);
    if (!data) return json({error:'Too many attempts. Try again in 15 minutes.'},429,{'Retry-After':'900'});
    const body = await req.json();
    if (!checkPasscode(body.passcode)) return json({error:'Wrong passcode.'},401);
    const remember = body.remember === true;
    const seconds = remember ? 7*86400 : 12*3600;
    return json({unlocked:true},200,{'Set-Cookie':cookie(makeSession(seconds),seconds,remember)});
  } catch { return json({error:'Could not unlock vault.'},400); }
}
export function DELETE(req) {
  if (!sameOrigin(req)) return json({error:'Cross-origin request blocked.'},403);
  return json({ok:true},200,{'Set-Cookie':cookie('',0)});
}
