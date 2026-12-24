-- Run once in Supabase SQL Editor. Additive: existing prompt IDs, content and images are retained.
begin;
set local search_path=public,extensions;
alter table public.prompts add column if not exists is_favorite boolean not null default false;
alter table public.prompts add column if not exists collection text not null default '';
alter table public.prompts add column if not exists deleted_at timestamptz;
alter table public.prompts add column if not exists updated_at timestamptz not null default now();
alter table public.prompts add column if not exists versions jsonb not null default '[]'::jsonb;
alter table public.prompts add column if not exists original_image_url text;
alter table public.prompts add column if not exists image_urls text[] default '{}';
alter table public.prompts add column if not exists import_key text;
alter table public.prompts add column if not exists search_text text not null default '';
update public.prompts set is_favorite=false where is_favorite is null;
update public.prompts set collection='' where collection is null;
update public.prompts set versions='[]'::jsonb where versions is null;
create unique index if not exists vault_import_key_idx on public.prompts(import_key) where import_key is not null;
create index if not exists vault_active_idx on public.prompts(created_at desc) where deleted_at is null;
create index if not exists vault_collection_idx on public.prompts(collection,created_at desc) where deleted_at is null;
create index if not exists vault_trash_idx on public.prompts(deleted_at) where deleted_at is not null;
create extension if not exists pg_trgm;
create index if not exists vault_search_idx on public.prompts using gin(search_text gin_trgm_ops);

create or replace function public.vault_record_revision() returns trigger
language plpgsql set search_path=public as $$
declare snapshot jsonb;
begin
  new.search_text := concat_ws(' ',new.title,new.prompt_text,new.tool,new.collection,new.tags::text);
  if tg_op='UPDATE' then
    new.updated_at := clock_timestamp();
    -- Favorite, trash, restore and metadata toggles do not create text revisions.
    if row(old.title,old.prompt_text,old.type,old.tool,old.tags,old.collection,old.image_urls,old.result_image_url,old.original_image_url,old.video_url,old.rating)
      is distinct from row(new.title,new.prompt_text,new.type,new.tool,new.tags,new.collection,new.image_urls,new.result_image_url,new.original_image_url,new.video_url,new.rating) then
      snapshot := jsonb_build_object(
        'title',old.title,'prompt_text',old.prompt_text,'type',old.type,'tool',old.tool,'tags',coalesce(to_jsonb(old.tags),'[]'::jsonb),
        'collection',old.collection,'image_urls',case when coalesce(jsonb_array_length(to_jsonb(old.image_urls)),0)>0 then to_jsonb(old.image_urls) when old.result_image_url is not null then jsonb_build_array(old.result_image_url) else '[]'::jsonb end,
        'original_image_url',old.original_image_url,'video_url',old.video_url,'rating',old.rating,'saved_at',old.updated_at
      );
      -- Keep the most recent 100 revisions; images are retained while recoverable.
      new.versions := jsonb_path_query_array(jsonb_build_array(snapshot) || coalesce(old.versions,'[]'::jsonb),'$[0 to 99]');
    end if;
  end if;
  return new;
end $$;
drop trigger if exists vault_record_revision on public.prompts;
create trigger vault_record_revision before insert or update on public.prompts for each row execute function public.vault_record_revision();
update public.prompts set search_text=concat_ws(' ',title,prompt_text,tool,collection,tags::text) where search_text='';
-- The application uses the server-only Supabase secret, not anon clients.
alter table public.prompts enable row level security;
revoke all on public.prompts from anon, authenticated;
grant select,insert,update,delete on public.prompts to service_role;
create table if not exists public.vault_login_attempts(key text primary key, window_start timestamptz not null, attempts integer not null);
alter table public.vault_login_attempts enable row level security;
revoke all on public.vault_login_attempts from anon, authenticated;
create or replace function public.vault_login_allowed(key_hash text) returns boolean
language plpgsql security definer set search_path=public as $$
declare n integer; global_n integer;
begin
  if length(key_hash)<>64 then return false; end if;
  delete from public.vault_login_attempts where window_start < now()-interval '1 day';
  insert into public.vault_login_attempts as a(key,window_start,attempts) values(key_hash,now(),1)
  on conflict(key) do update set
    attempts=case when a.window_start < now()-interval '15 minutes' then 1 else a.attempts+1 end,
    window_start=case when a.window_start < now()-interval '15 minutes' then now() else a.window_start end
  returning attempts into n;
  if n>12 then return false; end if;
  insert into public.vault_login_attempts as a(key,window_start,attempts) values('global',now(),1)
  on conflict(key) do update set
    attempts=case when a.window_start < now()-interval '15 minutes' then 1 else a.attempts+1 end,
    window_start=case when a.window_start < now()-interval '15 minutes' then now() else a.window_start end
  returning attempts into global_n;
  return global_n<=100;
end $$;
create or replace function public.vault_folders() returns table(name text,total bigint)
language sql stable security invoker set search_path=public as $$
  select collection,count(*) from public.prompts where deleted_at is null group by collection order by collection;
$$;
revoke all on function public.vault_login_allowed(text) from public, anon, authenticated;
revoke all on function public.vault_folders() from public, anon, authenticated;
grant execute on function public.vault_login_allowed(text) to service_role;
grant execute on function public.vault_folders() to service_role;
create or replace function public.vault_orphan_images() returns table(name text)
language sql stable security definer set search_path=public,storage as $$
  select o.name from storage.objects o
  where o.bucket_id='prompt-images' and o.created_at < now()-interval '24 hours'
  and o.name ~ '^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,180}$'
  and not exists (select 1 from public.prompts p where position(o.name in to_jsonb(p)::text)>0)
  order by o.created_at limit 100;
$$;
revoke all on function public.vault_orphan_images() from public,anon,authenticated;
grant execute on function public.vault_orphan_images() to service_role;
commit;
