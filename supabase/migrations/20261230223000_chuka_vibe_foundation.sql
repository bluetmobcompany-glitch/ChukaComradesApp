-- Chuka Vibe: public campus posts and media foundation.
create table if not exists public.chuka_vibe_posts (
  id uuid primary key default gen_random_uuid(),
  author_id text not null,
  author_name text not null default 'Chuka student',
  author_avatar_url text not null default '',
  post_type text not null check (post_type in ('video','photo','text')),
  caption text not null default '',
  media_url text not null default '',
  media_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chuka_vibe_posts_content_check check (
    length(trim(caption)) > 0 or media_url <> ''
  )
);
create index if not exists chuka_vibe_posts_created_idx
  on public.chuka_vibe_posts (created_at desc);
create index if not exists chuka_vibe_posts_author_created_idx
  on public.chuka_vibe_posts (author_id, created_at desc);

alter table public.chuka_vibe_posts enable row level security;
drop policy if exists chuka_vibe_posts_public_read on public.chuka_vibe_posts;
create policy chuka_vibe_posts_public_read on public.chuka_vibe_posts
  for select to anon, authenticated using (true);
drop policy if exists chuka_vibe_posts_create_own on public.chuka_vibe_posts;
create policy chuka_vibe_posts_create_own on public.chuka_vibe_posts
  for insert to anon, authenticated
  with check (author_id = (select auth.jwt() ->> 'sub'));
drop policy if exists chuka_vibe_posts_update_own on public.chuka_vibe_posts;
create policy chuka_vibe_posts_update_own on public.chuka_vibe_posts
  for update to anon, authenticated
  using (author_id = (select auth.jwt() ->> 'sub'))
  with check (author_id = (select auth.jwt() ->> 'sub'));
drop policy if exists chuka_vibe_posts_delete_own on public.chuka_vibe_posts;
create policy chuka_vibe_posts_delete_own on public.chuka_vibe_posts
  for delete to anon, authenticated
  using (author_id = (select auth.jwt() ->> 'sub'));

grant select on public.chuka_vibe_posts to anon, authenticated;
grant insert, update, delete on public.chuka_vibe_posts to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chuka-vibe', 'chuka-vibe', true, 104857600,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists chuka_vibe_media_public_read on storage.objects;
create policy chuka_vibe_media_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'chuka-vibe');
drop policy if exists chuka_vibe_media_insert_own on storage.objects;
create policy chuka_vibe_media_insert_own on storage.objects
  for insert to anon, authenticated
  with check (
    bucket_id = 'chuka-vibe'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
  );
drop policy if exists chuka_vibe_media_delete_own on storage.objects;
create policy chuka_vibe_media_delete_own on storage.objects
  for delete to anon, authenticated
  using (
    bucket_id = 'chuka-vibe'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
  );
