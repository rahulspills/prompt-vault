import { supabase } from '../../../lib/supabase';
import { isAuthed, unauthorized } from '../../../lib/auth';

export async function POST(req) {
  if (!isAuthed(req)) return unauthorized();
  const form = await req.formData();
  const file = form.get('file');
  if (!file) return Response.json({ error: 'No file' }, { status: 400 });

  const ext = file.name.split('.').pop();
  const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage
    .from('prompt-images')
    .upload(path, buffer, { contentType: file.type });

  if (error) return Response.json({ error: error.message }, { status: 500 });

  const url = `${process.env.SUPABASE_URL}/storage/v1/object/public/prompt-images/${path}`;
  return Response.json({ url });
}
