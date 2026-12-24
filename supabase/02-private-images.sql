-- ONLY run after the upgraded site is deployed and existing images load through /api/media.
-- The old version uses public URLs and will no longer display images after this change.
update storage.buckets set public=false where id='prompt-images';
-- Prevent anonymous/authenticated client storage operations on this private bucket,
-- even if earlier permissive policies exist. Service role bypasses RLS.
drop policy if exists vault_private_bucket on storage.objects;
create policy vault_private_bucket on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'prompt-images') with check (bucket_id <> 'prompt-images');
