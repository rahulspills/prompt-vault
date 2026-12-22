import { supabase } from '../../../lib/supabase';
import { isAuthed, unauthorized } from '../../../lib/auth';

export async function GET(req) {
  if (!isAuthed(req)) return unauthorized();
  const { data, error } = await supabase
    .from('prompts')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
}

export async function POST(req) {
  if (!isAuthed(req)) return unauthorized();
  const body = await req.json();
  const { data, error } = await supabase.from('prompts').insert([{
    type: body.type,
    title: body.title,
    prompt_text: body.prompt_text,
    tool: body.tool || null,
    tags: body.tags || [],
    result_image_url: body.result_image_url || null,
    video_url: body.video_url || null,
    rating: body.rating || 0
  }]).select().single();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json(data);
}
