import { supabase } from '../../../../lib/supabase';
import { isAuthed, unauthorized } from '../../../../lib/auth';

export async function DELETE(req, { params }) {
  if (!isAuthed(req)) return unauthorized();

  const { data: prompt } = await supabase
    .from('prompts')
    .select('result_image_url, original_image_url')
    .eq('id', params.id)
    .single();

  const paths = [prompt?.result_image_url, prompt?.original_image_url]
    .filter(Boolean)
    .map(url => url.split('/prompt-images/')[1])
    .filter(Boolean);

  if (paths.length) {
    await supabase.storage.from('prompt-images').remove(paths);
  }

  const { error } = await supabase.from('prompts').delete().eq('id', params.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  return Response.json({ ok: true });
}
