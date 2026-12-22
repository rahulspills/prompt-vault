import { supabase } from '../../../../lib/supabase';
import { isAuthed, unauthorized } from '../../../../lib/auth';

export async function DELETE(req, { params }) {
  if (!isAuthed(req)) return unauthorized();
  const { error } = await supabase.from('prompts').delete().eq('id', params.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
