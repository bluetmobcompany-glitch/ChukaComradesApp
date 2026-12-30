-- Private cultural community preference for Chuka Vibe.
-- Cultural identity is sensitive personal information; only the owner may read/edit it.
create table if not exists public.chuka_vibe_profiles (
  user_id text primary key,
  community_name text not null,
  subcommunity_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chuka_vibe_profiles_community_length check (char_length(trim(community_name)) between 1 and 80),
  constraint chuka_vibe_profiles_subcommunity_length check (subcommunity_name is null or char_length(trim(subcommunity_name)) <= 80)
);

alter table public.chuka_vibe_profiles enable row level security;

drop policy if exists chuka_vibe_profiles_read_own on public.chuka_vibe_profiles;
create policy chuka_vibe_profiles_read_own on public.chuka_vibe_profiles
  for select to authenticated using (user_id = (select auth.jwt() ->> 'sub'));

drop policy if exists chuka_vibe_profiles_insert_own on public.chuka_vibe_profiles;
create policy chuka_vibe_profiles_insert_own on public.chuka_vibe_profiles
  for insert to authenticated with check (user_id = (select auth.jwt() ->> 'sub'));

drop policy if exists chuka_vibe_profiles_update_own on public.chuka_vibe_profiles;
create policy chuka_vibe_profiles_update_own on public.chuka_vibe_profiles
  for update to authenticated
  using (user_id = (select auth.jwt() ->> 'sub'))
  with check (user_id = (select auth.jwt() ->> 'sub'));

grant select, insert, update on public.chuka_vibe_profiles to authenticated;
