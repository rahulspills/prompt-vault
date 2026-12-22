import { supabase } from '../../../../lib/supabase';
import { isAuthed, unauthorized } from '../../../../lib/auth';

export async function PUT(req, { params }) {
  if (!isAuthed(req)) return unauthorized();
  const body = await req.json();
  const images = (body.image_urls || []).slice(0, 5);
  const { data, error } = await supabase.from('prompts').update({
    type: body.type,
    title: body.title,
    prompt_text: body.prompt_text,
    tool: body.tool || null,
    tags: body.tags || [],
    image_urls: images,
    result_image_url: images[0] || null,
    video_url: body.video_url || null,
    rating: body.rating || 0,
  }).eq('id', params.id).select().single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
}

export async function DELETE(req, { params }) {
  if (!isAuthed(req)) return unauthorized();
  const { data: prompt } = await supabase.from('prompts')
    .select('result_image_url, original_image_url, image_urls').eq('id', params.id).single();

  const urls = [...(prompt?.image_urls || []), prompt?.result_image_url, prompt?.original_image_url].filter(Boolean);
  const paths = [...new Set(urls.map(url => url.split('/prompt-images/')[1]).filter(Boolean))];
  if (paths.length) await supabase.storage.from('prompt-images').remove(paths);

  const { error } = await supabase.from('prompts').delete().eq('id', params.id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
