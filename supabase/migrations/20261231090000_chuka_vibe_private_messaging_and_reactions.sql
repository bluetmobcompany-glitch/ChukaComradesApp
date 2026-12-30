-- Persistent public chat reactions and participant-only one-to-one messaging.
-- Keep Firebase UID lookup private to signed-in students; public posts already display usernames.
drop policy if exists chuka_vibe_usernames_public_read on public.chuka_vibe_usernames;
drop policy if exists chuka_vibe_usernames_authenticated_read on public.chuka_vibe_usernames;
create policy chuka_vibe_usernames_authenticated_read on public.chuka_vibe_usernames
  for select to authenticated using (true);
revoke select on public.chuka_vibe_usernames from anon;
grant select on public.chuka_vibe_usernames to authenticated;

create table if not exists public.chuka_vibe_likes (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.chuka_vibe_posts(id) on delete cascade,
  user_id text not null references public.chuka_vibe_usernames(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint chuka_vibe_likes_unique_user_post unique (post_id, user_id)
);
create index if not exists chuka_vibe_likes_post_idx on public.chuka_vibe_likes(post_id);
alter table public.chuka_vibe_likes enable row level security;
revoke all on public.chuka_vibe_likes from anon, authenticated;
drop policy if exists chuka_vibe_likes_public_read on public.chuka_vibe_likes;
create policy chuka_vibe_likes_public_read on public.chuka_vibe_likes
  for select to anon, authenticated using (true);
drop policy if exists chuka_vibe_likes_insert_own on public.chuka_vibe_likes;
create policy chuka_vibe_likes_insert_own on public.chuka_vibe_likes
  for insert to authenticated with check (user_id = (select auth.jwt() ->> 'sub'));
drop policy if exists chuka_vibe_likes_delete_own on public.chuka_vibe_likes;
create policy chuka_vibe_likes_delete_own on public.chuka_vibe_likes
  for delete to authenticated using (user_id = (select auth.jwt() ->> 'sub'));
revoke all on public.chuka_vibe_likes from anon;
grant select on public.chuka_vibe_likes to authenticated;
grant insert, delete on public.chuka_vibe_likes to authenticated;

create table if not exists public.chuka_vibe_conversations (
  id uuid primary key default gen_random_uuid(),
  user_a_id text not null references public.chuka_vibe_usernames(user_id) on delete cascade,
  user_b_id text not null references public.chuka_vibe_usernames(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint chuka_vibe_conversation_pair_order check (user_a_id < user_b_id),
  constraint chuka_vibe_conversation_pair_unique unique (user_a_id, user_b_id)
);
create index if not exists chuka_vibe_conversations_user_a_idx on public.chuka_vibe_conversations(user_a_id);
create index if not exists chuka_vibe_conversations_user_b_idx on public.chuka_vibe_conversations(user_b_id);
alter table public.chuka_vibe_conversations enable row level security;
revoke all on public.chuka_vibe_conversations from anon, authenticated;
drop policy if exists chuka_vibe_conversations_read_participants on public.chuka_vibe_conversations;
create policy chuka_vibe_conversations_read_participants on public.chuka_vibe_conversations
  for select to authenticated
  using ((select auth.jwt() ->> 'sub') in (user_a_id, user_b_id));
drop policy if exists chuka_vibe_conversations_create_participant on public.chuka_vibe_conversations;
create policy chuka_vibe_conversations_create_participant on public.chuka_vibe_conversations
  for insert to authenticated
  with check (
    (select auth.jwt() ->> 'sub') in (user_a_id, user_b_id)
    and user_a_id < user_b_id
  );
revoke all on public.chuka_vibe_conversations from anon;
grant select, insert on public.chuka_vibe_conversations to authenticated;

create table if not exists public.chuka_vibe_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chuka_vibe_conversations(id) on delete cascade,
  sender_id text not null references public.chuka_vibe_usernames(user_id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists chuka_vibe_messages_conversation_created_idx
  on public.chuka_vibe_messages(conversation_id, created_at);
alter table public.chuka_vibe_messages enable row level security;
revoke all on public.chuka_vibe_messages from anon, authenticated;
drop policy if exists chuka_vibe_messages_read_participants on public.chuka_vibe_messages;
create policy chuka_vibe_messages_read_participants on public.chuka_vibe_messages
  for select to authenticated
  using (exists (
    select 1 from public.chuka_vibe_conversations c
    where c.id = conversation_id
      and (select auth.jwt() ->> 'sub') in (c.user_a_id, c.user_b_id)
  ));
drop policy if exists chuka_vibe_messages_send_as_self on public.chuka_vibe_messages;
create policy chuka_vibe_messages_send_as_self on public.chuka_vibe_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.jwt() ->> 'sub')
    and exists (
      select 1 from public.chuka_vibe_conversations c
      where c.id = conversation_id
        and (select auth.jwt() ->> 'sub') in (c.user_a_id, c.user_b_id)
    )
  );
revoke all on public.chuka_vibe_messages from anon;
grant select, insert on public.chuka_vibe_messages to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chuka_vibe_messages') then
      alter publication supabase_realtime add table public.chuka_vibe_messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chuka_vibe_likes') then
      alter publication supabase_realtime add table public.chuka_vibe_likes;
    end if;
  end if;
end
$$;
