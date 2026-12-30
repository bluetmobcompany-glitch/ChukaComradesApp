-- Public username identity for Chuka Vibe.
-- Usernames are public identifiers; Firebase UID remains the private ownership key.
create table if not exists public.chuka_vibe_usernames (
  user_id text primary key,
  username text not null,
  display_name text not null default 'Chuka student',
  avatar_url text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chuka_vibe_username_format check (username ~ '^[a-z0-9_]{3,20}$')
);
create unique index if not exists chuka_vibe_usernames_username_lower_idx
  on public.chuka_vibe_usernames (lower(username));
alter table public.chuka_vibe_usernames enable row level security;
drop policy if exists chuka_vibe_usernames_public_read on public.chuka_vibe_usernames;
create policy chuka_vibe_usernames_public_read on public.chuka_vibe_usernames
  for select to anon, authenticated using (true);
drop policy if exists chuka_vibe_usernames_insert_own on public.chuka_vibe_usernames;
create policy chuka_vibe_usernames_insert_own on public.chuka_vibe_usernames
  for insert to authenticated with check (user_id = (select auth.jwt() ->> 'sub'));
drop policy if exists chuka_vibe_usernames_update_own on public.chuka_vibe_usernames;
create policy chuka_vibe_usernames_update_own on public.chuka_vibe_usernames
  for update to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'))
  with check (user_id = (select auth.jwt() ->> 'sub'));
revoke all on public.chuka_vibe_usernames from anon;
grant select on public.chuka_vibe_usernames to anon, authenticated;
grant insert, update on public.chuka_vibe_usernames to authenticated;

-- Preserve public-chat reply relationships and enable realtime delivery.
alter table public.chuka_vibe_posts
  add column if not exists reply_to_id uuid
  references public.chuka_vibe_posts(id) on delete set null;
create index if not exists chuka_vibe_posts_reply_to_idx
  on public.chuka_vibe_posts (reply_to_id)
  where reply_to_id is not null;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chuka_vibe_posts'
     ) then
    alter publication supabase_realtime add table public.chuka_vibe_posts;
  end if;
end
$$;
